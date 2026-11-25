namespace WebGIS.Server.Dtos;

public sealed record SectorAdminDto(
    long IdSector,
    string Codigo,
    string Nombre,
    string Descripcion,
    string Color,
    bool Activo,
    string? Geometria);

public sealed class GuardarSectorRequest
{
    public string Codigo { get; set; } = string.Empty;
    public string Nombre { get; set; } = string.Empty;
    public string Descripcion { get; set; } = string.Empty;
    public string Color { get; set; } = "#0F766E";
    public bool Activo { get; set; } = true;
    public string? Geometria { get; set; }
}

public sealed record CategoriaAdminDto(
    long IdCategoria,
    string Nombre,
    string Descripcion,
    string Color,
    bool Activo);

public sealed class GuardarCategoriaRequest
{
    public string Nombre { get; set; } = string.Empty;
    public string Descripcion { get; set; } = string.Empty;
    public string Color { get; set; } = "#0EA5E9";
    public bool Activo { get; set; } = true;
}
