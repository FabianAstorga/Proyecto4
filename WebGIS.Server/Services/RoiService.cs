using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using OpenCvSharp;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class RoiService(
    WebGisDbContext db,
    IWebHostEnvironment environment,
    IConfiguration configuration)
{
    private static readonly HashSet<string> ExtensionesValidas =
        new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".webp" };

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public async Task<IReadOnlyList<CapturaRoiDto>> ListarAsync(
        CancellationToken cancellationToken)
    {
        var capturas = await db.SectorCapturas
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.Roi)
            .Where(x => x.Activo)
            .OrderBy(x => x.Orden)
            .ToListAsync(cancellationToken);

        var fotos = await ObtenerFotosMisionAsync(null, cancellationToken);
        return capturas
            .Select(captura => Map(captura, fotos.GetValueOrDefault(captura.IdCaptura)))
            .ToList();
    }

    public async Task<CapturaRoiDto> GuardarRoiAsync(
        long idCaptura,
        GuardarRoiRequest request,
        long? idUsuario,
        CancellationToken cancellationToken)
    {
        var captura = await db.SectorCapturas
            .Include(x => x.Sector)
            .Include(x => x.Roi)
            .FirstOrDefaultAsync(x => x.IdCaptura == idCaptura, cancellationToken)
            ?? throw new RoiValidacionException("La captura estándar no existe.");

        var poligonos = request.Poligonos ?? [];
        foreach (var poligono in poligonos)
        {
            if (poligono.Count < 3)
            {
                throw new RoiValidacionException(
                    "Cada ROI debe tener al menos tres puntos.");
            }

            if (poligono.Any(punto =>
                    punto.X < 0 || punto.X > 1 ||
                    punto.Y < 0 || punto.Y > 1))
            {
                throw new RoiValidacionException(
                    "Las coordenadas del ROI deben estar entre 0 y 1.");
            }
        }

        var roi = captura.Roi;
        if (roi is null)
        {
            roi = new SectorCapturaRoi { IdCaptura = captura.IdCaptura };
            db.SectorCapturaRois.Add(roi);
        }

        roi.Poligonos = JsonSerializer.Serialize(poligonos, JsonOptions);
        roi.ActualizadoEn = DateTimeOffset.UtcNow;
        roi.ActualizadoPor = idUsuario;
        await db.SaveChangesAsync(cancellationToken);

        var foto = await ObtenerFotoMisionAsync(idCaptura, cancellationToken);
        return Map(captura, foto);
    }

    public async Task<CapturaRoiDto> GuardarImagenReferenciaAsync(
        long idCaptura,
        IFormFile archivo,
        long? idUsuario,
        CancellationToken cancellationToken)
    {
        if (archivo.Length == 0)
        {
            throw new RoiValidacionException("La imagen está vacía.");
        }

        var maxBytes = Math.Max(
            1,
            configuration.GetValue<long?>("Storage:MaxFileSizeMb") ?? 25) *
            1024L * 1024L;

        if (archivo.Length > maxBytes)
        {
            throw new RoiValidacionException(
                "La imagen supera el tamaño máximo permitido.");
        }

        var extension = Path.GetExtension(archivo.FileName);
        if (!ExtensionesValidas.Contains(extension))
        {
            throw new RoiValidacionException(
                "Solo se permiten imágenes JPG, PNG o WEBP.");
        }

        var captura = await db.SectorCapturas
            .Include(x => x.Sector)
            .Include(x => x.Roi)
            .FirstOrDefaultAsync(x => x.IdCaptura == idCaptura, cancellationToken)
            ?? throw new RoiValidacionException("La captura estándar no existe.");

        var mediaRoot = ObtenerRaizMedia();
        var carpetaRelativa = $"roi/{idCaptura}";
        var carpeta = Path.Combine(
            mediaRoot,
            carpetaRelativa.Replace('/', Path.DirectorySeparatorChar));
        Directory.CreateDirectory(carpeta);

        foreach (var existente in Directory.EnumerateFiles(carpeta))
        {
            File.Delete(existente);
        }

        var nombreOriginal = $"referencia{extension.ToLowerInvariant()}";
        var rutaRelativa = $"{carpetaRelativa}/{nombreOriginal}";
        var rutaAbsoluta = Path.Combine(carpeta, nombreOriginal);

        await using (var stream = File.Create(rutaAbsoluta))
        {
            await archivo.CopyToAsync(stream, cancellationToken);
        }

        if (!ImageHeaderReader.TryLeerDimensiones(
                await File.ReadAllBytesAsync(rutaAbsoluta, cancellationToken),
                out var ancho,
                out var alto))
        {
            File.Delete(rutaAbsoluta);
            throw new RoiValidacionException(
                "No fue posible leer las dimensiones de la imagen.");
        }

        var derivados = await ImageDerivativeService.GenerarAsync(
            rutaAbsoluta,
            rutaRelativa,
            $"roi-{idCaptura}",
            ancho,
            alto,
            cancellationToken);

        var roi = captura.Roi;
        if (roi is null)
        {
            roi = new SectorCapturaRoi { IdCaptura = captura.IdCaptura };
            db.SectorCapturaRois.Add(roi);
        }

        roi.RutaImagenReferencia = rutaRelativa;
        roi.RutaPreviewReferencia = derivados.RutaPreview ?? rutaRelativa;
        roi.AnchoReferencia = ancho;
        roi.AltoReferencia = alto;
        roi.ActualizadoEn = DateTimeOffset.UtcNow;
        roi.ActualizadoPor = idUsuario;
        await db.SaveChangesAsync(cancellationToken);

        var foto = await ObtenerFotoMisionAsync(idCaptura, cancellationToken);
        return Map(captura, foto);
    }

    public async Task<byte[]> CrearRecorteAsync(
        long idCaptura,
        IFormFile archivo,
        CancellationToken cancellationToken)
    {
        using var memoria = new MemoryStream();
        await archivo.CopyToAsync(memoria, cancellationToken);
        return await CrearRecorteAsync(idCaptura, memoria.ToArray(), cancellationToken);
    }

    public async Task<byte[]> CrearRecorteAsync(
        long idCaptura,
        byte[] contenido,
        CancellationToken cancellationToken)
    {
        var roi = await db.SectorCapturaRois
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.IdCaptura == idCaptura, cancellationToken)
            ?? throw new RoiValidacionException("La captura no tiene ROI configurado.");

        var poligonos = string.IsNullOrWhiteSpace(roi.Poligonos)
            ? new List<List<PuntoRoiDto>>()
            : JsonSerializer.Deserialize<List<List<PuntoRoiDto>>>(
                roi.Poligonos,
                JsonOptions) ?? [];

        if (poligonos.Count == 0)
        {
            throw new RoiValidacionException("Primero debes dibujar y guardar el ROI.");
        }

        using var imagen = Cv2.ImDecode(contenido, ImreadModes.Color);
        if (imagen.Empty())
        {
            throw new RoiValidacionException("No fue posible leer la imagen.");
        }

        var ancho = imagen.Width;
        var alto = imagen.Height;
        var x1 = Math.Clamp((int)Math.Floor(poligonos.Min(p => p.Min(q => q.X)) * ancho), 0, ancho - 1);
        var y1 = Math.Clamp((int)Math.Floor(poligonos.Min(p => p.Min(q => q.Y)) * alto), 0, alto - 1);
        var x2 = Math.Clamp((int)Math.Ceiling(poligonos.Max(p => p.Max(q => q.X)) * ancho), x1 + 1, ancho);
        var y2 = Math.Clamp((int)Math.Ceiling(poligonos.Max(p => p.Max(q => q.Y)) * alto), y1 + 1, alto);

        using var mascara = new Mat(y2 - y1, x2 - x1, MatType.CV_8UC1, Scalar.Black);
        foreach (var poligono in poligonos)
        {
            var puntos = poligono
                .Select(punto => new Point(
                    (int)Math.Round(punto.X * ancho) - x1,
                    (int)Math.Round(punto.Y * alto) - y1))
                .ToArray();
            Cv2.FillPoly(mascara, new[] { puntos }, Scalar.White);
        }

        using var recorte = new Mat(imagen, new Rect(x1, y1, x2 - x1, y2 - y1)).Clone();
        using var recorteEnmascarado = new Mat(recorte.Size(), recorte.Type(), Scalar.Black);
        recorte.CopyTo(recorteEnmascarado, mascara);
        Cv2.ImEncode(
            ".jpg",
            recorteEnmascarado,
            out var resultado,
            new ImageEncodingParam(ImwriteFlags.JpegQuality, 90));
        return resultado;
    }

    private async Task<Dictionary<long, MisionFoto>> ObtenerFotosMisionAsync(
        long? idCaptura,
        CancellationToken cancellationToken)
    {
        var query = db.MisionFotos
            .AsNoTracking()
            .Include(x => x.Mision)
            .Where(x => x.RutaOriginal != null);

        if (idCaptura.HasValue)
        {
            query = query.Where(x => x.IdCaptura == idCaptura.Value);
        }

        var fotos = await query
            .OrderByDescending(x => x.Mision!.Fecha)
            .ThenByDescending(x => x.IdMisionFoto)
            .ToListAsync(cancellationToken);

        return fotos
            .GroupBy(x => x.IdCaptura)
            .ToDictionary(grupo => grupo.Key, grupo => grupo.First());
    }

    private async Task<MisionFoto?> ObtenerFotoMisionAsync(
        long idCaptura,
        CancellationToken cancellationToken)
    {
        var fotos = await ObtenerFotosMisionAsync(idCaptura, cancellationToken);
        return fotos.GetValueOrDefault(idCaptura);
    }

    private CapturaRoiDto Map(SectorCaptura captura, MisionFoto? fotoMision)
    {
        var roi = captura.Roi;
        var poligonos = string.IsNullOrWhiteSpace(roi?.Poligonos)
            ? []
            : JsonSerializer.Deserialize<List<List<PuntoRoiDto>>>(
                roi.Poligonos,
                JsonOptions) ?? [];

        var imagenUrl = roi?.RutaImagenReferencia;
        var previewUrl = roi?.RutaPreviewReferencia;
        var ancho = roi?.AnchoReferencia;
        var alto = roi?.AltoReferencia;
        long? idMisionOrigen = null;
        string? codigoMisionOrigen = null;

        if (string.IsNullOrWhiteSpace(imagenUrl) &&
            string.IsNullOrWhiteSpace(previewUrl) &&
            fotoMision is not null)
        {
            imagenUrl = fotoMision.RutaPreview ?? fotoMision.RutaOriginal;
            previewUrl = fotoMision.RutaPreview;
            ancho = fotoMision.AnchoPx;
            alto = fotoMision.AltoPx;
            idMisionOrigen = fotoMision.IdMision;
            codigoMisionOrigen = fotoMision.Mision?.Codigo;
        }

        return new CapturaRoiDto(
            captura.IdCaptura,
            captura.IdSector,
            captura.Sector?.Codigo ?? string.Empty,
            captura.Sector?.Nombre ?? string.Empty,
            captura.Codigo,
            captura.Nombre,
            captura.Orden,
            captura.Latitud,
            captura.Longitud,
            captura.RadioMetros,
            captura.FotosRequeridas,
            ConstruirUrl(imagenUrl),
            ConstruirUrl(previewUrl),
            ancho,
            alto,
            poligonos,
            roi?.ActualizadoEn,
            idMisionOrigen,
            codigoMisionOrigen);
    }

    private string ObtenerRaizMedia()
    {
        var configurado = configuration["Storage:RootPath"] ?? "media";
        return Path.IsPathRooted(configurado)
            ? configurado
            : Path.Combine(environment.ContentRootPath, configurado);
    }

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";
}

public sealed class RoiValidacionException(string message) : Exception(message);
