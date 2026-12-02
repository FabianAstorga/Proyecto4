namespace WebGIS.Server.Dtos;

public sealed record PuntoRutaDto(
    long IdFoto,
    string NombreArchivo,
    DateTimeOffset FechaCaptura,
    double Latitud,
    double Longitud,
    double? Altitud,
    int? AnchoPx,
    int? AltoPx,
    string? Url,
    string? UrlPreview,
    string? UrlMiniatura,
    bool EsImagenDron);

public sealed record UltimoVueloMapaDto(
    long IdVuelo,
    string CodigoVuelo,
    DateTimeOffset FechaInicio,
    string EstadoCarga,
    long IdSector,
    string SectorCodigo,
    int TotalFotografias,
    int FotografiasConGps,
    IReadOnlyList<PuntoRutaDto> Puntos);
