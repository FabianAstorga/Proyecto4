using Microsoft.AspNetCore.Http;

namespace WebGIS.Server.Dtos;

public sealed record DeteccionYoloDto(
    string Clase,
    double Confianza,
    double X1,
    double Y1,
    double X2,
    double Y2,
    string? Estado = null);

public sealed record DeteccionImagenYoloDto(
    int Ancho,
    int Alto,
    IReadOnlyList<DeteccionYoloDto> Detecciones);

public sealed record ResumenYoloDto(
    int Agregados,
    int Eliminados,
    int Movidos,
    int SinCambios);

public sealed record CirculoCambioDto(
    double X,
    double Y,
    double Radio,
    double Intensidad);

public sealed record ZonaMacroDto(
    string Id,
    string Nombre,
    string Estado,
    double Intensidad,
    double X1,
    double Y1,
    double X2,
    double Y2);

public sealed class YoloDetectarRequest
{
    public string Prompt { get; set; } = string.Empty;
    public IFormFile ImagenA { get; set; } = default!;
    public IFormFile ImagenB { get; set; } = default!;
}

public sealed record ComparacionYoloDto(
    string Prompt,
    DeteccionImagenYoloDto ImagenA,
    DeteccionImagenYoloDto ImagenB,
    ResumenYoloDto Resumen,
    IReadOnlyList<CirculoCambioDto> Circulos,
    string ResumenCambios);

public sealed record ConteoVisionDto(
    int Ancho,
    int Alto,
    int Total,
    IReadOnlyDictionary<string, int> ConteoPorClase,
    IReadOnlyList<DeteccionYoloDto> Detecciones);
