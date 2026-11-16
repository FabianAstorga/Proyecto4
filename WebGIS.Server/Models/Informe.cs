namespace WebGIS.Server.Models;

public sealed class Informe
{
    public long IdInforme { get; set; }
    public string Numero { get; set; } = string.Empty;
    public string Estado { get; set; } = "GENERANDO";
    public long IdUsuario { get; set; }
    public string Datos { get; set; } = "{}";
    public DateTimeOffset CreadoEn { get; set; }
    public DateTimeOffset ActualizadoEn { get; set; }
    public Usuario? Usuario { get; set; }
    public ICollection<InformeIncidencia> Incidencias { get; set; } = [];
}

public sealed class Incidencia
{
    public long IdIncidencia { get; set; }
    public string CodigoIncidencia { get; set; } = string.Empty;
    public string Categoria { get; set; } = string.Empty;
    public long IdSector { get; set; }
    public long IdUsuario { get; set; }
    public Sector? Sector { get; set; }
    public ICollection<InformeIncidencia> Informes { get; set; } = [];
}

public sealed class InformeIncidencia
{
    public long IdInforme { get; set; }
    public long IdIncidencia { get; set; }
    public Informe? Informe { get; set; }
    public Incidencia? Incidencia { get; set; }
}
