namespace WebGIS.Server.Dtos;

public sealed record MisionResumenDto(
    long IdMision,
    string Codigo,
    DateTimeOffset Fecha,
    DateTimeOffset FechaSubida,
    string Estado,
    int TotalFotos,
    int CapturasCompletas,
    bool Favorita,
    DateTimeOffset CreadoEn);

public sealed record ConteoCamionDto(
    long IdConteo,
    long IdCaptura,
    int Total,
    int ConContenedor,
    int SinContenedor,
    bool Automatico,
    bool Confirmado,
    bool Corregido,
    int? AnchoRoi,
    int? AltoRoi,
    string Modelo,
    DateTimeOffset ActualizadoEn,
    string Detecciones);

public sealed record CajaCamionDto(
    string Clase,
    double Confianza,
    double X1,
    double Y1,
    double X2,
    double Y2);

public sealed record CambioCamionDto(
    string Estado,
    CajaCamionDto? CajaA,
    CajaCamionDto? CajaB,
    double? Distancia);

public sealed record MisionCapturaDto(
    long IdCaptura,
    long IdSector,
    string SectorNombre,
    string CapturaNombre,
    short Orden,
    double Latitud,
    double Longitud,
    double? FotoLatitud,
    double? FotoLongitud,
    string? ImagenUrl,
    string? ImagenOriginalUrl,
    string? PreviewUrl,
    string? RoiUrl,
    int? AnchoPx,
    int? AltoPx,
    DateTimeOffset? FechaCaptura,
    ConteoCamionDto? Conteo);

public sealed record MisionDetalleDto(
    long IdMision,
    string Codigo,
    DateTimeOffset Fecha,
    DateTimeOffset FechaSubida,
    string Estado,
    string Notas,
    int TotalFotos,
    int CapturasCompletas,
    bool Favorita,
    IReadOnlyList<MisionCapturaDto> Capturas);

public sealed class GuardarFavoritaRequest
{
    public bool Favorita { get; set; }
}

public sealed class GuardarDeteccionesRequest
{
    public List<CajaCamionDto> Cajas { get; set; } = [];
}

public sealed class GuardarConteoRequest
{
    public int Total { get; set; }
    public int ConContenedor { get; set; }
    public int SinContenedor { get; set; }
    public bool Confirmado { get; set; }
}

public sealed record ComparacionCapturaDto(
    long IdCaptura,
    string SectorNombre,
    string CapturaNombre,
    short Orden,
    string? ImagenActualUrl,
    string? ImagenBaseUrl,
    string? ImagenActualCompletaUrl,
    string? ImagenBaseCompletaUrl,
    DateTimeOffset? FechaImagenActual,
    DateTimeOffset? FechaImagenBase,
    ConteoCamionDto? ConteoActual,
    ConteoCamionDto? ConteoBase,
    int? Diferencia,
    int? DiferenciaConContenedor,
    int? DiferenciaSinContenedor,
    IReadOnlyList<CambioCamionDto> Cambios,
    int Nuevos,
    int Retirados,
    int Movidos,
    int Permanecen,
    string Observacion);

public sealed record ComparacionMisionDto(
    long IdMision,
    string CodigoMision,
    DateTimeOffset FechaMision,
    DateTimeOffset FechaSubidaMision,
    long? IdMisionBase,
    string? CodigoMisionBase,
    DateTimeOffset? FechaMisionBase,
    DateTimeOffset? FechaSubidaMisionBase,
    string Modo,
    string Resumen,
    IReadOnlyList<ComparacionCapturaDto> Capturas);

public sealed record FechaEspecialDto(
    long IdFecha,
    string Nombre,
    DateOnly Desde,
    DateOnly Hasta,
    string Color,
    string Notas);

public sealed class GuardarFechaEspecialRequest
{
    public string Nombre { get; set; } = string.Empty;
    public DateOnly Desde { get; set; }
    public DateOnly Hasta { get; set; }
    public string Color { get; set; } = "#F59E0B";
    public string Notas { get; set; } = string.Empty;
}

public sealed class CrearMisionRequest
{
    public List<IFormFile> Archivos { get; set; } = [];
}
