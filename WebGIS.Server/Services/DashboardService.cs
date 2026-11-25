using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;

namespace WebGIS.Server.Services;

public sealed record DashboardInformeDto(
    long IdInforme,
    string Numero,
    string Titulo,
    string Tipo,
    string SectorCodigo,
    string Estado,
    DateTimeOffset CreadoEn,
    int TotalIncidencias);

public sealed record DashboardComparacionDto(
    long IdComparacion,
    string Modulo,
    string Resumen,
    DateTimeOffset CreadoEn);

public sealed record DashboardSectorDto(
    long IdSector,
    string Codigo,
    string Nombre,
    string Color);

public sealed record DashboardResumenDto(
    int Informes,
    int Incidencias,
    int Sectores,
    int Fotografias,
    int Vuelos,
    int Comparaciones,
    int InformesListos,
    int InformesGenerando,
    int InformesError,
    int IncidenciasPendientes,
    int IncidenciasEnGestion,
    int IncidenciasResueltas,
    IReadOnlyList<DashboardInformeDto> UltimosInformes,
    IReadOnlyList<DashboardComparacionDto> UltimasComparaciones,
    IReadOnlyList<DashboardSectorDto> SectoresActivos);

public sealed class DashboardService(WebGisDbContext db)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public async Task<DashboardResumenDto> ObtenerAsync(CancellationToken cancellationToken)
    {
        var informes = await db.Informes
            .AsNoTracking()
            .Include(x => x.Incidencias)
            .Where(x => x.Estado != "PLANTILLA")
            .OrderByDescending(x => x.CreadoEn)
            .ToListAsync(cancellationToken);

        var incidencias = await db.Incidencias
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var sectores = await db.Sectores
            .AsNoTracking()
            .Where(x => x.Activo)
            .OrderBy(x => x.Codigo)
            .ToListAsync(cancellationToken);

        var comparaciones = await db.Comparaciones
            .AsNoTracking()
            .OrderByDescending(x => x.CreadoEn)
            .Take(5)
            .ToListAsync(cancellationToken);

        var fotografias = await db.Fotografias.CountAsync(
            x => x.RutaRelativa != null,
            cancellationToken);
        var vuelos = await db.Vuelos.CountAsync(cancellationToken);
        var totalComparaciones = await db.Comparaciones.CountAsync(cancellationToken);

        var ultimosInformes = informes
            .Take(5)
            .Select(informe =>
            {
                var datos = Deserializar(informe.Datos);
                return new DashboardInformeDto(
                    informe.IdInforme,
                    informe.Numero,
                    datos.Titulo,
                    datos.Tipo,
                    datos.SectorCodigo,
                    informe.Estado,
                    informe.CreadoEn,
                    informe.Incidencias.Count);
            })
            .ToList();

        var ultimasComparaciones = comparaciones
            .Select(comparacion =>
            {
                var resumen = ExtraerResumen(comparacion.Datos);
                return new DashboardComparacionDto(
                    comparacion.IdComparacion,
                    comparacion.Modulo,
                    resumen,
                    comparacion.CreadoEn);
            })
            .ToList();

        var sectoresActivos = sectores
            .Select(sector => new DashboardSectorDto(
                sector.IdSector,
                sector.Codigo,
                sector.Nombre,
                sector.Color))
            .ToList();

        return new DashboardResumenDto(
            informes.Count,
            incidencias.Count,
            sectores.Count,
            fotografias,
            vuelos,
            totalComparaciones,
            informes.Count(x => x.Estado == "LISTO"),
            informes.Count(x => x.Estado == "GENERANDO"),
            informes.Count(x => x.Estado == "ERROR"),
            incidencias.Count(x => x.Estado == "Pendiente"),
            incidencias.Count(x => x.Estado == "En Gestión"),
            incidencias.Count(x => x.Estado == "Resuelto"),
            ultimosInformes,
            ultimasComparaciones,
            sectoresActivos);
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

    private static string ExtraerResumen(string? datos)
    {
        if (string.IsNullOrWhiteSpace(datos))
        {
            return "Comparación registrada.";
        }

        try
        {
            using var documento = JsonDocument.Parse(datos);
            var raiz = documento.RootElement;
            if (raiz.TryGetProperty("resumen", out var resumen) &&
                resumen.ValueKind == JsonValueKind.String &&
                !string.IsNullOrWhiteSpace(resumen.GetString()))
            {
                return resumen.GetString()!;
            }

            if (raiz.TryGetProperty("prompt", out var prompt) &&
                prompt.ValueKind == JsonValueKind.String)
            {
                return $"Detección YOLOE: {prompt.GetString()}";
            }
        }
        catch (JsonException)
        {
            // La comparación puede tener un formato antiguo; se muestra un texto base.
        }

        return "Comparación registrada.";
    }
}
