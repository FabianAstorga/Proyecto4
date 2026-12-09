namespace WebGIS.Server.Dtos;

public sealed record PuntoRoiDto(double X, double Y);

public sealed record CapturaRoiDto(
    long IdCaptura,
    long IdSector,
    string SectorCodigo,
    string SectorNombre,
    string Codigo,
    string Nombre,
    short Orden,
    double Latitud,
    double Longitud,
    int RadioMetros,
    short FotosRequeridas,
    string? ImagenUrl,
    string? PreviewUrl,
    int? AnchoReferencia,
    int? AltoReferencia,
    IReadOnlyList<IReadOnlyList<PuntoRoiDto>> Poligonos,
    DateTimeOffset? ActualizadoEn,
    long? IdMisionOrigen,
    string? CodigoMisionOrigen);

public sealed class GuardarRoiRequest
{
    public List<List<PuntoRoiDto>> Poligonos { get; set; } = [];
}
