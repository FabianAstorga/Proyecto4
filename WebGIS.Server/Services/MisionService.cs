using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class MisionService(
    WebGisDbContext db,
    IWebHostEnvironment environment,
    IConfiguration configuration,
    RoiService roiService,
    YoloService yoloService,
    ILogger<MisionService> logger)
{
    private static readonly HashSet<string> ExtensionesValidas =
        new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".webp" };

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    private static readonly TimeZoneInfo ZonaHorariaChile = ObtenerZonaHorariaChile();

    private static TimeZoneInfo ObtenerZonaHorariaChile()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("America/Santiago");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Pacific SA Standard Time");
        }
    }

    private static DateTimeOffset HoraChile(DateTimeOffset valor) =>
        TimeZoneInfo.ConvertTime(valor, ZonaHorariaChile);

    public async Task<IReadOnlyList<MisionResumenDto>> ListarAsync(
        CancellationToken cancellationToken)
    {
        var misiones = await db.Misiones
            .AsNoTracking()
            .Include(x => x.Fotos)
            .OrderByDescending(x => x.Fecha)
            .ThenByDescending(x => x.IdMision)
            .ToListAsync(cancellationToken);

        return misiones.Select(MapResumen).ToList();
    }

    public async Task<MisionDetalleDto?> ObtenerAsync(
        long idMision,
        CancellationToken cancellationToken)
    {
        var mision = await db.Misiones
            .AsNoTracking()
            .Include(x => x.Fotos)
            .Include(x => x.Conteos)
            .FirstOrDefaultAsync(x => x.IdMision == idMision, cancellationToken);

        if (mision is null) return null;

        var capturas = await db.SectorCapturas
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.Roi)
            .Where(x => x.Activo)
            .OrderBy(x => x.Orden)
            .ToListAsync(cancellationToken);

        var fotos = mision.Fotos.ToDictionary(x => x.IdCaptura);
        var conteos = mision.Conteos.ToDictionary(x => x.IdCaptura);

        return new MisionDetalleDto(
            mision.IdMision,
            mision.Codigo,
            mision.Fecha,
            HoraChile(mision.CreadoEn),
            mision.Estado,
            mision.Notas,
            mision.TotalFotos,
            capturas.Count(captura => fotos.ContainsKey(captura.IdCaptura)),
            mision.Favorita,
            capturas.Select(captura =>
            {
                fotos.TryGetValue(captura.IdCaptura, out var foto);
                conteos.TryGetValue(captura.IdCaptura, out var conteo);
                return MapCaptura(captura, foto, conteo);
            }).ToList());
    }

    public async Task<MisionDetalleDto> CrearAsync(
        long idUsuario,
        IReadOnlyList<IFormFile> archivos,
        CancellationToken cancellationToken)
    {
        if (archivos.Count == 0)
        {
            throw new MisionValidacionException("Debes adjuntar las fotos de la misión.");
        }

        var capturas = await db.SectorCapturas
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.Roi)
            .Where(x => x.Activo)
            .OrderBy(x => x.Orden)
            .ToListAsync(cancellationToken);

        if (capturas.Count == 0)
        {
            throw new MisionValidacionException("No hay capturas estándar configuradas.");
        }

        var ahora = DateTimeOffset.UtcNow;
        var ahoraChile = HoraChile(ahora);
        var sufijo = Guid.NewGuid().ToString("N")[..4].ToUpperInvariant();
        var mision = new Mision
        {
            Codigo = $"MISION-{ahoraChile:dd'/'MM'/'yy}-{ahoraChile:HH'/'mm'/'ss}-{sufijo}",
            Fecha = ahora,
            Estado = "RECIBIDA",
            IdUsuario = idUsuario,
            TotalFotos = 0,
            Notas = string.Empty,
            CreadoEn = ahora,
        };

        db.Misiones.Add(mision);
        await db.SaveChangesAsync(cancellationToken);

        var carpetaRelativa = $"misiones/{mision.IdMision}";
        var carpeta = Path.Combine(
            ObtenerRaizMedia(),
            carpetaRelativa.Replace('/', Path.DirectorySeparatorChar));
        Directory.CreateDirectory(carpeta);

        var usadas = new HashSet<long>();
        var hashes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var rechazos = new List<string>();
        var fechas = new List<DateTimeOffset>();
        var maxBytes = Math.Max(
            1,
            configuration.GetValue<long?>("Storage:MaxFileSizeMb") ?? 25) * 1024L * 1024L;

        foreach (var archivo in archivos)
        {
            cancellationToken.ThrowIfCancellationRequested();

            if (archivo.Length == 0 || archivo.Length > maxBytes)
            {
                rechazos.Add($"{archivo.FileName}: archivo vacío o demasiado grande.");
                continue;
            }

            var extension = Path.GetExtension(archivo.FileName);
            if (!ExtensionesValidas.Contains(extension))
            {
                rechazos.Add($"{archivo.FileName}: formato no permitido.");
                continue;
            }

            using var memoria = new MemoryStream();
            await archivo.CopyToAsync(memoria, cancellationToken);
            var contenido = memoria.ToArray();

            if (!ImageHeaderReader.TryLeerDimensiones(contenido, out var ancho, out var alto))
            {
                rechazos.Add($"{archivo.FileName}: no fue posible leer dimensiones.");
                continue;
            }

            var metadatos = DjiMetadataExtractor.Extraer(contenido, ancho);
            if (!metadatos.Latitud.HasValue || !metadatos.Longitud.HasValue)
            {
                rechazos.Add($"{archivo.FileName}: no contiene coordenadas GPS.");
                continue;
            }

            var captura = capturas
                .Select(item => new
                {
                    Captura = item,
                    Distancia = DistanciaMetros(
                        metadatos.Latitud.Value,
                        metadatos.Longitud.Value,
                        item.Latitud,
                        item.Longitud),
                })
                .Where(item => item.Distancia <= item.Captura.RadioMetros)
                .OrderBy(item => item.Distancia)
                .FirstOrDefault();

            if (captura is null)
            {
                rechazos.Add($"{archivo.FileName}: no pertenece a ninguna captura estándar.");
                continue;
            }

            if (usadas.Contains(captura.Captura.IdCaptura))
            {
                rechazos.Add($"{archivo.FileName}: la captura {captura.Captura.Nombre} ya tiene una foto.");
                continue;
            }

            var hash = Convert.ToHexString(SHA256.HashData(contenido)).ToLowerInvariant();
            if (!hashes.Add(hash))
            {
                rechazos.Add($"{archivo.FileName}: archivo duplicado.");
                continue;
            }

            var nombreGuardado = $"{Guid.NewGuid():N}{extension.ToLowerInvariant()}";
            var rutaRelativa = $"{carpetaRelativa}/{nombreGuardado}";
            var rutaAbsoluta = Path.Combine(carpeta, nombreGuardado);
            await File.WriteAllBytesAsync(rutaAbsoluta, contenido, cancellationToken);

            var derivados = await ImageDerivativeService.GenerarAsync(
                rutaAbsoluta,
                rutaRelativa,
                Path.GetFileNameWithoutExtension(archivo.FileName),
                ancho,
                alto,
                cancellationToken);

            string? rutaRoi = null;
            try
            {
                var recorte = await roiService.CrearRecorteAsync(
                    captura.Captura.IdCaptura,
                    contenido,
                    cancellationToken);
                var nombreRoi = $"roi-{captura.Captura.IdCaptura}.jpg";
                rutaRoi = $"{carpetaRelativa}/{nombreRoi}";
                await File.WriteAllBytesAsync(
                    Path.Combine(carpeta, nombreRoi),
                    recorte,
                    cancellationToken);
            }
            catch (RoiValidacionException exception)
            {
                logger.LogWarning(
                    exception,
                    "No se pudo generar recorte ROI para la captura {Captura}.",
                    captura.Captura.Nombre);
            }

            var fechaCaptura = metadatos.FechaCaptura ?? ahora;
            fechas.Add(fechaCaptura);
            usadas.Add(captura.Captura.IdCaptura);

            db.MisionFotos.Add(new MisionFoto
            {
                IdMision = mision.IdMision,
                IdCaptura = captura.Captura.IdCaptura,
                IdSector = captura.Captura.IdSector,
                NombreArchivo = LimpiarNombre(archivo.FileName),
                RutaOriginal = rutaRelativa,
                RutaPreview = derivados.RutaPreview,
                RutaMiniatura = derivados.RutaMiniatura,
                RutaRoi = rutaRoi,
                AnchoPx = ancho,
                AltoPx = alto,
                Latitud = metadatos.Latitud,
                Longitud = metadatos.Longitud,
                FechaCaptura = fechaCaptura,
                Metadatos = metadatos.Json,
                HashSha256 = hash,
                CreadoEn = ahora,
            });
        }

        mision.TotalFotos = usadas.Count;
        mision.Estado = usadas.Count < capturas.Count
            ? "INCOMPLETA"
            : capturas.Any(captura => !TieneRoi(captura))
                ? "PENDIENTE_ROI"
                : "COMPLETA";
        if (fechas.Count > 0) mision.Fecha = fechas.Min();
        if (rechazos.Count > 0)
        {
            mision.Notas = string.Join(Environment.NewLine, rechazos);
        }

        await db.SaveChangesAsync(cancellationToken);
        await ContarAsync(mision.IdMision, cancellationToken);

        return await ObtenerAsync(mision.IdMision, cancellationToken)
            ?? throw new MisionValidacionException("No fue posible recuperar la misión.");
    }

    public async Task<MisionDetalleDto> ContarAsync(
        long idMision,
        CancellationToken cancellationToken)
    {
        var mision = await db.Misiones
            .Include(x => x.Fotos)
            .Include(x => x.Conteos)
            .FirstOrDefaultAsync(x => x.IdMision == idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");

        foreach (var foto in mision.Fotos)
        {
            var existente = mision.Conteos.FirstOrDefault(x => x.IdCaptura == foto.IdCaptura);
            if (existente?.Confirmado == true) continue;

            await ContarFotoAsync(mision, foto, existente, cancellationToken);
        }

        await ActualizarEstadoAsync(mision, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return await ObtenerAsync(mision.IdMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");
    }

    public async Task<int> RecalcularPorCapturaAsync(
        long idCaptura,
        CancellationToken cancellationToken)
    {
        var capturaExiste = await db.SectorCapturas
            .AsNoTracking()
            .AnyAsync(x => x.IdCaptura == idCaptura, cancellationToken);

        if (!capturaExiste)
        {
            throw new MisionValidacionException("La captura estándar no existe.");
        }

        var misiones = await db.Misiones
            .Include(x => x.Fotos)
            .Include(x => x.Conteos)
            .Where(x => x.Fotos.Any(foto => foto.IdCaptura == idCaptura))
            .ToListAsync(cancellationToken);

        var procesadas = 0;
        foreach (var mision in misiones)
        {
            var foto = mision.Fotos.FirstOrDefault(x => x.IdCaptura == idCaptura);
            if (foto is null) continue;

            var existente = mision.Conteos.FirstOrDefault(x => x.IdCaptura == idCaptura);
            if (existente?.Confirmado == true) continue;

            if (await ContarFotoAsync(mision, foto, existente, cancellationToken))
            {
                procesadas++;
            }

            await ActualizarEstadoAsync(mision, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        return procesadas;
    }

    private async Task<bool> ContarFotoAsync(
        Mision mision,
        MisionFoto foto,
        ConteoCamion? existente,
        CancellationToken cancellationToken)
    {
        var rutaOriginal = Path.Combine(
            ObtenerRaizMedia(),
            (foto.RutaOriginal ?? string.Empty)
                .Replace('/', Path.DirectorySeparatorChar));

        if (!File.Exists(rutaOriginal)) return false;

        try
        {
            var contenidoOriginal = await File.ReadAllBytesAsync(
                rutaOriginal,
                cancellationToken);
            var bytes = await roiService.CrearRecorteAsync(
                foto.IdCaptura,
                contenidoOriginal,
                cancellationToken);

            var carpeta = Path.GetDirectoryName(rutaOriginal);
            if (!string.IsNullOrWhiteSpace(carpeta))
            {
                var nombreRoi = $"roi-{foto.IdCaptura}.jpg";
                await File.WriteAllBytesAsync(
                    Path.Combine(carpeta, nombreRoi),
                    bytes,
                    cancellationToken);
                foto.RutaRoi = $"misiones/{mision.IdMision}/{nombreRoi}";
            }

            var resultado = await yoloService.ContarAsync(
                bytes,
                foto.NombreArchivo,
                "image/jpeg",
                cancellationToken);

            if (existente is null)
            {
                existente = new ConteoCamion
                {
                    IdMision = mision.IdMision,
                    IdCaptura = foto.IdCaptura,
                    IdMisionFoto = foto.IdMisionFoto,
                    CreadoEn = DateTimeOffset.UtcNow,
                    IdUsuario = mision.IdUsuario,
                };
                db.ConteosCamion.Add(existente);
                mision.Conteos.Add(existente);
            }

            existente.Total = resultado.Total;
            existente.ConContenedor = 0;
            existente.SinContenedor = 0;
            existente.AnchoRoi = resultado.Ancho;
            existente.AltoRoi = resultado.Alto;
            existente.Automatico = true;
            existente.Confirmado = false;
            existente.Corregido = false;
            existente.Detecciones = JsonSerializer.Serialize(resultado.Detecciones, JsonOptions);
            existente.Modelo = "visdrone-yolo26m";
            existente.ActualizadoEn = DateTimeOffset.UtcNow;
            return true;
        }
        catch (RoiValidacionException)
        {
            logger.LogInformation(
                "La captura {Captura} de la misión {Mision} aún no tiene ROI; se omite el conteo.",
                foto.IdCaptura,
                mision.IdMision);
            return false;
        }
        catch (Exception exception)
        {
            logger.LogWarning(
                exception,
                "No se pudo contar la captura {Captura} de la misión {Mision}.",
                foto.IdCaptura,
                mision.IdMision);
            return false;
        }
    }

    private async Task ActualizarEstadoAsync(
        Mision mision,
        CancellationToken cancellationToken)
    {
        var capturas = await db.SectorCapturas
            .AsNoTracking()
            .Include(x => x.Roi)
            .Where(x => x.Activo)
            .ToListAsync(cancellationToken);
        var fotosPorCaptura = mision.Fotos
            .Select(x => x.IdCaptura)
            .ToHashSet();

        if (fotosPorCaptura.Count < capturas.Count)
        {
            mision.Estado = "INCOMPLETA";
            return;
        }

        var faltanRoi = capturas
            .Where(x => fotosPorCaptura.Contains(x.IdCaptura))
            .Any(x => !TieneRoi(x));
        mision.Estado = faltanRoi ? "PENDIENTE_ROI" : "COMPLETA";
    }

    private static bool TieneRoi(SectorCaptura captura)
    {
        if (captura.Roi is null ||
            string.IsNullOrWhiteSpace(captura.Roi.Poligonos))
        {
            return false;
        }

        try
        {
            var poligonos = JsonSerializer.Deserialize<List<List<PuntoRoiDto>>>(
                captura.Roi.Poligonos,
                JsonOptions);
            return poligonos is { Count: > 0 } &&
                   poligonos.All(poligono => poligono.Count >= 3);
        }
        catch (JsonException)
        {
            return false;
        }
    }

    public async Task<MisionDetalleDto> GuardarConteoAsync(
        long idMision,
        long idCaptura,
        GuardarConteoRequest request,
        long idUsuario,
        CancellationToken cancellationToken)
    {
        var mision = await db.Misiones
            .Include(x => x.Conteos)
            .FirstOrDefaultAsync(x => x.IdMision == idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");

        var captura = await db.SectorCapturas
            .FirstOrDefaultAsync(x => x.IdCaptura == idCaptura, cancellationToken)
            ?? throw new MisionValidacionException("La captura no existe.");

        if (request.Total < 0 ||
            request.ConContenedor < 0 ||
            request.SinContenedor < 0)
        {
            throw new MisionValidacionException("Los conteos no pueden ser negativos.");
        }

        var foto = await db.MisionFotos
            .AsNoTracking()
            .FirstOrDefaultAsync(
                x => x.IdMision == idMision && x.IdCaptura == idCaptura,
                cancellationToken);

        var conteo = mision.Conteos.FirstOrDefault(x => x.IdCaptura == idCaptura);
        if (conteo is null)
        {
            conteo = new ConteoCamion
            {
                IdMision = idMision,
                IdCaptura = idCaptura,
                IdMisionFoto = foto?.IdMisionFoto,
                CreadoEn = DateTimeOffset.UtcNow,
            };
            db.ConteosCamion.Add(conteo);
        }

        conteo.Total = request.Total;
        conteo.ConContenedor = request.ConContenedor;
        conteo.SinContenedor = request.SinContenedor;
        conteo.Automatico = false;
        conteo.Corregido = true;
        conteo.Confirmado = request.Confirmado;
        conteo.IdUsuario = idUsuario;
        conteo.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        return await ObtenerAsync(idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");
    }

    public async Task<MisionDetalleDto> GuardarDeteccionesAsync(
        long idMision,
        long idCaptura,
        GuardarDeteccionesRequest request,
        long idUsuario,
        CancellationToken cancellationToken)
    {
        var mision = await db.Misiones
            .Include(x => x.Conteos)
            .FirstOrDefaultAsync(x => x.IdMision == idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");

        var conteo = mision.Conteos.FirstOrDefault(x => x.IdCaptura == idCaptura)
            ?? throw new MisionValidacionException(
                "La captura no tiene un conteo para corregir.");

        var ancho = conteo.AnchoRoi ?? 0;
        var alto = conteo.AltoRoi ?? 0;
        if (ancho <= 0 || alto <= 0)
        {
            throw new MisionValidacionException(
                "El conteo no tiene dimensiones ROI para normalizar las cajas.");
        }

        var cajas = request.Cajas ?? [];
        if (cajas.Any(caja =>
                caja.X1 < 0 || caja.X1 > 1 ||
                caja.Y1 < 0 || caja.Y1 > 1 ||
                caja.X2 < 0 || caja.X2 > 1 ||
                caja.Y2 < 0 || caja.Y2 > 1 ||
                caja.X2 <= caja.X1 ||
                caja.Y2 <= caja.Y1))
        {
            throw new MisionValidacionException(
                "Las cajas corregidas no tienen coordenadas válidas.");
        }

        var detecciones = cajas
            .Select(caja => new DeteccionYoloDto(
                string.IsNullOrWhiteSpace(caja.Clase) ? "truck" : caja.Clase,
                caja.Confianza <= 0 ? 1 : caja.Confianza,
                caja.X1 * ancho,
                caja.Y1 * alto,
                caja.X2 * ancho,
                caja.Y2 * alto))
            .ToList();

        conteo.Total = detecciones.Count;
        conteo.ConContenedor = 0;
        conteo.SinContenedor = 0;
        conteo.Automatico = false;
        conteo.Corregido = true;
        conteo.Confirmado = true;
        conteo.Detecciones = JsonSerializer.Serialize(detecciones, JsonOptions);
        conteo.IdUsuario = idUsuario;
        conteo.ActualizadoEn = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        return await ObtenerAsync(idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");
    }

    public async Task<ComparacionMisionDto> CompararAsync(
        long idMision,
        string modo,
        long? idMisionBase,
        long? idFechaEspecial,
        CancellationToken cancellationToken)
    {
        var actual = await ObtenerAsync(idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión actual no existe.");

        MisionResumenDto? baseMision = null;
        var modoNormalizado = modo.Trim().ToLowerInvariant();
        var misiones = await ListarAsync(cancellationToken);
        var actualResumen = misiones.FirstOrDefault(x => x.IdMision == idMision);

        if ((modoNormalizado == "seleccionada" || modoNormalizado == "fecha" || modoNormalizado == "favorito" || modoNormalizado == "favorita") && idMisionBase.HasValue)
        {
            baseMision = misiones
                .FirstOrDefault(x => x.IdMision == idMisionBase.Value);
        }
        else if (modoNormalizado == "favorita" && idFechaEspecial.HasValue)
        {
            var fecha = await db.FechasEspeciales
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.IdFecha == idFechaEspecial.Value, cancellationToken)
                ?? throw new MisionValidacionException("La fecha especial no existe.");

            baseMision = misiones
                .Where(x =>
                    x.IdMision != idMision &&
                    DateOnly.FromDateTime(x.Fecha.LocalDateTime) >= fecha.Desde &&
                    DateOnly.FromDateTime(x.Fecha.LocalDateTime) <= fecha.Hasta)
                .OrderByDescending(x => x.Fecha)
                .FirstOrDefault();
        }
        else
        {
            // La misión anterior se determina por orden de carga, no por la fecha
            // de la foto. Así dos misiones con las mismas imágenes igualmente se
            // pueden comparar.
            baseMision = actualResumen is null
                ? null
                : misiones
                    .Where(x =>
                        x.IdMision != idMision &&
                        x.CreadoEn < actualResumen.CreadoEn)
                    .OrderByDescending(x => x.CreadoEn)
                    .ThenByDescending(x => x.IdMision)
                    .FirstOrDefault();

            baseMision ??= misiones
                .Where(x => x.IdMision != idMision && x.IdMision < idMision)
                .OrderByDescending(x => x.IdMision)
                .FirstOrDefault();
        }

        var baseDetalle = baseMision is null
            ? null
            : await ObtenerAsync(baseMision.IdMision, cancellationToken);

        var capturasActuales = actual.Capturas.ToDictionary(x => x.IdCaptura);
        var capturasBase = baseDetalle?.Capturas.ToDictionary(x => x.IdCaptura) ?? [];

        var comparaciones = actual.Capturas.Select(capturaActual =>
        {
            capturasBase.TryGetValue(capturaActual.IdCaptura, out var capturaBase);
            var actualConteo = capturaActual.Conteo;
            var baseConteo = capturaBase?.Conteo;
            int? diferencia = actualConteo is not null && baseConteo is not null
                ? actualConteo.Total - baseConteo.Total
                : null;
            int? diferenciaCon = actualConteo is not null && baseConteo is not null
                ? actualConteo.ConContenedor - baseConteo.ConContenedor
                : null;
            int? diferenciaSin = actualConteo is not null && baseConteo is not null
                ? actualConteo.SinContenedor - baseConteo.SinContenedor
                : null;

            var observacion = diferencia switch
            {
                null => "Sin conteo comparable en una de las misiones.",
                0 => "Sin variación de camiones.",
                > 0 => $"Aumentó {diferencia} camión(es).",
                < 0 => $"Disminuyó {Math.Abs(diferencia.Value)} camión(es).",
            };

            var cambios = actualConteo is not null && baseConteo is not null
                ? CompararCajas(baseConteo, actualConteo)
                : [];
            var nuevos = cambios.Count(c => c.Estado == "nuevo");
            var retirados = cambios.Count(c => c.Estado == "retirado");
            var movidos = cambios.Count(c => c.Estado == "movido");
            var permanecen = cambios.Count(c => c.Estado == "permanece");

            if (actualConteo is not null && baseConteo is not null)
            {
                observacion = nuevos == 0 && retirados == 0 && movidos == 0
                    ? "Sin cambios de posicion detectados entre las capturas."
                    : $"{nuevos} nuevo(s), {retirados} retirado(s), {movidos} movido(s).";
            }

            return new ComparacionCapturaDto(
                capturaActual.IdCaptura,
                capturaActual.SectorNombre,
                capturaActual.CapturaNombre,
                capturaActual.Orden,
                capturaActual.RoiUrl ?? capturaActual.PreviewUrl,
                capturaBase?.RoiUrl ?? capturaBase?.PreviewUrl,
                capturaActual.ImagenOriginalUrl ??
                capturaActual.ImagenUrl ?? capturaActual.PreviewUrl,
                capturaBase?.ImagenOriginalUrl ??
                capturaBase?.ImagenUrl ?? capturaBase?.PreviewUrl,
                capturaActual.FechaCaptura,
                capturaBase?.FechaCaptura,
                actualConteo,
                baseConteo,
                diferencia,
                diferenciaCon,
                diferenciaSin,
                cambios,
                nuevos,
                retirados,
                movidos,
                permanecen,
                observacion);
        }).ToList();

        var sectoresConCambio = comparaciones
            .Where(x => x.Diferencia is not null && x.Diferencia != 0)
            .Select(x => x.SectorNombre)
            .Distinct()
            .ToList();

        var resumen = baseMision is null
            ? "No hay una mision base disponible para comparar."
            : sectoresConCambio.Count == 0
                ? "No se detectaron variaciones de conteo entre las misiones comparadas."
                : $"Se detectaron variaciones en {sectoresConCambio.Count} sector(es): {string.Join(", ", sectoresConCambio)}.";

        return new ComparacionMisionDto(
            actual.IdMision,
            actual.Codigo,
            actual.Fecha,
            actual.FechaSubida,
            baseMision?.IdMision,
            baseMision?.Codigo,
            baseMision?.Fecha,
            baseMision?.FechaSubida,
            modoNormalizado,
            resumen,
            comparaciones);
    }

    public async Task<IReadOnlyList<FechaEspecialDto>> ListarFechasEspecialesAsync(
        CancellationToken cancellationToken)
    {
        return await db.FechasEspeciales
            .AsNoTracking()
            .OrderByDescending(x => x.Desde)
            .Select(x => new FechaEspecialDto(
                x.IdFecha,
                x.Nombre,
                x.Desde,
                x.Hasta,
                x.Color,
                x.Notas))
            .ToListAsync(cancellationToken);
    }

    public async Task<FechaEspecialDto> CrearFechaEspecialAsync(
        GuardarFechaEspecialRequest request,
        long idUsuario,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Nombre) || request.Hasta < request.Desde)
        {
            throw new MisionValidacionException("La fecha especial no es válida.");
        }

        var fecha = new FechaEspecial
        {
            Nombre = request.Nombre.Trim(),
            Desde = request.Desde,
            Hasta = request.Hasta,
            Color = string.IsNullOrWhiteSpace(request.Color) ? "#F59E0B" : request.Color,
            Notas = request.Notas.Trim(),
            IdUsuario = idUsuario,
            CreadoEn = DateTimeOffset.UtcNow,
        };
        db.FechasEspeciales.Add(fecha);
        await db.SaveChangesAsync(cancellationToken);
        return new FechaEspecialDto(
            fecha.IdFecha,
            fecha.Nombre,
            fecha.Desde,
            fecha.Hasta,
            fecha.Color,
            fecha.Notas);
    }

    public async Task<MisionResumenDto> CambiarFavoritaAsync(
        long idMision,
        bool favorita,
        CancellationToken cancellationToken)
    {
        var mision = await db.Misiones
            .Include(x => x.Fotos)
            .FirstOrDefaultAsync(x => x.IdMision == idMision, cancellationToken)
            ?? throw new MisionValidacionException("La misión no existe.");

        mision.Favorita = favorita;
        await db.SaveChangesAsync(cancellationToken);
        return MapResumen(mision);
    }

    public async Task EliminarFechaEspecialAsync(
        long idFecha,
        CancellationToken cancellationToken)
    {
        var fecha = await db.FechasEspeciales
            .FirstOrDefaultAsync(x => x.IdFecha == idFecha, cancellationToken)
            ?? throw new MisionValidacionException("La fecha no existe.");

        db.FechasEspeciales.Remove(fecha);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static List<CambioCamionDto> CompararCajas(
        ConteoCamionDto? baseConteo,
        ConteoCamionDto? actualConteo)
    {
        var cajasBase = LeerCajas(baseConteo);
        var cajasActuales = LeerCajas(actualConteo);
        var usadasBase = new bool[cajasBase.Count];
        var usadasActual = new bool[cajasActuales.Count];
        var cambios = new List<CambioCamionDto>();
        const double distanciaMaxima = 0.12;

        var candidatos = new List<(int Base, int Actual, double Distancia)>();
        for (var indiceBase = 0; indiceBase < cajasBase.Count; indiceBase++)
        {
            for (var indiceActual = 0; indiceActual < cajasActuales.Count; indiceActual++)
            {
                var cajaBase = cajasBase[indiceBase];
                var cajaActual = cajasActuales[indiceActual];
                if (!string.Equals(
                        cajaBase.Caja.Clase,
                        cajaActual.Caja.Clase,
                        StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var distancia = DistanciaCentros(cajaBase, cajaActual);
                if (distancia <= distanciaMaxima)
                {
                    candidatos.Add((indiceBase, indiceActual, distancia));
                }
            }
        }

        foreach (var candidato in candidatos.OrderBy(c => c.Distancia))
        {
            if (usadasBase[candidato.Base] || usadasActual[candidato.Actual])
            {
                continue;
            }

            usadasBase[candidato.Base] = true;
            usadasActual[candidato.Actual] = true;
            cambios.Add(new CambioCamionDto(
                candidato.Distancia <= 0.025 ? "permanece" : "movido",
                cajasBase[candidato.Base].Caja,
                cajasActuales[candidato.Actual].Caja,
                candidato.Distancia));
        }

        for (var indice = 0; indice < cajasBase.Count; indice++)
        {
            if (!usadasBase[indice])
            {
                cambios.Add(new CambioCamionDto(
                    "retirado",
                    cajasBase[indice].Caja,
                    null,
                    null));
            }
        }

        for (var indice = 0; indice < cajasActuales.Count; indice++)
        {
            if (!usadasActual[indice])
            {
                cambios.Add(new CambioCamionDto(
                    "nuevo",
                    null,
                    cajasActuales[indice].Caja,
                    null));
            }
        }

        return cambios;
    }

    private sealed record CajaNormalizada(CajaCamionDto Caja, double CentroX, double CentroY);

    private static List<CajaNormalizada> LeerCajas(ConteoCamionDto? conteo)
    {
        if (conteo is null ||
            string.IsNullOrWhiteSpace(conteo.Detecciones) ||
            !conteo.AnchoRoi.HasValue ||
            !conteo.AltoRoi.HasValue ||
            conteo.AnchoRoi.Value <= 0 ||
            conteo.AltoRoi.Value <= 0)
        {
            return [];
        }

        List<DeteccionYoloDto> detecciones;
        try
        {
            detecciones = JsonSerializer.Deserialize<List<DeteccionYoloDto>>(
                conteo.Detecciones,
                JsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }

        var ancho = conteo.AnchoRoi.Value;
        var alto = conteo.AltoRoi.Value;
        return detecciones
            .Where(d => string.Equals(d.Clase, "truck", StringComparison.OrdinalIgnoreCase))
            .Select(d => new CajaNormalizada(
                new CajaCamionDto(
                    d.Clase,
                    d.Confianza,
                    d.X1 / ancho,
                    d.Y1 / alto,
                    d.X2 / ancho,
                    d.Y2 / alto),
                (d.X1 + d.X2) / 2 / ancho,
                (d.Y1 + d.Y2) / 2 / alto))
            .ToList();
    }

    private static double DistanciaCentros(CajaNormalizada a, CajaNormalizada b) =>
        Math.Sqrt(
            Math.Pow(a.CentroX - b.CentroX, 2) +
            Math.Pow(a.CentroY - b.CentroY, 2));

    private static MisionResumenDto MapResumen(Mision mision) =>
        new(
            mision.IdMision,
            mision.Codigo,
            mision.Fecha,
            HoraChile(mision.CreadoEn),
            mision.Estado,
            mision.TotalFotos,
            mision.Fotos.Count,
            mision.Favorita,
            mision.CreadoEn);

    private static MisionCapturaDto MapCaptura(
        SectorCaptura captura,
        MisionFoto? foto,
        ConteoCamion? conteo) =>
        new(
            captura.IdCaptura,
            captura.IdSector,
            captura.Sector?.Nombre ?? string.Empty,
            captura.Nombre,
            captura.Orden,
            captura.Latitud,
            captura.Longitud,
            foto?.Latitud,
            foto?.Longitud,
            ConstruirUrl(foto?.RutaPreview ?? foto?.RutaOriginal),
            ConstruirUrl(foto?.RutaOriginal),
            ConstruirUrl(foto?.RutaPreview),
            ConstruirUrl(foto?.RutaRoi),
            foto?.AnchoPx,
            foto?.AltoPx,
            foto?.FechaCaptura,
            conteo is null
                ? null
                : new ConteoCamionDto(
                    conteo.IdConteo,
                    conteo.IdCaptura,
                    conteo.Total,
                    conteo.ConContenedor,
                    conteo.SinContenedor,
                    conteo.Automatico,
                    conteo.Confirmado,
                    conteo.Corregido,
                    conteo.AnchoRoi,
                    conteo.AltoRoi,
                    conteo.Modelo,
                    conteo.ActualizadoEn,
                    conteo.Detecciones));

    private string ObtenerRaizMedia()
    {
        var configurado = configuration["Storage:RootPath"] ?? "media";
        return Path.IsPathRooted(configurado)
            ? configurado
            : Path.Combine(environment.ContentRootPath, configurado);
    }

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";

    private static string LimpiarNombre(string nombre) =>
        Path.GetFileName(nombre).Trim();

    private static double DistanciaMetros(
        double lat1,
        double lon1,
        double lat2,
        double lon2)
    {
        const double radioTierra = 6371000;
        var dLat = (lat2 - lat1) * Math.PI / 180;
        var dLon = (lon2 - lon1) * Math.PI / 180;
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(lat1 * Math.PI / 180) *
                Math.Cos(lat2 * Math.PI / 180) *
                Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return radioTierra * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }
}

public sealed class MisionValidacionException(string message) : Exception(message);
