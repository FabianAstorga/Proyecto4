using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace WebGIS.Server.Dtos;

public sealed class CrearVueloRequest
{
    [FromForm(Name = "idSector")]
    public long IdSector { get; set; }

    [FromForm(Name = "archivos")]
    public List<IFormFile> Archivos { get; set; } = [];
}

public sealed record SectorDto(long IdSector, string Codigo);

public sealed record FotografiaDto(
    long IdFoto,
    string NombreArchivo,
    string? Url,
    string? UrlPreview,
    string? UrlMiniatura,
    string? MimeType,
    long? TamanoBytes,
    int? AnchoPx,
    int? AltoPx,
    DateTimeOffset FechaCaptura,
    string Metadatos,
    double? Latitud,
    double? Longitud,
    double? AltitudAbsoluta,
    double? AltitudRelativa,
    double? GimbalYaw,
    double? GimbalPitch,
    double? GimbalRoll,
    string? RtkEstado,
    double? RtkStdLat,
    double? RtkStdLon,
    double? RtkStdHgt,
    string? ModeloCamara,
    DateTimeOffset? UtcExposicion,
    double? GsdCmPx,
    bool EsImagenDron);

public sealed record FotografiaGaleriaDto(
    long IdFoto,
    string NombreArchivo,
    string Url,
    string? UrlPreview,
    string? UrlMiniatura,
    string? MimeType,
    long? TamanoBytes,
    int? AnchoPx,
    int? AltoPx,
    DateTimeOffset FechaCaptura,
    long IdVuelo,
    string CodigoVuelo,
    string SectorCodigo,
    string Metadatos,
    double? Latitud,
    double? Longitud,
    double? AltitudAbsoluta,
    double? AltitudRelativa,
    double? GimbalYaw,
    double? GimbalPitch,
    double? GimbalRoll,
    string? RtkEstado,
    double? RtkStdLat,
    double? RtkStdLon,
    double? RtkStdHgt,
    string? ModeloCamara,
    DateTimeOffset? UtcExposicion,
    double? GsdCmPx,
    bool EsImagenDron);

public sealed record CompararFotosRequest(
    long IdFotoA,
    long IdFotoB,
    string? Algoritmo = null);

public sealed record VueloResumenDto(
    long IdVuelo,
    string CodigoVuelo,
    DateTimeOffset FechaInicio,
    string EstadoCarga,
    int TotalArchivos,
    long IdSector,
    string SectorCodigo);

public sealed record ArchivoRechazadoDto(
    long IdRechazo,
    string NombreArchivo,
    string Motivo,
    string Detalle,
    DateTimeOffset FechaDeteccion);

public sealed record VueloDetalleDto(
    long IdVuelo,
    string CodigoVuelo,
    DateTimeOffset FechaInicio,
    string EstadoCarga,
    int TotalArchivos,
    long IdSector,
    string SectorCodigo,
    IReadOnlyList<FotografiaDto> Fotografias,
    IReadOnlyList<ArchivoRechazadoDto> ArchivosRechazados);
