using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Route("api/mapa")]
public sealed class MapaController(MapaService mapaService) : ControllerBase
{
    [HttpGet("ultimo-vuelo")]
    public async Task<ActionResult<UltimoVueloMapaDto>> UltimoVuelo(
        CancellationToken cancellationToken)
    {
        var resultado = await mapaService.ObtenerUltimoVueloAsync(cancellationToken);
        return resultado is null ? NotFound() : Ok(resultado);
    }

    [AllowAnonymous]
    [HttpGet("ultimo-vuelo-publico")]
    public async Task<ActionResult<UltimoVueloMapaDto>> UltimoVueloPublico(
        CancellationToken cancellationToken)
    {
        var resultado = await mapaService.ObtenerUltimoVueloAsync(cancellationToken);
        return resultado is null ? NotFound() : Ok(resultado);
    }
}
