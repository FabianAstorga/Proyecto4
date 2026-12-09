using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/admin/capturas")]
public sealed class AdminCapturasController(
    RoiService roiService,
    MisionService misionService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CapturaRoiDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await roiService.ListarAsync(cancellationToken));
    }

    [HttpPut("{id:long}/roi")]
    public async Task<ActionResult<CapturaRoiDto>> GuardarRoi(
        long id,
        [FromBody] GuardarRoiRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await roiService.GuardarRoiAsync(
                id,
                request,
                ObtenerUsuario(),
                cancellationToken));
        }
        catch (RoiValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPost("{id:long}/imagen")]
    [RequestSizeLimit(60_000_000)]
    public async Task<ActionResult<CapturaRoiDto>> GuardarImagen(
        long id,
        [FromForm] IFormFile archivo,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await roiService.GuardarImagenReferenciaAsync(
                id,
                archivo,
                ObtenerUsuario(),
                cancellationToken));
        }
        catch (RoiValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPost("{id:long}/recalcular")]
    public async Task<IActionResult> Recalcular(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            var procesadas = await misionService.RecalcularPorCapturaAsync(
                id,
                cancellationToken);
            return Ok(new { misionesRecalculadas = procesadas });
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPost("{id:long}/recorte")]
    [RequestSizeLimit(60_000_000)]
    public async Task<IActionResult> Recorte(
        long id,
        [FromForm] IFormFile archivo,
        CancellationToken cancellationToken)
    {
        try
        {
            var bytes = await roiService.CrearRecorteAsync(id, archivo, cancellationToken);
            return File(bytes, "image/jpeg", $"roi-{id}.jpg");
        }
        catch (RoiValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    private long? ObtenerUsuario() =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out var id)
            ? id
            : null;
}
