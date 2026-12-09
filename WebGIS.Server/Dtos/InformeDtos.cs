using System.Text.Json;

namespace WebGIS.Server.Dtos;

public sealed class HallazgoInforme
{
    public string Etiqueta { get; set; } = string.Empty;
    public bool Confirmado { get; set; }
}

public sealed class ReporteDatos
{
    public string Titulo { get; set; } = string.Empty;
    public string Tipo { get; set; } = string.Empty;
    public long IdSector { get; set; }
    public string SectorCodigo { get; set; } = string.Empty;
    public string FechaDesde { get; set; } = string.Empty;
    public string FechaHasta { get; set; } = string.Empty;
    public string Destinatario { get; set; } = string.Empty;
    public string ElaboradoPor { get; set; } = string.Empty;
    public string Observaciones { get; set; } = string.Empty;
    public bool IncluirComparacion { get; set; } = true;
    public long? FotoAId { get; set; }
    public long? FotoBId { get; set; }
    public long? IdMisionActual { get; set; }
    public long? IdMisionBase { get; set; }
    public string? ModoComparacion { get; set; }
    public List<long> IncidentIds { get; set; } = [];
    public List<HallazgoInforme> Hallazgos { get; set; } = [];
    public JsonElement? Comparacion { get; set; }
}

public sealed class CrearInformeRequest
{
    public string Titulo { get; set; } = string.Empty;
    public string Tipo { get; set; } = string.Empty;
    public long IdSector { get; set; }
    public string FechaDesde { get; set; } = string.Empty;
    public string FechaHasta { get; set; } = string.Empty;
    public string Destinatario { get; set; } = string.Empty;
    public string Observaciones { get; set; } = string.Empty;
    public bool IncluirComparacion { get; set; } = true;
    public long? FotoAId { get; set; }
    public long? FotoBId { get; set; }
    public List<long> IncidentIds { get; set; } = [];
    public List<HallazgoInforme> Hallazgos { get; set; } = [];
    public JsonElement? Comparacion { get; set; }
}

public sealed class CrearInformeComparacionRequest
{
    public string Modo { get; set; } = "anterior";
    public long? BaseId { get; set; }
}

public sealed record IncidenciaResumenDto(
    long IdIncidencia,
    string CodigoIncidencia,
    string Categoria,
    string SectorCodigo);

public sealed record InformeResumenDto(
    long IdInforme,
    string Numero,
    string Estado,
    string Titulo,
    string Tipo,
    string SectorCodigo,
    string FechaDesde,
    string FechaHasta,
    DateTimeOffset CreadoEn,
    int TotalIncidencias,
    string Resumen,
    string? MiniaturaUrl);

public sealed record InformeDetalleDto(
    long IdInforme,
    string Numero,
    string Estado,
    DateTimeOffset CreadoEn,
    ReporteDatos Datos,
    IReadOnlyList<IncidenciaResumenDto> Incidencias,
    string? ImagenAUrl,
    string? ImagenBUrl,
    ComparacionMisionDto? ComparacionMision);
