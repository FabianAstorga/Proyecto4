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
    public string? RutaPdf { get; set; }
    public Usuario? Usuario { get; set; }
    public ICollection<InformeIncidencia> Incidencias { get; set; } = [];
}

public sealed class Categoria
{
    public long IdCategoria { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string Descripcion { get; set; } = string.Empty;
    public string Color { get; set; } = "#0EA5E9";
    public bool Activo { get; set; } = true;
    public DateTimeOffset CreadoEn { get; set; }
}

public sealed class Incidencia
{
    public long IdIncidencia { get; set; }
    public string CodigoIncidencia { get; set; } = string.Empty;
    public string Categoria { get; set; } = string.Empty;
    public long? IdCategoria { get; set; }
    public string Descripcion { get; set; } = string.Empty;
    public string Estado { get; set; } = "Pendiente";
    public string Severidad { get; set; } = "Media";
    public DateTimeOffset Fecha { get; set; }
    public double? Latitud { get; set; }
    public double? Longitud { get; set; }
    public long IdSector { get; set; }
    public long IdUsuario { get; set; }
    public Sector? Sector { get; set; }
    public Categoria? CategoriaEntidad { get; set; }
    public ICollection<InformeIncidencia> Informes { get; set; } = [];
    public ICollection<Evidencia> Evidencias { get; set; } = [];
}

public sealed class Evidencia
{
    public long IdIncidencia { get; set; }
    public long IdFoto { get; set; }
    public long IdUsuario { get; set; }
    public short Orden { get; set; }
    public string Tipo { get; set; } = "FOTO";
    public DateTimeOffset FechaAsociacion { get; set; }
    public Incidencia? Incidencia { get; set; }
    public Fotografia? Fotografia { get; set; }
}

public sealed class Historial
{
    public long IdIncidencia { get; set; }
    public DateTimeOffset FechaCambio { get; set; }
    public string? EstadoAnterior { get; set; }
    public string EstadoNuevo { get; set; } = string.Empty;
    public long IdUsuario { get; set; }
    public Incidencia? Incidencia { get; set; }
}

public sealed class ComparacionHistorial
{
    public long IdComparacion { get; set; }
    public long IdUsuario { get; set; }
    public string Modulo { get; set; } = string.Empty;
    public string Datos { get; set; } = "{}";
    public DateTimeOffset CreadoEn { get; set; }
}

public sealed class InformeIncidencia
{
    public long IdInforme { get; set; }
    public long IdIncidencia { get; set; }
    public Informe? Informe { get; set; }
    public Incidencia? Incidencia { get; set; }
}
