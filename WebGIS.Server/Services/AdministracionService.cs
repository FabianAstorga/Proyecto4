using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class AdministracionService(WebGisDbContext db)
{
    public async Task<IReadOnlyList<SectorAdminDto>> ListarSectoresAsync(
        CancellationToken cancellationToken)
    {
        return await db.Sectores
            .AsNoTracking()
            .Where(x => x.Activo)
            .OrderBy(x => x.Codigo)
            .Select(x => new SectorAdminDto(
                x.IdSector,
                x.Codigo,
                x.Nombre,
                x.Descripcion,
                x.Color,
                x.Activo,
                null))
            .ToListAsync(cancellationToken);
    }

    public async Task<SectorAdminDto> GuardarSectorAsync(
        long? idSector,
        GuardarSectorRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Codigo))
        {
            throw new AdministracionValidacionException("El código del sector es obligatorio.");
        }

        if (string.IsNullOrWhiteSpace(request.Nombre))
        {
            throw new AdministracionValidacionException("El nombre del sector es obligatorio.");
        }

        var codigo = request.Codigo.Trim().ToUpperInvariant();
        var duplicado = await db.Sectores.AnyAsync(
            x => x.Codigo == codigo && (!idSector.HasValue || x.IdSector != idSector.Value),
            cancellationToken);

        if (duplicado)
        {
            throw new AdministracionValidacionException("Ya existe un sector con ese código.");
        }

        var sector = idSector.HasValue
            ? await db.Sectores.FirstOrDefaultAsync(x => x.IdSector == idSector.Value, cancellationToken)
                ?? throw new AdministracionValidacionException("El sector no existe.")
            : new Sector();

        sector.Codigo = codigo;
        sector.Nombre = request.Nombre.Trim();
        sector.Descripcion = request.Descripcion.Trim();
        sector.Color = string.IsNullOrWhiteSpace(request.Color) ? "#0F766E" : request.Color.Trim();
        sector.Activo = request.Activo;

        if (!idSector.HasValue)
        {
            db.Sectores.Add(sector);
        }

        await db.SaveChangesAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(request.Geometria))
        {
            try
            {
                await db.Database.ExecuteSqlRawAsync(
                    "UPDATE epa.sector SET geom = ST_GeomFromText({0}, 4326) WHERE id_sector = {1}",
                    request.Geometria.Trim(),
                    sector.IdSector);
            }
            catch
            {
                throw new AdministracionValidacionException(
                    "La geometría no es válida. Usa WKT, por ejemplo POLYGON((...)).");
            }
        }

        return new SectorAdminDto(
            sector.IdSector,
            sector.Codigo,
            sector.Nombre,
            sector.Descripcion,
            sector.Color,
            sector.Activo,
            request.Geometria);
    }

    public async Task DesactivarSectorAsync(
        long idSector,
        CancellationToken cancellationToken)
    {
        var sector = await db.Sectores.FirstOrDefaultAsync(
            x => x.IdSector == idSector,
            cancellationToken) ?? throw new AdministracionValidacionException("El sector no existe.");

        sector.Activo = false;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task AsignarCapturaAsync(
        long idSector,
        long idCaptura,
        CancellationToken cancellationToken)
    {
        var sector = await db.Sectores
            .FirstOrDefaultAsync(x => x.IdSector == idSector, cancellationToken)
            ?? throw new AdministracionValidacionException("El sector no existe.");

        var captura = await db.SectorCapturas
            .FirstOrDefaultAsync(x => x.IdCaptura == idCaptura, cancellationToken)
            ?? throw new AdministracionValidacionException("La captura no existe.");

        if (!sector.Activo)
        {
            throw new AdministracionValidacionException(
                "No se puede asignar una captura a un sector inactivo.");
        }

        captura.IdSector = idSector;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<CategoriaAdminDto>> ListarCategoriasAsync(
        CancellationToken cancellationToken)
    {
        return await db.Categorias
            .AsNoTracking()
            .OrderBy(x => x.Nombre)
            .Select(x => new CategoriaAdminDto(
                x.IdCategoria,
                x.Nombre,
                x.Descripcion,
                x.Color,
                x.Activo))
            .ToListAsync(cancellationToken);
    }

    public async Task<CategoriaAdminDto> GuardarCategoriaAsync(
        long? idCategoria,
        GuardarCategoriaRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Nombre))
        {
            throw new AdministracionValidacionException("El nombre de la categoría es obligatorio.");
        }

        var nombre = request.Nombre.Trim();
        var duplicado = await db.Categorias.AnyAsync(
            x => x.Nombre == nombre && (!idCategoria.HasValue || x.IdCategoria != idCategoria.Value),
            cancellationToken);

        if (duplicado)
        {
            throw new AdministracionValidacionException("Ya existe una categoría con ese nombre.");
        }

        var categoria = idCategoria.HasValue
            ? await db.Categorias.FirstOrDefaultAsync(
                x => x.IdCategoria == idCategoria.Value,
                cancellationToken) ?? throw new AdministracionValidacionException("La categoría no existe.")
            : new Categoria();

        categoria.Nombre = nombre;
        categoria.Descripcion = request.Descripcion.Trim();
        categoria.Color = string.IsNullOrWhiteSpace(request.Color) ? "#0EA5E9" : request.Color.Trim();
        categoria.Activo = request.Activo;

        if (!idCategoria.HasValue)
        {
            categoria.CreadoEn = DateTimeOffset.UtcNow;
            db.Categorias.Add(categoria);
        }

        await db.SaveChangesAsync(cancellationToken);

        return new CategoriaAdminDto(
            categoria.IdCategoria,
            categoria.Nombre,
            categoria.Descripcion,
            categoria.Color,
            categoria.Activo);
    }

    public async Task DesactivarCategoriaAsync(
        long idCategoria,
        CancellationToken cancellationToken)
    {
        var categoria = await db.Categorias.FirstOrDefaultAsync(
            x => x.IdCategoria == idCategoria,
            cancellationToken) ?? throw new AdministracionValidacionException("La categoría no existe.");

        categoria.Activo = false;
        await db.SaveChangesAsync(cancellationToken);
    }
}

public sealed class AdministracionValidacionException(string message) : Exception(message);
