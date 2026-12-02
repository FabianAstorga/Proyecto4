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
        [FromForm] YoloDetectarRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Prompt))
        {
            return BadRequest(new { detail = "Indica al menos una clase a detectar." });
        }

        if (request.ImagenA is null || request.ImagenB is null ||
            request.ImagenA.Length == 0 || request.ImagenB.Length == 0)
        {
            return BadRequest(new { detail = "Debes enviar las imagenes A y B." });
        }

        try
        {
            return Ok(await yoloService.CompararAsync(
                request.Prompt.Trim(),
                request.ImagenA,
                request.ImagenB,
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
