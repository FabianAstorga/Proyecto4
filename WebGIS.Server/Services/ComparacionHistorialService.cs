using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed record ComparacionHistorialDto(
    long IdComparacion,
    string Modulo,
    JsonElement Datos,
    DateTimeOffset CreadoEn);

public sealed class GuardarComparacionRequest
{
    public string Modulo { get; set; } = "comparador";
    public JsonElement Datos { get; set; }
}

public sealed class ComparacionHistorialService(WebGisDbContext db)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public async Task<IReadOnlyList<ComparacionHistorialDto>> ListarAsync(
        long idUsuario,
        CancellationToken cancellationToken)
    {
        var items = await db.Comparaciones
            .AsNoTracking()
            .Where(x => x.IdUsuario == idUsuario)
            .OrderByDescending(x => x.CreadoEn)
            .ToListAsync(cancellationToken);

        return items.Select(x => new ComparacionHistorialDto(
            x.IdComparacion,
            x.Modulo,
            JsonSerializer.Deserialize<JsonElement>(x.Datos),
            x.CreadoEn)).ToList();
    }

    public async Task<ComparacionHistorialDto> GuardarAsync(
        long idUsuario,
        GuardarComparacionRequest request,
        CancellationToken cancellationToken)
    {
        var comparacion = new ComparacionHistorial
        {
            IdUsuario = idUsuario,
            Modulo = string.IsNullOrWhiteSpace(request.Modulo) ? "comparador" : request.Modulo,
            Datos = JsonSerializer.Serialize(request.Datos, JsonOptions),
            CreadoEn = DateTimeOffset.UtcNow,
        };

        db.Comparaciones.Add(comparacion);
        await db.SaveChangesAsync(cancellationToken);

        return new ComparacionHistorialDto(
            comparacion.IdComparacion,
            comparacion.Modulo,
            request.Datos,
            comparacion.CreadoEn);
    }
}
