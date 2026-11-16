using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Route("api/yolo")]
public sealed class YoloController(YoloService yoloService) : ControllerBase
{
    [HttpPost("detectar")]
    [RequestSizeLimit(60_000_000)]
    public async Task<ActionResult<ComparacionYoloDto>> Detectar(
        [FromForm] string prompt,
        [FromForm] IFormFile imagenA,
        [FromForm] IFormFile imagenB,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(prompt))
        {
            return BadRequest(new { detail = "Indica al menos una clase a detectar." });
        }

        if (imagenA.Length == 0 || imagenB.Length == 0)
        {
            return BadRequest(new { detail = "Debes enviar las imagenes A y B." });
        }

        try
        {
            return Ok(await yoloService.CompararAsync(
                prompt.Trim(),
                imagenA,
                imagenB,
                cancellationToken));
        }
        catch (YoloServiceException exception)
        {
            return StatusCode(
                StatusCodes.Status502BadGateway,
                new { detail = exception.Message });
        }
    }
}
