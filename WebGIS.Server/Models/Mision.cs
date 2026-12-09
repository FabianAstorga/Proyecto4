namespace WebGIS.Server.Models;

public sealed class Mision
{
    public long IdMision { get; set; }
    public string Codigo { get; set; } = string.Empty;
    public DateTimeOffset Fecha { get; set; }
    public string Estado { get; set; } = "RECIBIDA";
    public long IdUsuario { get; set; }
    public int TotalFotos { get; set; }
    public bool Favorita { get; set; }
    public string Notas { get; set; } = string.Empty;
    public DateTimeOffset CreadoEn { get; set; }

    public ICollection<MisionFoto> Fotos { get; set; } = [];
    public ICollection<ConteoCamion> Conteos { get; set; } = [];
}

public sealed class MisionFoto
{
    public long IdMisionFoto { get; set; }
    public long IdMision { get; set; }
    public long IdCaptura { get; set; }
    public long IdSector { get; set; }
    public string NombreArchivo { get; set; } = string.Empty;
    public string? RutaOriginal { get; set; }
    public string? RutaPreview { get; set; }
    public string? RutaMiniatura { get; set; }
    public string? RutaRoi { get; set; }
    public int? AnchoPx { get; set; }
    public int? AltoPx { get; set; }
    public double? Latitud { get; set; }
    public double? Longitud { get; set; }
    public DateTimeOffset? FechaCaptura { get; set; }
    public string Metadatos { get; set; } = "{}";
    public string? HashSha256 { get; set; }
    public DateTimeOffset CreadoEn { get; set; }

    public Mision? Mision { get; set; }
    public SectorCaptura? Captura { get; set; }
    public Sector? Sector { get; set; }
}

public sealed class ConteoCamion
{
    public long IdConteo { get; set; }
    public long IdMision { get; set; }
    public long IdCaptura { get; set; }
    public long? IdMisionFoto { get; set; }
    public int Total { get; set; }
    public int ConContenedor { get; set; }
    public int SinContenedor { get; set; }
    public bool Automatico { get; set; } = true;
    public bool Confirmado { get; set; }
    public bool Corregido { get; set; }
    public string Detecciones { get; set; } = "[]";
    public int? AnchoRoi { get; set; }
    public int? AltoRoi { get; set; }
    public string Modelo { get; set; } = "visdrone-yolo26m";
    public long? IdUsuario { get; set; }
    public DateTimeOffset CreadoEn { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; }

    public Mision? Mision { get; set; }
    public SectorCaptura? Captura { get; set; }
}

public sealed class FechaEspecial
{
    public long IdFecha { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public DateOnly Desde { get; set; }
    public DateOnly Hasta { get; set; }
    public string Color { get; set; } = "#F59E0B";
    public string Notas { get; set; } = string.Empty;
    public long IdUsuario { get; set; }
    public DateTimeOffset CreadoEn { get; set; }
}
