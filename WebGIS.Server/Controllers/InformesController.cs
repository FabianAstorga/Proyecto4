using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Route("api/informes")]
public sealed class InformesController(
    InformeService informeService,
    InformePdfService informePdfService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InformeResumenDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await informeService.ListarInformesAsync(cancellationToken));
    }

    [HttpPost]
    public async Task<ActionResult<InformeDetalleDto>> Crear(
        [FromBody] CrearInformeRequest request,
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
                User.Identity?.Name ?? "Usuario",
                request,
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

    [HttpGet("{id:long}/pdf")]
    public async Task<IActionResult> DescargarPdf(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            var archivo = await informePdfService.ObtenerAsync(id, cancellationToken);
            return File(archivo, "application/pdf", $"informe-{id}.pdf");
        }
        catch (InformeValidacionException exception)
        {
            return NotFound(new { detail = exception.Message });
        }
    }

    private bool TryObtenerUsuario(out long idUsuario) =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out idUsuario);
}

[ApiController]
[Authorize]
[Route("api/incidencias")]
public sealed class IncidenciasController(
    InformeService informeService,
    IncidenciaService incidenciaService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<IncidenciaResumenDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await informeService.ListarIncidenciasAsync(cancellationToken));
    }

    [HttpGet("registradas")]
    public async Task<ActionResult<IReadOnlyList<IncidenciaAdminDto>>> ListarRegistradas(
        CancellationToken cancellationToken)
    {
        return Ok(await incidenciaService.ListarAsync(cancellationToken));
    }
}
