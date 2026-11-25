using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Route("api/comparaciones")]
public sealed class ComparacionesController(
    ComparacionHistorialService comparacionService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ComparacionHistorialDto>>> Listar(
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario)) return Unauthorized();
        return Ok(await comparacionService.ListarAsync(idUsuario, cancellationToken));
    }

    [HttpPost]
    public async Task<ActionResult<ComparacionHistorialDto>> Guardar(
        [FromBody] GuardarComparacionRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuario(out var idUsuario)) return Unauthorized();
        return Ok(await comparacionService.GuardarAsync(
            idUsuario,
            request,
            cancellationToken));
    }

    private bool TryObtenerUsuario(out long idUsuario) =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out idUsuario);
}
