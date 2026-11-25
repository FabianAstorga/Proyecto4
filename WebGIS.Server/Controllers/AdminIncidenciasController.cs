using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Authorize(Roles = "Admin")]
[Route("api/admin/incidencias")]
public sealed class AdminIncidenciasController(IncidenciaService incidenciaService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<IncidenciaAdminDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await incidenciaService.ListarAsync(cancellationToken));
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<IncidenciaAdminDto>> Obtener(
        long id,
        CancellationToken cancellationToken)
    {
        var incidencia = await incidenciaService.ObtenerAsync(id, cancellationToken);
        return incidencia is null ? NotFound() : Ok(incidencia);
    }

    [HttpPost]
    public async Task<ActionResult<IncidenciaAdminDto>> Crear(
        [FromBody] GuardarIncidenciaRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await incidenciaService.GuardarAsync(
                idUsuario,
                null,
                request,
                cancellationToken));
        }
        catch (IncidenciaValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}")]
    public async Task<ActionResult<IncidenciaAdminDto>> Actualizar(
        long id,
        [FromBody] GuardarIncidenciaRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await incidenciaService.GuardarAsync(
                idUsuario,
                id,
                request,
                cancellationToken));
        }
        catch (IncidenciaValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Eliminar(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            await incidenciaService.EliminarAsync(id, cancellationToken);
            return NoContent();
        }
        catch (IncidenciaValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    private bool TryObtenerUsuario(out long idUsuario) =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out idUsuario);
}
