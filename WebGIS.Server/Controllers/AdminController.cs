using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebGIS.Server.Dtos;
using WebGIS.Server.Services;

namespace WebGIS.Server.Controllers;

[ApiController]
[Authorize]
[Authorize(Roles = "Admin")]
[Route("api/admin/sectores")]
public sealed class AdminSectoresController(AdministracionService administracion) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SectorAdminDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await administracion.ListarSectoresAsync(cancellationToken));
    }

    [HttpPost]
    public async Task<ActionResult<SectorAdminDto>> Crear(
        [FromBody] GuardarSectorRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await administracion.GuardarSectorAsync(
                null,
                request,
                cancellationToken));
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}")]
    public async Task<ActionResult<SectorAdminDto>> Actualizar(
        long id,
        [FromBody] GuardarSectorRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await administracion.GuardarSectorAsync(
                id,
                request,
                cancellationToken));
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Desactivar(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            await administracion.DesactivarSectorAsync(id, cancellationToken);
            return NoContent();
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}/capturas/{idCaptura:long}")]
    public async Task<IActionResult> AsignarCaptura(
        long id,
        long idCaptura,
        CancellationToken cancellationToken)
    {
        try
        {
            await administracion.AsignarCapturaAsync(
                id,
                idCaptura,
                cancellationToken);
            return NoContent();
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }
}

[ApiController]
[Authorize]
[Authorize(Roles = "Admin")]
[Route("api/admin/categorias")]
public sealed class AdminCategoriasController(AdministracionService administracion) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CategoriaAdminDto>>> Listar(
        CancellationToken cancellationToken)
    {
        return Ok(await administracion.ListarCategoriasAsync(cancellationToken));
    }

    [HttpPost]
    public async Task<ActionResult<CategoriaAdminDto>> Crear(
        [FromBody] GuardarCategoriaRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await administracion.GuardarCategoriaAsync(null, request, cancellationToken));
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpPut("{id:long}")]
    public async Task<ActionResult<CategoriaAdminDto>> Actualizar(
        long id,
        [FromBody] GuardarCategoriaRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await administracion.GuardarCategoriaAsync(id, request, cancellationToken));
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Desactivar(
        long id,
        CancellationToken cancellationToken)
    {
        try
        {
            await administracion.DesactivarCategoriaAsync(id, cancellationToken);
            return NoContent();
        }
        catch (AdministracionValidacionException exception)
        {
            return BadRequest(new { detail = exception.Message });
        }
    }
}

[ApiController]
[Authorize]
[Route("api/categorias")]
public sealed class CategoriasController(AdministracionService administracion) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CategoriaAdminDto>>> Listar(
        CancellationToken cancellationToken)
    {
        var categorias = await administracion.ListarCategoriasAsync(cancellationToken);
        return Ok(categorias.Where(x => x.Activo));
    }
}
