using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class InformeService(WebGisDbContext db, ReportesQueue reportesQueue)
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

    public async Task<InformeDetalleDto> CrearInformeAsync(
        long idUsuario,
        string nombreUsuario,
        CrearInformeRequest request,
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

        var incidentIds = request.IncidentIds.Distinct().ToList();
        var incidentesValidos = await db.Incidencias
            .AsNoTracking()
            .Where(x => incidentIds.Contains(x.IdIncidencia))
            .Select(x => x.IdIncidencia)
            .ToListAsync(cancellationToken);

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
            FotoAId = request.FotoAId,
            FotoBId = request.FotoBId,
            IncidentIds = incidentesValidos,
            Hallazgos = (request.Hallazgos ?? [])
                .Where(hallazgo => !string.IsNullOrWhiteSpace(hallazgo.Etiqueta))
                .Select(hallazgo => new HallazgoInforme
                {
                    Etiqueta = hallazgo.Etiqueta.Trim(),
                    Confirmado = hallazgo.Confirmado,
                })
                .ToList(),
            Comparacion = request.Comparacion,
        };

        // El navegador puede enviar la comparación sin el arreglo de hallazgos.
        // En ese caso se reconstruyen desde los cambios confirmados de la comparación.
        if (datos.Hallazgos.Count == 0)
        {
            datos.Hallazgos = ObtenerHallazgos(datos);
        }

        var ahora = DateTimeOffset.UtcNow;
        var consecutivo = await db.Informes.CountAsync(
            x => x.Estado != "PLANTILLA",
            cancellationToken) + 1;

        var informe = new Informe
        {
            Numero = $"INF-{ahora.Year}-{consecutivo:0000}",
            Estado = "GENERANDO",
            IdUsuario = idUsuario,
            Datos = JsonSerializer.Serialize(datos, JsonOptions),
            CreadoEn = ahora,
            ActualizadoEn = ahora,
        };

        db.Informes.Add(informe);

        foreach (var idIncidencia in incidentesValidos)
        {
            db.InformeIncidencias.Add(new InformeIncidencia
            {
                Informe = informe,
                IdIncidencia = idIncidencia,
            });
        }

        await db.SaveChangesAsync(cancellationToken);

        await reportesQueue.EnqueueAsync(
            new ReporteEvento(informe.IdInforme, "GENERANDO", informe.Numero),
            cancellationToken);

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
        var totalHallazgos = ObtenerHallazgos(datos).Count;
        if (totalHallazgos == 0)
        {
            totalHallazgos = informe.Incidencias.Count;
        }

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
            totalHallazgos);
    }

    private static InformeDetalleDto MapDetalle(Informe informe)
    {
        var datos = Deserializar(informe.Datos);
        datos.Hallazgos = ObtenerHallazgos(datos);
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

    private static List<HallazgoInforme> ObtenerHallazgos(ReporteDatos datos)
    {
        if (datos.Hallazgos is { Count: > 0 })
        {
            return datos.Hallazgos;
        }

        if (datos.Comparacion is not { } comparacion ||
            comparacion.ValueKind != JsonValueKind.Object ||
            !comparacion.TryGetProperty("cambios", out var cambios) ||
            cambios.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        return cambios
            .EnumerateArray()
            .Where(cambio => cambio.ValueKind == JsonValueKind.Object)
            .Select(cambio =>
            {
                var etiqueta = cambio.TryGetProperty("etiqueta", out var valor)
                    ? valor.GetString() ?? string.Empty
                    : string.Empty;
                var confirmado = cambio.TryGetProperty("confirmado", out var estado) &&
                    estado.ValueKind == JsonValueKind.True;

                return new HallazgoInforme
                {
                    Etiqueta = etiqueta.Trim(),
                    Confirmado = confirmado,
                };
            })
            .Where(hallazgo => !string.IsNullOrWhiteSpace(hallazgo.Etiqueta))
            .ToList();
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
