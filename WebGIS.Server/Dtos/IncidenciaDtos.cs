namespace WebGIS.Server.Dtos;

public sealed record EvidenciaAdminDto(
    long IdFoto,
    string NombreArchivo,
    string Url,
    string? UrlPreview,
    string? UrlMiniatura,
    string Tipo,
    short Orden);

public sealed record HistorialAdminDto(
    DateTimeOffset FechaCambio,
    string? EstadoAnterior,
    string EstadoNuevo);

public sealed record InformeAsociadoDto(
    long IdInforme,
    string Numero,
    string Estado,
    DateTimeOffset CreadoEn);

public sealed record IncidenciaAdminDto(
    long IdIncidencia,
    string CodigoIncidencia,
    long? IdCategoria,
    string Categoria,
    string Descripcion,
    string Estado,
    string Severidad,
    DateTimeOffset Fecha,
    long IdSector,
    string SectorCodigo,
    double? Latitud,
    double? Longitud,
    IReadOnlyList<EvidenciaAdminDto> Evidencias,
    IReadOnlyList<HistorialAdminDto> Historial,
    IReadOnlyList<InformeAsociadoDto> Informes);

public sealed class GuardarIncidenciaRequest
{
    public long? IdCategoria { get; set; }
    public string Descripcion { get; set; } = string.Empty;
    public string Estado { get; set; } = "Pendiente";
    public string Severidad { get; set; } = "Media";
    public long IdSector { get; set; }
    public double? Latitud { get; set; }
    public double? Longitud { get; set; }
    public List<long> FotoIds { get; set; } = [];
}
