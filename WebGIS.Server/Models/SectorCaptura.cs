namespace WebGIS.Server.Models;

public sealed class SectorCaptura
{
    public long IdCaptura { get; set; }
    public long IdSector { get; set; }
    public string Codigo { get; set; } = string.Empty;
    public string Nombre { get; set; } = string.Empty;
    public short Orden { get; set; }
    public double Latitud { get; set; }
    public double Longitud { get; set; }
    public int RadioMetros { get; set; } = 120;
    public short FotosRequeridas { get; set; } = 1;
    public bool Activo { get; set; } = true;
    public DateTimeOffset CreadoEn { get; set; }

    public Sector? Sector { get; set; }
    public SectorCapturaRoi? Roi { get; set; }
}

public sealed class SectorCapturaRoi
{
    public long IdRoi { get; set; }
    public long IdCaptura { get; set; }
    public string Poligonos { get; set; } = "[]";
    public string? RutaImagenReferencia { get; set; }
    public string? RutaPreviewReferencia { get; set; }
    public int? AnchoReferencia { get; set; }
    public int? AltoReferencia { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; } = DateTimeOffset.UtcNow;
    public long? ActualizadoPor { get; set; }

    public SectorCaptura? Captura { get; set; }
}
