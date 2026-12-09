using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Route("api/misiones")]
public sealed class MisionesController(MisionService misionService, MisionPdfService misionPdfService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<MisionResumenDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await misionService.ListarAsync(cancellationToken));
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<MisionDetalleDto>> Obtener(
        long id,
        CancellationToken cancellationToken)
    {
        var mision = await misionService.ObtenerAsync(id, cancellationToken);
        return mision is null ? NotFound() : Ok(mision);
    }

    [HttpPost]
    [RequestSizeLimit(250_000_000)]
    public async Task<ActionResult<MisionDetalleDto>> Crear(
        [FromForm] CrearMisionRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await misionService.CrearAsync(
                idUsuario,
                request.Archivos,
                cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}/favorita")]
    public async Task<ActionResult<MisionResumenDto>> CambiarFavorita(
        long id,
        [FromBody] GuardarFavoritaRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await misionService.CambiarFavoritaAsync(
                id,
                request.Favorita,
                cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPost("{id:long}/contar")]
    public async Task<ActionResult<MisionDetalleDto>> Contar(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await misionService.ContarAsync(id, cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}/conteos/{idCaptura:long}")]
    public async Task<ActionResult<MisionDetalleDto>> GuardarConteo(
        long id,
        long idCaptura,
        [FromBody] GuardarConteoRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await misionService.GuardarConteoAsync(
                id,
                idCaptura,
                request,
                idUsuario,
                cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}/conteos/{idCaptura:long}/detecciones")]
    public async Task<ActionResult<MisionDetalleDto>> GuardarDetecciones(
        long id,
        long idCaptura,
        [FromBody] GuardarDeteccionesRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await misionService.GuardarDeteccionesAsync(
                id,
                idCaptura,
                request,
                idUsuario,
                cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpGet("{id:long}/comparar")]
    public async Task<ActionResult<ComparacionMisionDto>> Comparar(
        long id,
        [FromQuery] string modo = "anterior",
        [FromQuery] long? baseId = null,
        [FromQuery] long? fechaId = null,
        CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await misionService.CompararAsync(
                id,
                modo,
                baseId,
                fechaId,
                cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpGet("{id:long}/comparar/pdf")]
    public async Task<IActionResult> CompararPdf(
        long id,
        [FromQuery] string modo = "anterior",
        [FromQuery] long? baseId = null,
        [FromQuery] long? fechaId = null,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var pdf = await misionPdfService.GenerarAsync(
                id,
                modo,
                baseId,
                fechaId,
                cancellationToken);
            return File(pdf, "application/pdf", $"reporte-mision-{id}.pdf");
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpGet("fechas-especiales")]
    public async Task<ActionResult<IReadOnlyList<FechaEspecialDto>>> ListarFechas(
        CancellationToken cancellationToken)
    {
        return Ok(await misionService.ListarFechasEspecialesAsync(cancellationToken));
    }

    [HttpDelete("fechas-especiales/{id:long}")]
    public async Task<IActionResult> EliminarFecha(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            await misionService.EliminarFechaEspecialAsync(id, cancellationToken);
            return NoContent();
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPost("fechas-especiales")]
    public async Task<ActionResult<FechaEspecialDto>> CrearFecha(
        [FromBody] GuardarFechaEspecialRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario))
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await misionService.CrearFechaEspecialAsync(
                request,
                idUsuario,
                cancellationToken));
        }
        catch (MisionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    private bool TryObtenerUsuario(out long idUsuario) =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out idUsuario);
}
