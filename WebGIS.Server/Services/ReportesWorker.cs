using Microsoft.AspNetCore.SignalR;
using WebGIS.Server.Hubs;

namespace WebGIS.Server.Services;

public sealed class ReportesWorker(
    ReportesQueue queue,
    IHubContext<ReportesHub> hub,
    IServiceScopeFactory scopeFactory,
    ILogger<ReportesWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var evento in queue.ReadAllAsync(stoppingToken))
        {
            logger.LogInformation(
                "Informe {IdInforme} recibido en estado {Estado}",
                evento.IdInforme,
                evento.Estado);

            if (evento.Estado != "GENERANDO")
            {
                await hub.Clients.All.SendAsync(
                    "ReporteActualizado",
                    evento,
                    stoppingToken);
                continue;
            }

            try
            {
                using var scope = scopeFactory.CreateScope();
                var pdfService = scope.ServiceProvider.GetRequiredService<InformePdfService>();
                await pdfService.GenerarAsync(evento.IdInforme, stoppingToken);

                var actualizado = evento with { Estado = "LISTO" };
                await hub.Clients.All.SendAsync(
                    "ReporteActualizado",
                    actualizado,
                    stoppingToken);
            }
            catch (Exception exception)
            {
                logger.LogError(
                    exception,
                    "No fue posible generar el PDF del informe {IdInforme}",
                    evento.IdInforme);

                await hub.Clients.All.SendAsync(
                    "ReporteActualizado",
                    evento with { Estado = "ERROR" },
                    stoppingToken);
            }
        }
    }
}
