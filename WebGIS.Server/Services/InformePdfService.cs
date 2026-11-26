using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class InformePdfService(
    WebGisDbContext db,
    IWebHostEnvironment environment,
    IConfiguration configuration)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public async Task<string> GenerarAsync(
        long idInforme,
        CancellationToken cancellationToken)
    {
        var informe = await db.Informes
            .Include(x => x.Incidencias)
            .ThenInclude(x => x.Incidencia)
            .ThenInclude(x => x!.Sector)
            .FirstOrDefaultAsync(x => x.IdInforme == idInforme, cancellationToken)
            ?? throw new InformeValidacionException("El informe no existe.");

        var datos = Deserializar(informe.Datos);
        var carpeta = Path.Combine(ObtenerRaizMedia(), "informes");
        Directory.CreateDirectory(carpeta);
        var nombre = $"{informe.Numero}.pdf";
        var rutaAbsoluta = Path.Combine(carpeta, nombre);
        var rutaRelativa = $"informes/{nombre}";

        QuestPDF.Settings.License = LicenseType.Community;

        Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(36);
                page.DefaultTextStyle(x => x.FontSize(9).FontFamily("Lato"));

                page.Header().Column(column =>
                {
                    column.Item().Text("EMPRESA PORTUARIA ARICA")
                        .FontSize(10)
                        .SemiBold()
                        .FontColor("#0F766E");
                    column.Item().Text("SISTEMA DE MONITOREO E INSPECCIÓN GEOESPACIAL")
                        .FontSize(8)
                        .FontColor("#64748B");
                    column.Item().PaddingTop(12).Text(datos.Titulo)
                        .FontSize(18)
                        .Bold()
                        .FontColor("#003B5C");
                    column.Item().PaddingTop(2).Text($"Informe {informe.Numero}")
                        .FontSize(9)
                        .FontColor("#64748B");
                });

                page.Content().PaddingVertical(16).Column(column =>
                {
                    column.Spacing(10);

                    column.Item().Row(row =>
                    {
                        row.RelativeItem().Text($"Tipo: {datos.Tipo}").SemiBold();
                        row.RelativeItem().Text($"Sector: {datos.SectorCodigo}").SemiBold();
                    });
                    column.Item().Row(row =>
                    {
                        row.RelativeItem().Text($"Desde: {datos.FechaDesde}");
                        row.RelativeItem().Text($"Hasta: {datos.FechaHasta}");
                    });
                    column.Item().Text($"Destinatario: {datos.Destinatario}");
                    column.Item().Text($"Elaborado por: {datos.ElaboradoPor}");

                    column.Item().PaddingTop(8).LineHorizontal(1).LineColor("#CBD5E1");

                    column.Item().Text("OBSERVACIONES").FontSize(8).Bold().FontColor("#0F766E");
                    column.Item().Text(string.IsNullOrWhiteSpace(datos.Observaciones)
                        ? "Sin observaciones."
                        : datos.Observaciones);

                    if (datos.Comparacion is not null)
                    {
                        column.Item().PaddingTop(8).Text("COMPARACIÓN ADJUNTA")
                            .FontSize(8)
                            .Bold()
                            .FontColor("#0F766E");
                        column.Item().Text(TextoComparacion(datos.Comparacion.Value));
                    }

                    column.Item().PaddingTop(8).Text("HALLAZGOS ASOCIADOS")
                        .FontSize(8)
                        .Bold()
                        .FontColor("#0F766E");

                    if (informe.Incidencias.Count == 0)
                    {
                        column.Item().Text("Sin hallazgos asociados.");
                    }
                    else
                    {
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                columns.ConstantColumn(70);
                                columns.RelativeColumn();
                                columns.ConstantColumn(80);
                                columns.ConstantColumn(55);
                            });

                            table.Header(header =>
                            {
                                header.Cell().Text("Código").SemiBold();
                                header.Cell().Text("Categoría").SemiBold();
                                header.Cell().Text("Sector").SemiBold();
                                header.Cell().Text("Estado").SemiBold();
                            });

                            foreach (var enlace in informe.Incidencias.OrderBy(x => x.IdIncidencia))
                            {
                                var incidencia = enlace.Incidencia;
                                if (incidencia is null) continue;

                                table.Cell().Text(incidencia.CodigoIncidencia);
                                table.Cell().Text(incidencia.Categoria);
                                table.Cell().Text(incidencia.Sector?.Codigo ?? string.Empty);
                                table.Cell().Text(incidencia.Estado);
                            }
                        });
                    }
                });

                page.Footer().AlignCenter().Text(text =>
                {
                    text.Span("EPA · Informe generado automáticamente · ");
                    text.Span(informe.Numero);
                });
            });
        }).GeneratePdf(rutaAbsoluta);

        informe.RutaPdf = rutaRelativa;
        informe.Estado = "LISTO";
        informe.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        return rutaRelativa;
    }

    public async Task<byte[]> ObtenerAsync(
        long idInforme,
        CancellationToken cancellationToken)
    {
        var informe = await db.Informes
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.IdInforme == idInforme, cancellationToken)
            ?? throw new InformeValidacionException("El informe no existe.");

        if (string.IsNullOrWhiteSpace(informe.RutaPdf))
        {
            await GenerarAsync(idInforme, cancellationToken);
        }

        var informeActualizado = await db.Informes
            .AsNoTracking()
            .FirstAsync(x => x.IdInforme == idInforme, cancellationToken);

        if (string.IsNullOrWhiteSpace(informeActualizado.RutaPdf))
        {
            throw new InformeValidacionException("El PDF del informe no está disponible.");
        }

        var ruta = Path.Combine(ObtenerRaizMedia(), informeActualizado.RutaPdf);
        return await File.ReadAllBytesAsync(ruta, cancellationToken);
    }

    private string ObtenerRaizMedia()
    {
        var configurado = configuration["Storage:RootPath"] ?? "media";
        return Path.IsPathRooted(configurado)
            ? configurado
            : Path.Combine(environment.ContentRootPath, configurado);
    }

    private static ReporteDatos Deserializar(string datos)
    {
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

    private static string TextoComparacion(JsonElement comparacion)
    {
        if (comparacion.ValueKind != JsonValueKind.Object) return "Comparación registrada.";

        var modulo = comparacion.TryGetProperty("modulo", out var m) ? m.ToString() : "comparador";
        var metodo = comparacion.TryGetProperty("metodoNombre", out var mn)
            ? mn.ToString()
            : comparacion.TryGetProperty("algoritmo", out var a)
                ? a.ToString()
                : modulo;
        var resumen = comparacion.TryGetProperty("resumen", out var r) ? r.ToString() : "";
        var texto = $"Módulo: {modulo}. Método: {metodo}. {resumen}";

        if (comparacion.TryGetProperty("cambios", out var cambios) &&
            cambios.ValueKind == JsonValueKind.Array)
        {
            var total = cambios.GetArrayLength();
            var confirmados = cambios
                .EnumerateArray()
                .Count(cambio =>
                    cambio.ValueKind == JsonValueKind.Object &&
                    cambio.TryGetProperty("confirmado", out var confirmado) &&
                    confirmado.ValueKind == JsonValueKind.True);

            texto += $" Cambios marcados: {total}. Confirmados: {confirmados}.";
        }

        return texto;
    }
}
