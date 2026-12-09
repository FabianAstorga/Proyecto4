using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/publico/informes")]
public sealed class InformesPublicosController(InformeService informeService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InformeResumenDto>>> Listar(
        CancellationToken cancellationToken)
    {
        var informes = await informeService.ListarInformesAsync(cancellationToken);
        return Ok(informes.Where(x => x.Estado == "LISTO"));
    }

    [HttpGet("ultimos")]
    public async Task<ActionResult<IReadOnlyList<InformeResumenDto>>> Ultimos(
        CancellationToken cancellationToken)
    {
        var informes = await informeService.ListarInformesAsync(cancellationToken);
        return Ok(informes
            .Where(x => x.Estado == "LISTO")
            .Take(5));
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<InformeDetalleDto>> Obtener(
        long id,
        CancellationToken cancellationToken)
    {
        var informe = await informeService.ObtenerInformeAsync(id, cancellationToken);
        return informe is null || informe.Estado != "LISTO" ? NotFound() : Ok(informe);
    }
}
