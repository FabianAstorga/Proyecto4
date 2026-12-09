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
    IConfiguration configuration,
    MisionPdfService misionPdfService)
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
            .Include(x => x.Incidencias)
            .ThenInclude(x => x.Incidencia)
            .ThenInclude(x => x!.Evidencias)
            .ThenInclude(x => x.Fotografia)
            .FirstOrDefaultAsync(x => x.IdInforme == idInforme, cancellationToken)
            ?? throw new InformeValidacionException("El informe no existe.");

        var datos = Deserializar(informe.Datos);

        if (datos.Tipo == "COMPARACION_LOTES" && datos.IdMisionActual.HasValue)
        {
            var pdf = await misionPdfService.GenerarAsync(
                datos.IdMisionActual.Value,
                datos.ModoComparacion ?? "anterior",
                datos.IdMisionBase,
                null,
                cancellationToken);
            var carpetaComparacion = Path.Combine(ObtenerRaizMedia(), "informes");
            Directory.CreateDirectory(carpetaComparacion);
            var nombreComparacion = $"{informe.Numero}.pdf";
            var rutaComparacion = Path.Combine(carpetaComparacion, nombreComparacion);
            await File.WriteAllBytesAsync(rutaComparacion, pdf, cancellationToken);

            informe.RutaPdf = $"informes/{nombreComparacion}";
            informe.Estado = "LISTO";
            informe.ActualizadoEn = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
            return informe.RutaPdf;
        }

        var hallazgos = ObtenerHallazgos(datos);
        var fotoA = datos.FotoAId.HasValue
            ? await db.Fotografias.AsNoTracking().FirstOrDefaultAsync(
                x => x.IdFoto == datos.FotoAId.Value, cancellationToken)
            : null;
        var fotoB = datos.FotoBId.HasValue
            ? await db.Fotografias.AsNoTracking().FirstOrDefaultAsync(
                x => x.IdFoto == datos.FotoBId.Value, cancellationToken)
            : null;
        var rutaA = RutaImagen(fotoA);
        var rutaB = RutaImagen(fotoB);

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
                page.Margin(32);
                page.DefaultTextStyle(x => x.FontSize(8.5f).FontFamily("Lato")
                    .FontColor("#334155"));

                page.Header().Column(header =>
                {
                    header.Item().Row(row =>
                    {
                        row.RelativeItem().Column(marca =>
                        {
                            marca.Item().Text("EMPRESA PORTUARIA ARICA")
                                .FontSize(11)
                                .Bold()
                                .FontColor("#0F766E");
                            marca.Item().Text("SISTEMA DE MONITOREO E INSPECCION GEOESPACIAL")
                                .FontSize(7)
                                .FontColor("#64748B");
                        });
                        row.ConstantItem(150).AlignRight().Column(meta =>
                        {
                            meta.Item().Text(informe.Numero)
                                .FontSize(11)
                                .Bold()
                                .FontColor("#003B5C");
                            meta.Item().Text("Estado: EMITIDO")
                                .FontSize(7)
                                .FontColor("#64748B");
                        });
                    });
                    header.Item().PaddingTop(10).LineHorizontal(2).LineColor("#0F766E");
                });

                page.Content().PaddingTop(14).Column(column =>
                {
                    column.Spacing(8);

                    column.Item().Text(datos.Titulo)
                        .FontSize(20)
                        .Bold()
                        .FontColor("#003B5C");
                    column.Item().Text($"{datos.Tipo} · {datos.SectorCodigo}")
                        .FontSize(9)
                        .FontColor("#0F766E");

                    column.Item().PaddingTop(4).Row(row =>
                    {
                        row.RelativeItem().Text($"Sector: {datos.SectorCodigo}").SemiBold();
                        row.RelativeItem().Text($"Periodo: {datos.FechaDesde} al {datos.FechaHasta}");
                    });
                    column.Item().Row(row =>
                    {
                        row.RelativeItem().Text($"Destinatario: {datos.Destinatario}");
                        row.RelativeItem().Text($"Elaborado por: {datos.ElaboradoPor}");
                    });

                    column.Item().PaddingTop(8).LineHorizontal(1).LineColor("#CBD5E1");

                    column.Item().Text("RESUMEN EJECUTIVO")
                        .FontSize(9)
                        .Bold()
                        .FontColor("#0F766E");
                    column.Item().Text(string.IsNullOrWhiteSpace(datos.Observaciones)
                        ? "Sin observaciones registradas."
                        : datos.Observaciones)
                        .FontSize(8.5f)
                        .LineHeight(1.35f);

                    if (datos.IncluirComparacion)
                    {
                        column.Item().PaddingTop(8).Text("COMPARACION VISUAL ADJUNTA")
                            .FontSize(9)
                            .Bold()
                            .FontColor("#0F766E");

                        if (rutaA is not null || rutaB is not null)
                        {
                            column.Item().Row(row =>
                            {
                                row.RelativeItem().Column(imagen =>
                                {
                                    imagen.Item().Text("Imagen A").FontSize(7.5f).Bold();
                                    if (rutaA is not null)
                                    {
                                        imagen.Item().PaddingTop(3).Image(rutaA).FitWidth();
                                    }
                                });
                                row.ConstantItem(10);
                                row.RelativeItem().Column(imagen =>
                                {
                                    imagen.Item().Text("Imagen B").FontSize(7.5f).Bold();
                                    if (rutaB is not null)
                                    {
                                        imagen.Item().PaddingTop(3).Image(rutaB).FitWidth();
                                    }
                                });
                            });
                        }

                        column.Item().PaddingTop(4).Text(
                            TextoComparacion(datos.Comparacion))
                            .FontSize(8)
                            .FontColor("#475569");
                    }

                    if (hallazgos.Count > 0)
                    {
                        column.Item().PaddingTop(8).Text("HALLAZGOS DE LA COMPARACION")
                            .FontSize(9)
                            .Bold()
                            .FontColor("#0F766E");

                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                columns.RelativeColumn();
                                columns.ConstantColumn(80);
                            });

                            table.Header(header =>
                            {
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Hallazgo").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Estado").FontColor("#FFFFFF").Bold().FontSize(7);
                            });

                            foreach (var hallazgo in hallazgos)
                            {
                                table.Cell().Padding(3).Text(hallazgo.Etiqueta).FontSize(7);
                                table.Cell().Padding(3)
                                    .Text(hallazgo.Confirmado ? "Confirmado" : "Propuesto")
                                    .FontSize(7)
                                    .FontColor(hallazgo.Confirmado ? "#047857" : "#B45309");
                            }
                        });
                    }

                    if (informe.Incidencias.Count > 0)
                    {
                        column.Item().PaddingTop(8).Text("INCIDENCIAS ASOCIADAS")
                            .FontSize(9)
                            .Bold()
                            .FontColor("#0F766E");

                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                columns.ConstantColumn(62);
                                columns.RelativeColumn();
                                columns.ConstantColumn(70);
                                columns.ConstantColumn(52);
                                columns.ConstantColumn(48);
                            });

                            table.Header(header =>
                            {
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Codigo").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Categoria").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Sector").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Severidad").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text("Estado").FontColor("#FFFFFF").Bold().FontSize(7);
                            });

                            foreach (var enlace in informe.Incidencias.OrderBy(x => x.IdIncidencia))
                            {
                                var incidencia = enlace.Incidencia;
                                if (incidencia is null) continue;

                                table.Cell().Padding(3).Text(incidencia.CodigoIncidencia).FontSize(7);
                                table.Cell().Padding(3).Text(incidencia.Categoria).FontSize(7);
                                table.Cell().Padding(3).Text(incidencia.Sector?.Codigo ?? string.Empty).FontSize(7);
                                table.Cell().Padding(3).Text(incidencia.Severidad).FontSize(7);
                                table.Cell().Padding(3).Text(incidencia.Estado).FontSize(7);
                            }
                        });

                        if (informe.Incidencias.Any(
                                x => x.Incidencia?.Evidencias.Count > 0))
                        {
                            column.Item().PageBreak();
                        }

                        column.Item().Text("EVIDENCIAS FOTOGRAFICAS")
                            .FontSize(9)
                            .Bold()
                            .FontColor("#0F766E");

                        foreach (var enlace in informe.Incidencias
                                     .Where(x => x.Incidencia?.Evidencias.Count > 0)
                                     .OrderBy(x => x.IdIncidencia))
                        {
                            var incidencia = enlace.Incidencia!;
                            var imagenes = incidencia.Evidencias
                                .OrderBy(x => x.Orden)
                                .Select(x => RutaImagen(x.Fotografia))
                                .Where(x => x is not null)
                                .Cast<string>()
                                .Take(2)
                                .ToList();

                            if (imagenes.Count == 0) continue;

                            column.Item().EnsureSpace(205).Column(bloque =>
                            {
                                bloque.Item().PaddingTop(4)
                                    .Text($"{incidencia.CodigoIncidencia} · {incidencia.Descripcion}")
                                    .FontSize(7.5f)
                                    .SemiBold()
                                    .FontColor("#003B5C");

                                bloque.Item().Row(row =>
                                {
                                    foreach (var imagen in imagenes)
                                    {
                                        row.ConstantItem(235).PaddingRight(5)
                                            .Image(imagen)
                                            .FitWidth();
                                    }
                                });
                            });
                        }
                    }

                    if (hallazgos.Count == 0 && informe.Incidencias.Count == 0)
                    {
                        column.Item().PaddingTop(8)
                            .Text("El informe no tiene hallazgos asociados.")
                            .FontSize(8)
                            .FontColor("#64748B");
                    }

                    column.Item().PaddingTop(18).Row(row =>
                    {
                        row.RelativeItem().Column(firma =>
                        {
                            firma.Item().LineHorizontal(1).LineColor("#94A3B8");
                            firma.Item().PaddingTop(4).Text("Elaborado por")
                                .FontSize(8).SemiBold();
                            firma.Item().Text(datos.ElaboradoPor).FontSize(7.5f);
                        });
                        row.ConstantItem(20);
                        row.RelativeItem().Column(firma =>
                        {
                            firma.Item().LineHorizontal(1).LineColor("#94A3B8");
                            firma.Item().PaddingTop(4).Text("Revisado por")
                                .FontSize(8).SemiBold();
                            firma.Item().Text("Jefatura EPA").FontSize(7.5f);
                        });
                    });
                });

                page.Footer().Row(footer =>
                {
                    footer.RelativeItem().Text("EPA · Informe generado automaticamente")
                        .FontSize(7)
                        .FontColor("#94A3B8");
                    footer.ConstantItem(80).AlignRight().Text(text =>
                    {
                        text.CurrentPageNumber();
                        text.Span(" / ");
                        text.TotalPages();
                        text.DefaultTextStyle(x => x.FontSize(7).FontColor("#94A3B8"));
                    });
                });
            });
        }).GeneratePdf(rutaAbsoluta);

        informe.RutaPdf = rutaRelativa;
        informe.Estado = "LISTO";
        informe.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        return rutaRelativa;
    }

    public async Task EliminarAsync(
        long idInforme,
        CancellationToken cancellationToken)
    {
        var informe = await db.Informes
            .Include(x => x.Incidencias)
            .FirstOrDefaultAsync(x => x.IdInforme == idInforme, cancellationToken)
            ?? throw new InformeValidacionException("El informe no existe.");

        if (!string.IsNullOrWhiteSpace(informe.RutaPdf))
        {
            var ruta = Path.Combine(ObtenerRaizMedia(), informe.RutaPdf);
            if (File.Exists(ruta))
            {
                File.Delete(ruta);
            }
        }

        if (informe.Incidencias.Count > 0)
        {
            db.InformeIncidencias.RemoveRange(informe.Incidencias);
        }

        db.Informes.Remove(informe);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<byte[]> ObtenerAsync(
        long idInforme,
        CancellationToken cancellationToken)
    {
        var informe = await db.Informes
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.IdInforme == idInforme, cancellationToken)
            ?? throw new InformeValidacionException("El informe no existe.");

        var datos = Deserializar(informe.Datos);
        if (datos.Tipo == "COMPARACION_LOTES" ||
            string.IsNullOrWhiteSpace(informe.RutaPdf))
        {
            // Los reportes de comparación se regeneran para que la descarga
            // siempre incluya el formato y las correcciones más recientes.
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

    private string? RutaImagen(Fotografia? fotografia)
    {
        if (fotografia is null) return null;
        var rutaRelativa = !string.IsNullOrWhiteSpace(fotografia.RutaPreview)
            ? fotografia.RutaPreview
            : fotografia.RutaRelativa;
        if (string.IsNullOrWhiteSpace(rutaRelativa)) return null;

        var ruta = Path.Combine(ObtenerRaizMedia(), rutaRelativa);
        return File.Exists(ruta) ? ruta : null;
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

    private static string TextoComparacion(JsonElement? comparacion)
    {
        if (comparacion is null || comparacion.Value.ValueKind != JsonValueKind.Object) return "Sin comparación adjunta.";

        var valor = comparacion.Value;
        var modulo = valor.TryGetProperty("modulo", out var m) ? m.ToString() : "comparador";
        var metodo = valor.TryGetProperty("metodoNombre", out var mn)
            ? mn.ToString()
            : valor.TryGetProperty("algoritmo", out var a)
                ? a.ToString()
                : modulo;
        var resumen = valor.TryGetProperty("resumen", out var r) ? r.ToString() : "";
        var texto = $"Módulo: {modulo}. Método: {metodo}. {resumen}";

        if (valor.TryGetProperty("cambios", out var cambios) &&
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
