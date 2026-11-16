using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Route("api/informes")]
public sealed class InformesController(InformeService informeService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InformeResumenDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await informeService.ListarInformesAsync(cancellationToken));
    }

    [HttpGet("plantilla")]
    public async Task<ActionResult<InformeDetalleDto>> ObtenerPlantilla(
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        var plantilla = await informeService.ObtenerPlantillaAsync(
            idUsuario,
            cancellationToken);

        return plantilla is null ? NoContent() : Ok(plantilla);
    }

    [HttpPost("plantilla")]
    public async Task<ActionResult<InformeDetalleDto>> GuardarPlantilla(
        [FromBody] GuardarPlantillaRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await informeService.GuardarPlantillaAsync(
                idUsuario,
                User.Identity?.Name ?? "Usuario",
                request,
                cancellationToken));
        }
        catch (InformeValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPost]
    public async Task<ActionResult<InformeDetalleDto>> Crear(
        [FromBody] CrearInformeRequest? request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            var informe = await informeService.CrearInformeAsync(
                idUsuario,
                request?.Comparacion,
                cancellationToken);

            return CreatedAtAction(nameof(Obtener), new { id = informe.IdInforme }, informe);
        }
        catch (InformeValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<InformeDetalleDto>> Obtener(
        long id,
        CancellationToken cancellationToken)
    {
        var informe = await informeService.ObtenerInformeAsync(id, cancellationToken);
        return informe is null ? NotFound() : Ok(informe);
    }

    private bool TryObtenerUsuario(out long idUsuario) =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out idUsuario);
}

[ApiController]
[Authorize]
[Route("api/incidencias")]
public sealed class IncidenciasController(InformeService informeService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<IncidenciaResumenDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await informeService.ListarIncidenciasAsync(cancellationToken));
    }
}
