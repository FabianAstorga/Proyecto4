using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Authorize(Roles = "Admin")]
[Route("api/admin/usuarios")]
public sealed class AdminUsuariosController(UsuarioAdminService usuarioService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<UsuarioAdminDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await usuarioService.ListarAsync(cancellationToken));
    }

    [HttpPost]
    public async Task<ActionResult<UsuarioAdminDto>> Crear(
        [FromBody] GuardarUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await usuarioService.GuardarAsync(null, request, cancellationToken));
        }
        catch (UsuarioValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}")]
    public async Task<ActionResult<UsuarioAdminDto>> Actualizar(
        long id,
        [FromBody] GuardarUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await usuarioService.GuardarAsync(id, request, cancellationToken));
        }
        catch (UsuarioValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Desactivar(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            await usuarioService.DesactivarAsync(id, cancellationToken);
            return NoContent();
        }
        catch (UsuarioValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }
}
