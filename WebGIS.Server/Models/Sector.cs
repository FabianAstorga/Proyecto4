namespace WebGIS.Server.Models;

public sealed class Sector
{
    public long IdSector { get; set; }
    public string Codigo { get; set; } = string.Empty;
    public string Nombre { get; set; } = string.Empty;
    public string Descripcion { get; set; } = string.Empty;
    public string Color { get; set; } = "#0F766E";
    public bool Activo { get; set; } = true;
    public ICollection<Vuelo> Vuelos { get; set; } = [];
    public ICollection<SectorCaptura> Capturas { get; set; } = [];
}
