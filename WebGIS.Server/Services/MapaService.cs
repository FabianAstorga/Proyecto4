using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;

namespace WebGIS.Server.Services;

public sealed class MapaService(WebGisDbContext db)
{
    public async Task<UltimoVueloMapaDto?> ObtenerUltimoVueloAsync(
        CancellationToken cancellationToken)
    {
        var vuelo = await db.Vuelos
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.Fotografias)
            .Where(x => x.Fotografias.Any(
                foto => foto.Latitud.HasValue && foto.Longitud.HasValue))
            .OrderByDescending(x => x.FechaInicio)
            .ThenByDescending(x => x.IdVuelo)
            .FirstOrDefaultAsync(cancellationToken);

        if (vuelo is null)
        {
            return null;
        }

        var puntos = vuelo.Fotografias
            .Where(x => x.Latitud.HasValue && x.Longitud.HasValue)
            .OrderBy(x => x.FechaCaptura)
            .ThenBy(x => x.IdFoto)
            .Select(x => new PuntoRutaDto(
                x.IdFoto,
                x.NombreArchivo,
                x.FechaCaptura,
                x.Latitud!.Value,
                x.Longitud!.Value,
                x.AltitudRelativa ?? x.AltitudAbsoluta,
                x.AnchoPx,
                x.AltoPx,
                ConstruirUrl(x.RutaRelativa),
                ConstruirUrl(x.RutaPreview),
                ConstruirUrl(x.RutaMiniatura),
                x.EsImagenDron))
            .ToList();

        return new UltimoVueloMapaDto(
            vuelo.IdVuelo,
            vuelo.CodigoVuelo,
            vuelo.FechaInicio,
            vuelo.EstadoCarga,
            vuelo.IdSector,
            vuelo.Sector?.Codigo ?? string.Empty,
            vuelo.Fotografias.Count,
            puntos.Count,
            puntos);
    }

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";
}
