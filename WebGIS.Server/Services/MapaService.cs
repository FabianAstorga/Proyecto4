using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;

namespace WebGIS.Server.Services;

public sealed class MapaService(WebGisDbContext db)
{
    public async Task<UltimoVueloMapaDto?> ObtenerUltimoVueloAsync(
        CancellationToken cancellationToken)
    {
        var mision = await db.Misiones
            .AsNoTracking()
            .Include(x => x.Fotos)
            .Where(x => x.Fotos.Any(
                foto => foto.Latitud.HasValue && foto.Longitud.HasValue))
            .OrderByDescending(x => x.CreadoEn)
            .ThenByDescending(x => x.IdMision)
            .FirstOrDefaultAsync(cancellationToken);

        if (mision is null)
        {
            return null;
        }

        var puntos = mision.Fotos
            .Where(x => x.Latitud.HasValue && x.Longitud.HasValue)
            .OrderBy(x => x.FechaCaptura ?? mision.Fecha)
            .ThenBy(x => x.IdMisionFoto)
            .Select(x => new PuntoRutaDto(
                x.IdMisionFoto,
                x.NombreArchivo,
                x.FechaCaptura ?? mision.Fecha,
                x.Latitud!.Value,
                x.Longitud!.Value,
                null,
                x.AnchoPx,
                x.AltoPx,
                ConstruirUrl(x.RutaOriginal),
                ConstruirUrl(x.RutaPreview),
                ConstruirUrl(x.RutaMiniatura),
                true))
            .ToList();

        return new UltimoVueloMapaDto(
            mision.IdMision,
            mision.Codigo,
            mision.Fecha,
            mision.Estado,
            0,
            "MISIONES",
            mision.Fotos.Count,
            puntos.Count,
            puntos);
    }

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";
}
