using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using WebGIS.Server.Dtos;

namespace WebGIS.Server.Services;

public sealed class MisionPdfService(
    MisionService misionService,
    IWebHostEnvironment environment,
    IConfiguration configuration)
{
    private static readonly CultureInfo CulturaChile =
        CultureInfo.GetCultureInfo("es-CL");

    private static readonly string[] OrdenInforme =
    [
        "Acceso Principal",
        "Patio 1 - Antepuerto",
        "Patio 2",
        "Galpón Falabella",
        "Calle Las Américas",
        "Patio Tierra 1",
        "Patio Tierra 2",
    ];

    public async Task<byte[]> GenerarAsync(
        long idMision,
        string modo,
        long? baseId,
        long? fechaId,
        CancellationToken cancellationToken)
    {
        var comparacion = await misionService.CompararAsync(
            idMision,
            modo,
            baseId,
            fechaId,
            cancellationToken);

        var capturas = OrdenarCapturas(comparacion.Capturas);
        var totalBase = capturas.Sum(x => x.ConteoBase?.Total ?? 0);
        var totalActual = capturas.Sum(x => x.ConteoActual?.Total ?? 0);
        var totalNuevos = capturas.Sum(x => x.Nuevos);
        var totalRetirados = capturas.Sum(x => x.Retirados);
        var totalMovidos = capturas.Sum(x => x.Movidos);
        var totalPermanecen = capturas.Sum(x => x.Permanecen);

        QuestPDF.Settings.License = LicenseType.Community;

        return Document.Create(container =>
        {
            // 1. El resumen va primero.
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(28);
                page.DefaultTextStyle(x => x.FontSize(8).FontFamily("Lato")
                    .FontColor("#334155"));

                AgregarCabecera(
                    page,
                    comparacion,
                    "Resumen general",
                    "REPORTE DE MISIÓN · CONTEO DE CAMIONES · CONTEO DE CAMBIOS");

                page.Content().PaddingTop(12).Column(column =>
                {
                    column.Spacing(8);
                    column.Item().Text("RESUMEN GENERAL DE LA COMPARACIÓN")
                        .FontSize(17).Bold().FontColor("#003B5C");

                    column.Item().Text("LOTES COMPARADOS")
                        .FontSize(9).Bold().FontColor("#0F766E");
                    column.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(110);
                            columns.RelativeColumn();
                            columns.RelativeColumn();
                        });
                        table.Header(header =>
                        {
                            header.Cell().Background("#003B5C").Padding(4)
                                .Text("Lote").FontColor("#FFFFFF").Bold().FontSize(7);
                            header.Cell().Background("#003B5C").Padding(4)
                                .Text("Subida").FontColor("#FFFFFF").Bold().FontSize(7);
                            header.Cell().Background("#003B5C").Padding(4)
                                .Text("Imágenes").FontColor("#FFFFFF").Bold().FontSize(7);
                        });
                        AgregarFilaLote(
                            table,
                            EtiquetaBase(modo),
                            comparacion.CodigoMisionBase ?? "Sin lote",
                            comparacion.FechaSubidaMisionBase,
                            comparacion.FechaMisionBase);
                        AgregarFilaLote(
                            table,
                            "Actual",
                            comparacion.CodigoMision,
                            comparacion.FechaSubidaMision,
                            comparacion.FechaMision);
                    });

                    column.Item().Text("TABLA RESUMEN DE CAMBIOS")
                        .FontSize(9).Bold().FontColor("#0F766E");
                    column.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(110);
                            columns.ConstantColumn(38);
                            columns.ConstantColumn(38);
                            columns.ConstantColumn(42);
                            columns.ConstantColumn(40);
                            columns.ConstantColumn(48);
                            columns.ConstantColumn(40);
                            columns.ConstantColumn(52);
                        });
                        table.Header(header =>
                        {
                            foreach (var titulo in new[]
                                     {
                                         "Sector", "Base", "Actual", "Dif.",
                                         "Nuevos", "Retirados", "Movidos", "Permanecen",
                                     })
                            {
                                header.Cell().Background("#003B5C").Padding(3)
                                    .Text(titulo).FontColor("#FFFFFF").Bold().FontSize(6.5f);
                            }
                        });

                        foreach (var captura in capturas)
                        {
                            table.Cell().Padding(3).Text(captura.CapturaNombre).FontSize(7);
                            table.Cell().Padding(3).Text(captura.ConteoBase?.Total.ToString() ?? "—").FontSize(7);
                            table.Cell().Padding(3).Text(captura.ConteoActual?.Total.ToString() ?? "—").FontSize(7);
                            table.Cell().Padding(3).Text(
                                captura.Diferencia is null
                                    ? "—"
                                    : captura.Diferencia > 0
                                        ? $"+{captura.Diferencia}"
                                        : captura.Diferencia.ToString()).FontSize(7);
                            table.Cell().Padding(3).Text(captura.Nuevos.ToString()).FontSize(7);
                            table.Cell().Padding(3).Text(captura.Retirados.ToString()).FontSize(7);
                            table.Cell().Padding(3).Text(captura.Movidos.ToString()).FontSize(7);
                            table.Cell().Padding(3).Text(captura.Permanecen.ToString()).FontSize(7);
                        }

                        table.Cell().Background("#F1F5F9").Padding(3).Text("TOTAL")
                            .Bold().FontSize(7).FontColor("#003B5C");
                        table.Cell().Background("#F1F5F9").Padding(3).Text(totalBase.ToString())
                            .Bold().FontSize(7);
                        table.Cell().Background("#F1F5F9").Padding(3).Text(totalActual.ToString())
                            .Bold().FontSize(7);
                        table.Cell().Background("#F1F5F9").Padding(3).Text(
                            totalActual - totalBase > 0
                                ? $"+{totalActual - totalBase}"
                                : (totalActual - totalBase).ToString())
                            .Bold().FontSize(7);
                        table.Cell().Background("#F1F5F9").Padding(3).Text(totalNuevos.ToString())
                            .Bold().FontSize(7);
                        table.Cell().Background("#F1F5F9").Padding(3).Text(totalRetirados.ToString())
                            .Bold().FontSize(7);
                        table.Cell().Background("#F1F5F9").Padding(3).Text(totalMovidos.ToString())
                            .Bold().FontSize(7);
                        table.Cell().Background("#F1F5F9").Padding(3).Text(totalPermanecen.ToString())
                            .Bold().FontSize(7);
                    });

                    column.Item().Text("LECTURA GENERAL DE LOS CAMBIOS")
                        .FontSize(9).Bold().FontColor("#0F766E");
                    column.Item().Text(ConstruirLecturaGeneral(
                            comparacion,
                            modo,
                            totalBase,
                            totalActual,
                            totalNuevos,
                            totalRetirados,
                            totalMovidos,
                            totalPermanecen))
                        .FontSize(8).LineHeight(1.35f);
                });

                AgregarPie(page);
            });

            // 2. Luego las imágenes, en el orden operativo definido.
            var numeroCaptura = 0;
            foreach (var captura in capturas)
            {
                numeroCaptura++;
                container.Page(page =>
                {
                    page.Size(PageSizes.A4.Landscape());
                    page.Margin(24);
                    page.DefaultTextStyle(x => x.FontSize(8).FontFamily("Lato")
                        .FontColor("#334155"));

                    AgregarCabecera(
                        page,
                        comparacion,
                        $"{numeroCaptura}. {captura.CapturaNombre}",
                        "REPORTE DE MISIÓN · CONTEO DE CAMIONES · CONTEO DE CAMBIOS");

                    page.Content().PaddingTop(10).Column(column =>
                    {
                        column.Spacing(6);
                        column.Item().Text(captura.CapturaNombre)
                            .FontSize(17).Bold().FontColor("#003B5C");

                        column.Item().Row(row =>
                        {
                            row.RelativeItem().Column(bloque =>
                            {
                                bloque.Item().Text(
                                        $"{EtiquetaBase(modo)} · {FormatearFechaHora(captura.FechaImagenBase)}")
                                    .FontSize(7).Bold().FontColor("#64748B");
                                AgregarImagen(
                                    bloque,
                                    captura.ImagenBaseCompletaUrl ??
                                    captura.ImagenBaseUrl);
                            });
                            row.ConstantItem(10);
                            row.RelativeItem().Column(bloque =>
                            {
                                bloque.Item().Text(
                                        $"Lote actual · {FormatearFechaHora(captura.FechaImagenActual)}")
                                    .FontSize(7).Bold().FontColor("#0F766E");
                                AgregarImagen(
                                    bloque,
                                    captura.ImagenActualCompletaUrl ??
                                    captura.ImagenActualUrl);
                            });
                        });

                        column.Item().Text("TABLA COMPARATIVA")
                            .FontSize(9).Bold().FontColor("#0F766E");
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                columns.RelativeColumn();
                                columns.RelativeColumn();
                                columns.RelativeColumn();
                            });
                            table.Header(header =>
                            {
                                header.Cell().Background("#003B5C").Padding(4)
                                    .Text("Base").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(4)
                                    .Text("Actual").FontColor("#FFFFFF").Bold().FontSize(7);
                                header.Cell().Background("#003B5C").Padding(4)
                                    .Text("Diferencia").FontColor("#FFFFFF").Bold().FontSize(7);
                            });
                            table.Cell().Padding(4).Text(captura.ConteoBase?.Total.ToString() ?? "—");
                            table.Cell().Padding(4).Text(captura.ConteoActual?.Total.ToString() ?? "—");
                            table.Cell().Padding(4).Text(
                                captura.Diferencia is null
                                    ? "—"
                                    : captura.Diferencia > 0
                                        ? $"+{captura.Diferencia}"
                                        : captura.Diferencia.ToString());
                        });

                        column.Item().Text(
                                $"Cambios detectados: {captura.Nuevos} nuevo(s) · {captura.Retirados} retirado(s) · {captura.Movidos} movido(s) · {captura.Permanecen} permanece(n).")
                            .FontSize(8).FontColor("#64748B");

                        column.Item().Text("LECTURA DEL SECTOR")
                            .FontSize(9).Bold().FontColor("#0F766E");
                        column.Item().Text(CombinarLectura(
                                captura.Observacion,
                                comparacion.Resumen))
                            .FontSize(8).LineHeight(1.35f);
                    });

                    AgregarPie(page);
                });
            }
        }).GeneratePdf();
    }

    private static IReadOnlyList<ComparacionCapturaDto> OrdenarCapturas(
        IReadOnlyList<ComparacionCapturaDto> capturas)
    {
        var posiciones = OrdenInforme
            .Select((nombre, indice) => new { nombre, indice })
            .ToDictionary(x => x.nombre, x => x.indice, StringComparer.OrdinalIgnoreCase);

        return capturas
            .OrderBy(captura =>
                posiciones.TryGetValue(captura.SectorNombre, out var posicion)
                    ? posicion
                    : int.MaxValue)
            .ThenBy(captura => captura.Orden)
            .ToList();
    }

    private static void AgregarCabecera(
        PageDescriptor page,
        ComparacionMisionDto comparacion,
        string detalle,
        string titulo)
    {
        page.Header().Column(header =>
        {
            header.Item().Row(row =>
            {
                row.RelativeItem().Column(marca =>
                {
                    marca.Item().Text("EMPRESA PORTUARIA ARICA")
                        .FontSize(10).Bold().FontColor("#0F766E");
                    marca.Item().Text(titulo)
                        .FontSize(7).FontColor("#64748B");
                });
                row.ConstantItem(210).AlignRight().Column(meta =>
                {
                    meta.Item().Text(comparacion.CodigoMision)
                        .FontSize(9).Bold().FontColor("#003B5C");
                    meta.Item().Text(detalle)
                        .FontSize(7).FontColor("#64748B");
                });
            });
            header.Item().PaddingTop(6).LineHorizontal(2).LineColor("#0F766E");
        });
    }

    private static void AgregarPie(PageDescriptor page)
    {
        page.Footer().Row(footer =>
        {
            footer.RelativeItem().Text("EPA · Reporte de misión")
                .FontSize(7).FontColor("#94A3B8");
            footer.ConstantItem(80).AlignRight().Text(text =>
            {
                text.CurrentPageNumber();
                text.Span(" / ");
                text.TotalPages();
                text.DefaultTextStyle(x => x.FontSize(7).FontColor("#94A3B8"));
            });
        });
    }

    private static string EtiquetaBase(string modo) => modo switch
    {
        "anterior" => "Lote anterior",
        "favorito" or "favorita" => "Lote favorito",
        "fecha" => "Lote por fecha",
        "seleccionada" => "Lote seleccionado",
        _ => "Lote a comparar",
    };

    private static string CombinarLectura(string primera, string segunda) =>
        string.Join(
            " ",
            new[] { primera, segunda }
                .Where(texto => !string.IsNullOrWhiteSpace(texto))
                .Select(texto => texto.Trim()));

    private static string ConstruirLecturaGeneral(
        ComparacionMisionDto comparacion,
        string modo,
        int totalBase,
        int totalActual,
        int totalNuevos,
        int totalRetirados,
        int totalMovidos,
        int totalPermanecen)
    {
        var baseTexto = comparacion.CodigoMisionBase is null
            ? "no se encontró un lote anterior para comparar"
            : $"{EtiquetaBase(modo).ToLowerInvariant()} {comparacion.CodigoMisionBase}, subido el {FormatearFechaDia(comparacion.FechaSubidaMisionBase)} y con imágenes capturadas el {FormatearFechaDia(comparacion.FechaMisionBase)}";

        return $"El lote actual {comparacion.CodigoMision} fue subido el {FormatearFechaDia(comparacion.FechaSubidaMision)} y sus imágenes corresponden al {FormatearFechaDia(comparacion.FechaMision)}; se comparó con el {baseTexto}. " +
               $"Se contabilizaron {totalBase} camiones en el lote a comparar y {totalActual} en el lote actual, con una diferencia total de {(totalActual - totalBase > 0 ? "+" : string.Empty)}{totalActual - totalBase}. " +
               $"El análisis de cambios identificó {totalNuevos} camión(es) nuevo(s), {totalRetirados} retirado(s), {totalMovidos} movido(s) y {totalPermanecen} permanencia(s). " +
               comparacion.Resumen;
    }

    private static string FormatearFechaDia(DateTimeOffset? fecha)
    {
        if (!fecha.HasValue) return "sin fecha";
        return fecha.Value.ToLocalTime().ToString(
            "dddd dd 'de' MMMM 'de' yyyy, HH:mm",
            CulturaChile);
    }

    private static string FormatearFechaHora(DateTimeOffset? fecha) =>
        fecha?.ToLocalTime().ToString("dd'/'MM'/'yyyy HH:mm", CulturaChile)
        ?? "sin fecha";

    private static void AgregarFilaLote(
        TableDescriptor table,
        string etiqueta,
        string codigo,
        DateTimeOffset? subida,
        DateTimeOffset? imagenes)
    {
        table.Cell().Padding(3).Text(etiqueta).FontSize(7).SemiBold();
        table.Cell().Padding(3).Text(
                $"{codigo}\n{FormatearFechaDia(subida)}")
            .FontSize(7);
        table.Cell().Padding(3).Text(FormatearFechaDia(imagenes)).FontSize(7);
    }

    private void AgregarImagen(
        ColumnDescriptor bloque,
        string? url)
    {
        var ruta = RutaImagen(url);
        if (ruta is null)
        {
            bloque.Item().PaddingTop(2).Height(180).Background("#F1F5F9")
                .AlignCenter().AlignMiddle().Text("Sin imagen").FontSize(7)
                .FontColor("#94A3B8");
            return;
        }

        bloque.Item().PaddingTop(2).Image(ruta).FitWidth();
    }

    private string? RutaImagen(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        var rutaRelativa = url.Replace("/media/", "", StringComparison.OrdinalIgnoreCase)
            .TrimStart('/')
            .Replace('/', Path.DirectorySeparatorChar);
        var raiz = configuration["Storage:RootPath"] ?? "media";
        if (!Path.IsPathRooted(raiz))
        {
            raiz = Path.Combine(environment.ContentRootPath, raiz);
        }
        var ruta = Path.Combine(raiz, rutaRelativa);
        return File.Exists(ruta) ? ruta : null;
    }
}
