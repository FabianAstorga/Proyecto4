namespace WebGIS.Server.Models;

public sealed class Fotografia
{
    public long IdFoto { get; set; }
    public string NombreArchivo { get; set; } = string.Empty;
    public DateTimeOffset FechaCaptura { get; set; }
    public long IdVuelo { get; set; }

    public string? RutaRelativa { get; set; }
    public string? RutaPreview { get; set; }
    public string? RutaMiniatura { get; set; }
    public string? MimeType { get; set; }
    public long? TamanoBytes { get; set; }
    public int? AnchoPx { get; set; }
    public int? AltoPx { get; set; }
    public string? HashSha256 { get; set; }
    public DateTimeOffset FechaCarga { get; set; } = DateTimeOffset.UtcNow;

    public string Metadatos { get; set; } = "{}";
    public double? Latitud { get; set; }
    public double? Longitud { get; set; }
    public double? AltitudAbsoluta { get; set; }
    public double? AltitudRelativa { get; set; }
    public double? GimbalYaw { get; set; }
    public double? GimbalPitch { get; set; }
    public double? GimbalRoll { get; set; }
    public double? VueloYaw { get; set; }
    public double? VueloPitch { get; set; }
    public double? VueloRoll { get; set; }
    public string? RtkEstado { get; set; }
    public double? RtkStdLat { get; set; }
    public double? RtkStdLon { get; set; }
    public double? RtkStdHgt { get; set; }
    public string? ModeloCamara { get; set; }
    public string? SerialCamara { get; set; }
    public string? SerialDron { get; set; }
    public DateTimeOffset? UtcExposicion { get; set; }
    public double? GsdCmPx { get; set; }
    public bool EsImagenDron { get; set; }

    public Vuelo? Vuelo { get; set; }
}
