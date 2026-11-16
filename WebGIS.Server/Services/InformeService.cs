using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class InformeService(WebGisDbContext db)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public async Task<IReadOnlyList<IncidenciaResumenDto>> ListarIncidenciasAsync(
        CancellationToken cancellationToken)
    {
        return await db.Incidencias
            .AsNoTracking()
            .Include(x => x.Sector)
            .OrderBy(x => x.CodigoIncidencia)
            .Select(x => new IncidenciaResumenDto(
                x.IdIncidencia,
                x.CodigoIncidencia,
                x.Categoria,
                x.Sector != null ? x.Sector.Codigo : string.Empty))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<InformeResumenDto>> ListarInformesAsync(
        CancellationToken cancellationToken)
    {
        var informes = await db.Informes
            .AsNoTracking()
            .Include(x => x.Incidencias)
            .Where(x => x.Estado != "PLANTILLA")
            .OrderByDescending(x => x.CreadoEn)
            .ToListAsync(cancellationToken);

        return informes.Select(MapResumen).ToList();
    }

    public async Task<InformeDetalleDto?> ObtenerPlantillaAsync(
        long idUsuario,
        CancellationToken cancellationToken)
    {
        var plantilla = await db.Informes
            .AsNoTracking()
            .Include(x => x.Incidencias)
            .ThenInclude(x => x.Incidencia)
            .ThenInclude(x => x!.Sector)
            .Where(x => x.IdUsuario == idUsuario && x.Estado == "PLANTILLA")
            .OrderByDescending(x => x.ActualizadoEn)
            .FirstOrDefaultAsync(cancellationToken);

        return plantilla is null ? null : MapDetalle(plantilla);
    }

    public async Task<InformeDetalleDto> GuardarPlantillaAsync(
        long idUsuario,
        string nombreUsuario,
        GuardarPlantillaRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Titulo))
        {
            throw new InformeValidacionException("El titulo del informe es obligatorio.");
        }

        if (request.IdSector <= 0)
        {
            throw new InformeValidacionException("Debes seleccionar un sector.");
        }

        var sector = await db.Sectores
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.IdSector == request.IdSector, cancellationToken)
            ?? throw new InformeValidacionException("El sector seleccionado no existe.");

        var datos = new ReporteDatos
        {
            Titulo = request.Titulo.Trim(),
            Tipo = request.Tipo.Trim(),
            IdSector = request.IdSector,
            SectorCodigo = sector.Codigo,
            FechaDesde = request.FechaDesde,
            FechaHasta = request.FechaHasta,
            Destinatario = request.Destinatario.Trim(),
            ElaboradoPor = nombreUsuario,
            Observaciones = request.Observaciones.Trim(),
            IncluirComparacion = request.IncluirComparacion,
            IncidentIds = request.IncidentIds.Distinct().ToList(),
        };

        var ahora = DateTimeOffset.UtcNow;
        var plantilla = await db.Informes
            .FirstOrDefaultAsync(
                x => x.IdUsuario == idUsuario && x.Estado == "PLANTILLA",
                cancellationToken);

        if (plantilla is null)
        {
            plantilla = new Informe
            {
                Numero = $"PLANTILLA-{idUsuario}",
                Estado = "PLANTILLA",
                IdUsuario = idUsuario,
                CreadoEn = ahora,
            };
            db.Informes.Add(plantilla);
        }

        plantilla.Datos = JsonSerializer.Serialize(datos, JsonOptions);
        plantilla.ActualizadoEn = ahora;

        await db.SaveChangesAsync(cancellationToken);

        var guardada = await CargarDetalleAsync(plantilla.IdInforme, cancellationToken)
            ?? throw new InformeValidacionException("No fue posible recuperar el formulario guardado.");

        return guardada;
    }

    public async Task<InformeDetalleDto> CrearInformeAsync(
        long idUsuario,
        JsonElement? comparacion,
        CancellationToken cancellationToken)
    {
        var plantilla = await db.Informes
            .AsNoTracking()
            .FirstOrDefaultAsync(
                x => x.IdUsuario == idUsuario && x.Estado == "PLANTILLA",
                cancellationToken)
            ?? throw new InformeValidacionException(
                "Primero debes crear y guardar el formulario base del informe.");

        var datos = Deserializar(plantilla.Datos);
        datos.Comparacion = comparacion;

        var ahora = DateTimeOffset.UtcNow;
        var consecutivo = await db.Informes.CountAsync(
            x => x.Estado != "PLANTILLA",
            cancellationToken) + 1;

        var informe = new Informe
        {
            Numero = $"INF-{ahora.Year}-{consecutivo:0000}",
            Estado = "LISTO",
            IdUsuario = idUsuario,
            Datos = JsonSerializer.Serialize(datos, JsonOptions),
            CreadoEn = ahora,
            ActualizadoEn = ahora,
        };

        db.Informes.Add(informe);

        foreach (var idIncidencia in datos.IncidentIds.Distinct())
        {
            db.InformeIncidencias.Add(new InformeIncidencia
            {
                Informe = informe,
                IdIncidencia = idIncidencia,
            });
        }

        await db.SaveChangesAsync(cancellationToken);

        var creado = await CargarDetalleAsync(informe.IdInforme, cancellationToken)
            ?? throw new InformeValidacionException("No fue posible recuperar el informe generado.");

        return creado;
    }

    public async Task<InformeDetalleDto?> ObtenerInformeAsync(
        long idInforme,
        CancellationToken cancellationToken)
    {
        return await CargarDetalleAsync(idInforme, cancellationToken);
    }

    private async Task<InformeDetalleDto?> CargarDetalleAsync(
        long idInforme,
        CancellationToken cancellationToken)
    {
        var informe = await db.Informes
            .AsNoTracking()
            .Include(x => x.Incidencias)
            .ThenInclude(x => x.Incidencia)
            .ThenInclude(x => x!.Sector)
            .FirstOrDefaultAsync(x => x.IdInforme == idInforme, cancellationToken);

        return informe is null ? null : MapDetalle(informe);
    }

    private static InformeResumenDto MapResumen(Informe informe)
    {
        var datos = Deserializar(informe.Datos);
        return new InformeResumenDto(
            informe.IdInforme,
            informe.Numero,
            informe.Estado,
            datos.Titulo,
            datos.Tipo,
            datos.SectorCodigo,
            datos.FechaDesde,
            datos.FechaHasta,
            informe.CreadoEn,
            informe.Incidencias.Count);
    }

    private static InformeDetalleDto MapDetalle(Informe informe)
    {
        var datos = Deserializar(informe.Datos);
        var incidencias = informe.Incidencias
            .Where(x => x.Incidencia is not null)
            .Select(x => new IncidenciaResumenDto(
                x.Incidencia!.IdIncidencia,
                x.Incidencia.CodigoIncidencia,
                x.Incidencia.Categoria,
                x.Incidencia.Sector?.Codigo ?? string.Empty))
            .OrderBy(x => x.CodigoIncidencia)
            .ToList();

        return new InformeDetalleDto(
            informe.IdInforme,
            informe.Numero,
            informe.Estado,
            informe.CreadoEn,
            datos,
            incidencias);
    }

    private static ReporteDatos Deserializar(string? datos)
    {
        if (string.IsNullOrWhiteSpace(datos))
        {
            return new ReporteDatos();
        }

        try
        {
            return JsonSerializer.Deserialize<ReporteDatos>(datos, JsonOptions)
                ?? new ReporteDatos();
        }
        catch (JsonException)
        {
            return new ReporteDatos();
        }
    }
}

public sealed class InformeValidacionException(string message) : Exception(message);
