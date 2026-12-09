using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class InformeService(
    WebGisDbContext db,
    ReportesQueue reportesQueue,
    MisionService misionService,
    InformePdfService informePdfService)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public async Task<IReadOnlyList<InformeResumenDto>> ListarInformesAsync(
        CancellationToken cancellationToken)
    {
        var informes = await db.Informes
            .AsNoTracking()
            .Include(x => x.Incidencias)
            .Where(x => x.Estado != "PLANTILLA")
            .OrderByDescending(x => x.CreadoEn)
            .ToListAsync(cancellationToken);

        var datosPorInforme = informes
            .Select(informe => new
            {
                Informe = informe,
                Datos = Deserializar(informe.Datos),
            })
            .ToList();
        var urlsFotos = await CargarUrlsFotosAsync(
            datosPorInforme.Select(x => x.Datos),
            cancellationToken);

        return datosPorInforme
            .Select(x => MapResumen(x.Informe, x.Datos, urlsFotos))
            .ToList();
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

    public async Task<InformeDetalleDto> CrearInformeComparacionAsync(
        long idUsuario,
        string nombreUsuario,
        long idMision,
        CrearInformeComparacionRequest request,
        CancellationToken cancellationToken)
    {
        var modo = string.IsNullOrWhiteSpace(request.Modo)
            ? "anterior"
            : request.Modo.Trim().ToLowerInvariant();
        var comparacion = await misionService.CompararAsync(
            idMision,
            modo,
            request.BaseId,
            null,
            cancellationToken);

        var ahora = DateTimeOffset.UtcNow;
        var consecutivo = await db.Informes.CountAsync(
            x => x.Estado != "PLANTILLA",
            cancellationToken) + 1;

        var datos = new ReporteDatos
        {
            Titulo = $"Comparación de lotes {comparacion.CodigoMision}",
            Tipo = "COMPARACION_LOTES",
            IdSector = 0,
            SectorCodigo = "MULTISECTOR",
            FechaDesde = comparacion.FechaSubidaMision.ToString("yyyy-MM-dd"),
            FechaHasta = (comparacion.FechaSubidaMisionBase ?? comparacion.FechaSubidaMision)
                .ToString("yyyy-MM-dd"),
            Destinatario = "Jefatura EPA",
            ElaboradoPor = nombreUsuario,
            Observaciones = comparacion.Resumen,
            IncluirComparacion = true,
            IdMisionActual = idMision,
            IdMisionBase = comparacion.IdMisionBase,
            ModoComparacion = modo,
            Comparacion = JsonSerializer.SerializeToElement(new
            {
                modo,
                idMisionActual = idMision,
                idMisionBase = comparacion.IdMisionBase,
                codigoActual = comparacion.CodigoMision,
                codigoBase = comparacion.CodigoMisionBase,
                resumen = comparacion.Resumen,
            }),
        };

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
        await db.SaveChangesAsync(cancellationToken);
        await informePdfService.GenerarAsync(informe.IdInforme, cancellationToken);

        return await CargarDetalleAsync(informe.IdInforme, cancellationToken)
            ?? throw new InformeValidacionException(
                "No fue posible recuperar el informe de comparación.");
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

        if (informe is null)
        {
            return null;
        }

        var datos = Deserializar(informe.Datos);
        var urlsFotos = await CargarUrlsFotosAsync([datos], cancellationToken);
        ComparacionMisionDto? comparacionMision = null;

        if (datos.Tipo == "COMPARACION_LOTES" && datos.IdMisionActual.HasValue)
        {
            try
            {
                comparacionMision = await misionService.CompararAsync(
                    datos.IdMisionActual.Value,
                    datos.ModoComparacion ?? "anterior",
                    datos.IdMisionBase,
                    null,
                    cancellationToken);
            }
            catch (MisionValidacionException)
            {
                comparacionMision = null;
            }
        }

        return MapDetalle(informe, datos, urlsFotos, comparacionMision);
    }

    private static InformeResumenDto MapResumen(
        Informe informe,
        ReporteDatos datos,
        IReadOnlyDictionary<long, FotoUrls> urlsFotos)
    {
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
            totalHallazgos,
            datos.Observaciones,
            ObtenerMiniaturaUrl(datos, urlsFotos));
    }

    private static InformeDetalleDto MapDetalle(
        Informe informe,
        ReporteDatos datos,
        IReadOnlyDictionary<long, FotoUrls> urlsFotos,
        ComparacionMisionDto? comparacionMision)
    {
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
            incidencias,
            ObtenerDetalle(datos.FotoAId, urlsFotos),
            ObtenerDetalle(datos.FotoBId, urlsFotos),
            comparacionMision);
    }

    private sealed record FotoUrls(string? Miniatura, string? Detalle);

    private async Task<Dictionary<long, FotoUrls>> CargarUrlsFotosAsync(
        IEnumerable<ReporteDatos> datos,
        CancellationToken cancellationToken)
    {
        var ids = datos
            .SelectMany(item => new[] { item.FotoAId, item.FotoBId })
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Distinct()
            .ToList();

        if (ids.Count == 0)
        {
            return [];
        }

        var fotos = await db.Fotografias
            .AsNoTracking()
            .Where(foto => ids.Contains(foto.IdFoto))
            .Select(foto => new
            {
                foto.IdFoto,
                foto.RutaMiniatura,
                foto.RutaPreview,
                foto.RutaRelativa,
            })
            .ToListAsync(cancellationToken);

        return fotos.ToDictionary(
            foto => foto.IdFoto,
            foto => new FotoUrls(
                ConstruirUrl(foto.RutaMiniatura ?? foto.RutaPreview ?? foto.RutaRelativa),
                ConstruirUrl(foto.RutaPreview ?? foto.RutaRelativa ?? foto.RutaMiniatura)));
    }

    private static string? ObtenerMiniaturaUrl(
        ReporteDatos datos,
        IReadOnlyDictionary<long, FotoUrls> urlsFotos) =>
        ObtenerMiniatura(datos.FotoAId, urlsFotos) ??
        ObtenerMiniatura(datos.FotoBId, urlsFotos);

    private static string? ObtenerMiniatura(
        long? idFoto,
        IReadOnlyDictionary<long, FotoUrls> urlsFotos) =>
        idFoto.HasValue && urlsFotos.TryGetValue(idFoto.Value, out var urls)
            ? urls.Miniatura
            : null;

    private static string? ObtenerDetalle(
        long? idFoto,
        IReadOnlyDictionary<long, FotoUrls> urlsFotos) =>
        idFoto.HasValue && urlsFotos.TryGetValue(idFoto.Value, out var urls)
            ? urls.Detalle
            : null;

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";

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
