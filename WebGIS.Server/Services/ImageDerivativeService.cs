using OpenCvSharp;

namespace WebGIS.Server.Services;

public sealed record DerivadosImagen(string? RutaPreview, string? RutaMiniatura);

public static class ImageDerivativeService
{
    private const int PreviewMaxSide = 2048;
    private const int ThumbnailMaxSide = 480;
    private const int PreviewQuality = 84;
    private const int ThumbnailQuality = 78;

    public static async Task<DerivadosImagen> GenerarAsync(
        string rutaOriginal,
        string rutaRelativaOriginal,
        string nombreBase,
        int anchoOriginal,
        int altoOriginal,
        CancellationToken cancellationToken)
    {
        if (!File.Exists(rutaOriginal) ||
            anchoOriginal <= 0 ||
            altoOriginal <= 0)
        {
            return new DerivadosImagen(null, null);
        }

        // Para fotos de 5280 x 3956 se decodifica a la mitad; la preview
        // resultante sigue teniendo más de 2000 px de lado.
        var modo = Math.Max(anchoOriginal, altoOriginal) > 3200
            ? ImreadModes.ReducedColor2
            : ImreadModes.Color;

        using var original = Cv2.ImRead(rutaOriginal, modo);
        if (original.Empty())
        {
            return new DerivadosImagen(null, null);
        }

        var carpeta = Path.GetDirectoryName(rutaOriginal);
        if (string.IsNullOrWhiteSpace(carpeta))
        {
            return new DerivadosImagen(null, null);
        }

        var carpetaRelativa = Path.GetDirectoryName(rutaRelativaOriginal)
            ?.Replace('\\', '/');

        string? rutaPreviewRelativa = rutaRelativaOriginal;
        string? rutaMiniaturaRelativa = null;

        if (Math.Max(anchoOriginal, altoOriginal) > PreviewMaxSide)
        {
            using var preview = Redimensionar(original, PreviewMaxSide);
            var previewBytes = CodificarJpeg(preview, PreviewQuality);
            var nombrePreview = $"preview_{nombreBase}.jpg";
            var rutaPreview = Path.Combine(carpeta, nombrePreview);
            await File.WriteAllBytesAsync(rutaPreview, previewBytes, cancellationToken);
            rutaPreviewRelativa = string.IsNullOrWhiteSpace(carpetaRelativa)
                ? nombrePreview
                : $"{carpetaRelativa}/{nombrePreview}";
        }

        using (var miniatura = Redimensionar(original, ThumbnailMaxSide))
        {
            var miniaturaBytes = CodificarJpeg(miniatura, ThumbnailQuality);
            var nombreMiniatura = $"thumb_{nombreBase}.jpg";
            var rutaMiniatura = Path.Combine(carpeta, nombreMiniatura);
            await File.WriteAllBytesAsync(
                rutaMiniatura,
                miniaturaBytes,
                cancellationToken);
            rutaMiniaturaRelativa = string.IsNullOrWhiteSpace(carpetaRelativa)
                ? nombreMiniatura
                : $"{carpetaRelativa}/{nombreMiniatura}";
        }

        return new DerivadosImagen(rutaPreviewRelativa, rutaMiniaturaRelativa);
    }

    private static Mat Redimensionar(Mat original, int maxSide)
    {
        var ladoMayor = Math.Max(original.Width, original.Height);
        if (ladoMayor <= maxSide)
        {
            return original.Clone();
        }

        var escala = (double)maxSide / ladoMayor;
        var destino = new Mat();
        Cv2.Resize(
            original,
            destino,
            new Size(
                Math.Max(1, (int)Math.Round(original.Width * escala)),
                Math.Max(1, (int)Math.Round(original.Height * escala))),
            0,
            0,
            InterpolationFlags.Area);
        return destino;
    }

    private static byte[] CodificarJpeg(Mat imagen, int calidad)
    {
        Cv2.ImEncode(
            ".jpg",
            imagen,
            out var bytes,
            new ImageEncodingParam(ImwriteFlags.JpegQuality, calidad));
        return bytes;
    }
}
