using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class IncidenciaService(WebGisDbContext db)
{
    public async Task<IReadOnlyList<IncidenciaAdminDto>> ListarAsync(
        CancellationToken cancellationToken)
    {
        var incidencias = await db.Incidencias
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.CategoriaEntidad)
            .Include(x => x.Evidencias)
            .ThenInclude(x => x.Fotografia)
            .Include(x => x.Informes)
            .ThenInclude(x => x.Informe)
            .OrderByDescending(x => x.Fecha)
            .ToListAsync(cancellationToken);

        var historiales = await db.Historiales
            .AsNoTracking()
            .Where(x => incidencias.Select(i => i.IdIncidencia).Contains(x.IdIncidencia))
            .OrderBy(x => x.FechaCambio)
            .Select(x => new
            {
                x.IdIncidencia,
                Dto = new HistorialAdminDto(
                    x.FechaCambio,
                    x.EstadoAnterior,
                    x.EstadoNuevo),
            })
            .ToListAsync(cancellationToken);

        var porIncidencia = historiales
            .GroupBy(x => x.IdIncidencia)
            .ToDictionary(
                grupo => grupo.Key,
                grupo => (IReadOnlyList<HistorialAdminDto>)grupo
                    .Select(x => x.Dto)
                    .ToList());

        return incidencias
            .Select(x => Map(
                x,
                porIncidencia.TryGetValue(x.IdIncidencia, out var historial)
                    ? historial
                    : []))
            .ToList();
    }

    public async Task<IncidenciaAdminDto?> ObtenerAsync(
        long idIncidencia,
        CancellationToken cancellationToken)
    {
        var incidencia = await db.Incidencias
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.CategoriaEntidad)
            .Include(x => x.Evidencias)
            .ThenInclude(x => x.Fotografia)
            .Include(x => x.Informes)
            .ThenInclude(x => x.Informe)
            .FirstOrDefaultAsync(x => x.IdIncidencia == idIncidencia, cancellationToken);

        if (incidencia is null) return null;

        var historial = await db.Historiales
            .AsNoTracking()
            .Where(x => x.IdIncidencia == idIncidencia)
            .OrderBy(x => x.FechaCambio)
            .Select(x => new HistorialAdminDto(
                x.FechaCambio,
                x.EstadoAnterior,
                x.EstadoNuevo))
            .ToListAsync(cancellationToken);

        return Map(incidencia, historial);
    }

    public async Task<IncidenciaAdminDto> GuardarAsync(
        long idUsuario,
        long? idIncidencia,
        GuardarIncidenciaRequest request,
        CancellationToken cancellationToken)
    {
        if (request.IdSector <= 0)
        {
            throw new IncidenciaValidacionException("Debes seleccionar un sector.");
        }

        if (string.IsNullOrWhiteSpace(request.Descripcion))
        {
            throw new IncidenciaValidacionException("La descripción de la incidencia es obligatoria.");
        }

        var sector = await db.Sectores
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.IdSector == request.IdSector, cancellationToken)
            ?? throw new IncidenciaValidacionException("El sector seleccionado no existe.");

        var categoria = request.IdCategoria.HasValue
            ? await db.Categorias.AsNoTracking().FirstOrDefaultAsync(
                x => x.IdCategoria == request.IdCategoria.Value,
                cancellationToken)
            : null;

        if (request.IdCategoria.HasValue && categoria is null)
        {
            throw new IncidenciaValidacionException("La categoría seleccionada no existe.");
        }

        var fotos = await db.Fotografias
            .AsNoTracking()
            .Where(x => request.FotoIds.Contains(x.IdFoto))
            .ToListAsync(cancellationToken);

        if (fotos.Count != request.FotoIds.Distinct().Count())
        {
            throw new IncidenciaValidacionException("Una o más evidencias no existen.");
        }

        var incidencia = idIncidencia.HasValue
            ? await db.Incidencias.FirstOrDefaultAsync(
                x => x.IdIncidencia == idIncidencia.Value,
                cancellationToken) ?? throw new IncidenciaValidacionException("La incidencia no existe.")
            : new Incidencia
            {
                CodigoIncidencia = $"INC-{DateTime.UtcNow.Year}-{await db.Incidencias.CountAsync(cancellationToken) + 1:000}",
                Fecha = DateTimeOffset.UtcNow,
                IdUsuario = idUsuario,
            };

        var estadoAnterior = idIncidencia.HasValue ? incidencia.Estado : null;
        incidencia.IdCategoria = request.IdCategoria;
        incidencia.Categoria = categoria?.Nombre ?? "Otro";
        incidencia.Descripcion = request.Descripcion.Trim();
        incidencia.Estado = string.IsNullOrWhiteSpace(request.Estado) ? "Pendiente" : request.Estado;
        incidencia.Severidad = string.IsNullOrWhiteSpace(request.Severidad) ? "Media" : request.Severidad;
        incidencia.IdSector = sector.IdSector;
        incidencia.Latitud = request.Latitud;
        incidencia.Longitud = request.Longitud;

        if (!idIncidencia.HasValue)
        {
            db.Incidencias.Add(incidencia);
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        try
        {
            await db.SaveChangesAsync(cancellationToken);

            var latitud = request.Latitud ?? 0;
            var longitud = request.Longitud ?? 0;
            await db.Database.ExecuteSqlRawAsync(
                "UPDATE epa.incidencia SET ubicacion = ST_SetSRID(ST_MakePoint({0}, {1}), 4326) WHERE id_incidencia = {2}",
                longitud,
                latitud,
                incidencia.IdIncidencia);

            var existentes = await db.Evidencias
                .Where(x => x.IdIncidencia == incidencia.IdIncidencia)
                .ToListAsync(cancellationToken);
            db.Evidencias.RemoveRange(existentes);

            var orden = (short)1;
            foreach (var foto in fotos.OrderBy(x => request.FotoIds.IndexOf(x.IdFoto)))
            {
                db.Evidencias.Add(new Evidencia
                {
                    IdIncidencia = incidencia.IdIncidencia,
                    IdFoto = foto.IdFoto,
                    IdUsuario = idUsuario,
                    Orden = orden++,
                    Tipo = "FOTO",
                    FechaAsociacion = DateTimeOffset.UtcNow,
                });
            }

            if (!string.Equals(estadoAnterior, incidencia.Estado, StringComparison.OrdinalIgnoreCase))
            {
                db.Historiales.Add(new Historial
                {
                    IdIncidencia = incidencia.IdIncidencia,
                    FechaCambio = DateTimeOffset.UtcNow,
                    EstadoAnterior = estadoAnterior,
                    EstadoNuevo = incidencia.Estado,
                    IdUsuario = idUsuario,
                });
            }

            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch
        {
            await transaction.RollbackAsync(CancellationToken.None);
            throw;
        }

        return await ObtenerAsync(incidencia.IdIncidencia, cancellationToken)
            ?? throw new IncidenciaValidacionException("No fue posible recuperar la incidencia.");
    }

    public async Task EliminarAsync(
        long idIncidencia,
        CancellationToken cancellationToken)
    {
        var incidencia = await db.Incidencias
            .FirstOrDefaultAsync(x => x.IdIncidencia == idIncidencia, cancellationToken)
            ?? throw new IncidenciaValidacionException("La incidencia no existe.");

        var asociada = await db.InformeIncidencias
            .AnyAsync(x => x.IdIncidencia == idIncidencia, cancellationToken);

        if (asociada)
        {
            throw new IncidenciaValidacionException(
                "No puedes eliminar una incidencia asociada a un informe.");
        }

        db.Incidencias.Remove(incidencia);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static IncidenciaAdminDto Map(
        Incidencia incidencia,
        IReadOnlyList<HistorialAdminDto> historial)
    {
        var evidencias = incidencia.Evidencias
            .OrderBy(x => x.Orden)
            .Select(x => new EvidenciaAdminDto(
                x.IdFoto,
                x.Fotografia?.NombreArchivo ?? string.Empty,
                ConstruirUrl(x.Fotografia?.RutaRelativa) ?? string.Empty,
                ConstruirUrl(x.Fotografia?.RutaPreview),
                ConstruirUrl(x.Fotografia?.RutaMiniatura),
                x.Tipo,
                x.Orden))
            .ToList();

        return new IncidenciaAdminDto(
            incidencia.IdIncidencia,
            incidencia.CodigoIncidencia,
            incidencia.IdCategoria,
            incidencia.CategoriaEntidad?.Nombre ?? incidencia.Categoria,
            incidencia.Descripcion,
            incidencia.Estado,
            incidencia.Severidad,
            incidencia.Fecha,
            incidencia.IdSector,
            incidencia.Sector?.Codigo ?? string.Empty,
            incidencia.Latitud,
            incidencia.Longitud,
            evidencias,
            historial,
            incidencia.Informes
                .Where(x => x.Informe is not null)
                .OrderByDescending(x => x.Informe!.CreadoEn)
                .Select(x => new InformeAsociadoDto(
                    x.Informe!.IdInforme,
                    x.Informe.Numero,
                    x.Informe.Estado,
                    x.Informe.CreadoEn))
                .ToList());
    }

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";
}

public sealed class IncidenciaValidacionException(string message) : Exception(message);
