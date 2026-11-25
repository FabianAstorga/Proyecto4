using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed record UsuarioAdminDto(
    long IdUsuario,
    string Nombre,
    string Email,
    string Rol,
    bool Activo,
    DateTimeOffset FechaCreacion,
    DateTimeOffset? UltimoAcceso);

public sealed class GuardarUsuarioRequest
{
    public string Nombre { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Rol { get; set; } = "OPERADOR";
    public string? Password { get; set; }
    public bool Activo { get; set; } = true;
}

public sealed class UsuarioAdminService(WebGisDbContext db)
{
    public async Task<IReadOnlyList<UsuarioAdminDto>> ListarAsync(
        CancellationToken cancellationToken)
    {
        return await db.Usuarios
            .AsNoTracking()
            .OrderBy(x => x.Nombre)
            .Select(x => new UsuarioAdminDto(
                x.IdUsuario,
                x.Nombre,
                x.Email,
                x.Rol,
                x.Activo,
                x.FechaCreacion,
                x.UltimoAcceso))
            .ToListAsync(cancellationToken);
    }

    public async Task<UsuarioAdminDto> GuardarAsync(
        long? idUsuario,
        GuardarUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Nombre) ||
            string.IsNullOrWhiteSpace(request.Email))
        {
            throw new UsuarioValidacionException("Nombre y email son obligatorios.");
        }

        var email = request.Email.Trim().ToLowerInvariant();
        var duplicado = await db.Usuarios.AnyAsync(
            x => x.Email == email && (!idUsuario.HasValue || x.IdUsuario != idUsuario.Value),
            cancellationToken);
        if (duplicado)
        {
            throw new UsuarioValidacionException("Ya existe un usuario con ese email.");
        }

        var usuario = idUsuario.HasValue
            ? await db.Usuarios.FirstOrDefaultAsync(
                x => x.IdUsuario == idUsuario.Value,
                cancellationToken) ?? throw new UsuarioValidacionException("El usuario no existe.")
            : new Usuario
            {
                FechaCreacion = DateTimeOffset.UtcNow,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(
                    string.IsNullOrWhiteSpace(request.Password) ? "Epa2026!" : request.Password),
            };

        usuario.Nombre = request.Nombre.Trim();
        usuario.Email = email;
        usuario.Rol = request.Rol.Trim().ToUpperInvariant();
        usuario.Activo = request.Activo;

        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            usuario.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password);
        }

        if (!idUsuario.HasValue)
        {
            db.Usuarios.Add(usuario);
        }

        await db.SaveChangesAsync(cancellationToken);

        return new UsuarioAdminDto(
            usuario.IdUsuario,
            usuario.Nombre,
            usuario.Email,
            usuario.Rol,
            usuario.Activo,
            usuario.FechaCreacion,
            usuario.UltimoAcceso);
    }

    public async Task DesactivarAsync(long idUsuario, CancellationToken cancellationToken)
    {
        var usuario = await db.Usuarios.FirstOrDefaultAsync(
            x => x.IdUsuario == idUsuario,
            cancellationToken) ?? throw new UsuarioValidacionException("El usuario no existe.");

        usuario.Activo = false;
        await db.SaveChangesAsync(cancellationToken);
    }
}

public sealed class UsuarioValidacionException(string message) : Exception(message);
