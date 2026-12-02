using System.Buffers;
using System.Globalization;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using OpenCvSharp;
using WebGIS.Server.Data;
using WebGIS.Server.Dtos;
using WebGIS.Server.Models;

namespace WebGIS.Server.Services;

public sealed class IngestaService(
    WebGisDbContext db,
    IWebHostEnvironment environment,
    IConfiguration configuration,
    ILogger<IngestaService> logger)
{
    private static readonly HashSet<string> AllowedExtensions =
        new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".webp" };

    private const int MaxArchivosPorLote = 50;

    public async Task<IReadOnlyList<SectorDto>> ListarSectoresAsync(
        CancellationToken cancellationToken)
    {
        return await db.Sectores
            .AsNoTracking()
            .OrderBy(x => x.Codigo)
            .Select(x => new SectorDto(x.IdSector, x.Codigo))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<VueloResumenDto>> ListarVuelosAsync(
        CancellationToken cancellationToken)
    {
        return await db.Vuelos
            .AsNoTracking()
            .Include(x => x.Sector)
            .Where(x => x.Fotografias.Any(f => f.RutaRelativa != null))
            .OrderByDescending(x => x.FechaInicio)
            .Select(x => new VueloResumenDto(
                x.IdVuelo,
                x.CodigoVuelo,
                x.FechaInicio,
                x.EstadoCarga,
                x.TotalArchivos,
                x.IdSector,
                x.Sector != null ? x.Sector.Codigo : string.Empty))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<FotografiaGaleriaDto>> ListarFotografiasAsync(
        long? idVuelo,
        CancellationToken cancellationToken)
    {
        var query = db.Fotografias
            .AsNoTracking()
            .Include(x => x.Vuelo)
            .ThenInclude(x => x!.Sector)
            .Where(x => x.RutaRelativa != null);

        if (idVuelo.HasValue)
        {
            query = query.Where(x => x.IdVuelo == idVuelo.Value);
        }

        var fotos = await query
            .OrderByDescending(x => x.FechaCarga)
            .ThenBy(x => x.IdFoto)
            .ToListAsync(cancellationToken);

        return fotos
            .Select(x => new FotografiaGaleriaDto(
                x.IdFoto,
                x.NombreArchivo,
                ConstruirUrl(x.RutaRelativa)!,
                ConstruirUrl(x.RutaPreview),
                ConstruirUrl(x.RutaMiniatura),
                x.MimeType,
                x.TamanoBytes,
                x.AnchoPx,
                x.AltoPx,
                x.FechaCaptura,
                x.IdVuelo,
                x.Vuelo?.CodigoVuelo ?? string.Empty,
                x.Vuelo?.Sector?.Codigo ?? string.Empty,
                x.Metadatos,
                x.Latitud,
                x.Longitud,
                x.AltitudAbsoluta,
                x.AltitudRelativa,
                x.GimbalYaw,
                x.GimbalPitch,
                x.GimbalRoll,
                x.RtkEstado,
                x.RtkStdLat,
                x.RtkStdLon,
                x.RtkStdHgt,
                x.ModeloCamara,
                x.UtcExposicion,
                x.GsdCmPx,
                x.EsImagenDron))
            .ToList();
    }

    public async Task<VueloDetalleDto?> ObtenerVueloAsync(
        long idVuelo,
        CancellationToken cancellationToken)
    {
        var vuelo = await db.Vuelos
            .AsNoTracking()
            .Include(x => x.Sector)
            .Include(x => x.Fotografias)
            .Include(x => x.ArchivosRechazados)
            .FirstOrDefaultAsync(x => x.IdVuelo == idVuelo, cancellationToken);

        return vuelo is null ? null : MapVuelo(vuelo);
    }

    public async Task<VueloDetalleDto> CrearVueloAsync(
        long idUsuario,
        long idSector,
        IReadOnlyList<IFormFile> archivos,
        CancellationToken cancellationToken)
    {
        if (archivos.Count == 0)
        {
            throw new IngestaValidacionException(
                "Debes adjuntar al menos una imagen para crear el lote.");
        }

        if (archivos.Count > MaxArchivosPorLote)
        {
            throw new IngestaValidacionException(
                $"El lote no puede superar los {MaxArchivosPorLote} archivos.");
        }

        var sector = await db.Sectores
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.IdSector == idSector, cancellationToken);

        if (sector is null)
        {
            throw new IngestaValidacionException("El sector seleccionado no existe.");
        }

        var maxBytes = Math.Max(
            1,
            configuration.GetValue<long?>("Storage:MaxFileSizeMb") ?? 25) *
            1024L * 1024L;

        var ahora = DateTimeOffset.UtcNow;
        var vuelo = new Vuelo
        {
            CodigoVuelo = CrearCodigoVuelo(sector.Codigo, ahora),
            FechaInicio = ahora,
            EstadoCarga = "RECIBIDO",
            TotalArchivos = archivos.Count,
            IdSector = idSector,
            IdUsuario = idUsuario,
        };

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        string? carpetaVuelo = null;

        try
        {
            db.Vuelos.Add(vuelo);
            await db.SaveChangesAsync(cancellationToken);

            carpetaVuelo = Path.Combine(
                ObtenerRaizMedia(),
                "vuelos",
                vuelo.IdVuelo.ToString(CultureInfo.InvariantCulture));

            Directory.CreateDirectory(carpetaVuelo);

            DateTimeOffset? primeraFechaCaptura = null;
            var rechazados = new List<ArchivoRechazado>();
            var hashesAceptados = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var aceptados = 0;

            void Rechazar(string nombre, string motivo, string detalle)
            {
                rechazados.Add(new ArchivoRechazado
                {
                    IdVuelo = vuelo.IdVuelo,
                    NombreArchivo = LimpiarNombre(nombre),
                    Motivo = motivo,
                    Detalle = detalle,
                    FechaDeteccion = DateTimeOffset.UtcNow,
                });
            }

            void EliminarArchivo(string ruta)
            {
                try
                {
                    if (File.Exists(ruta)) File.Delete(ruta);
                }
                catch (Exception exception)
                {
                    logger.LogWarning(exception, "No fue posible eliminar {Ruta}", ruta);
                }
            }

            foreach (var archivo in archivos)
            {
                cancellationToken.ThrowIfCancellationRequested();

                if (archivo.Length == 0)
                {
                    Rechazar(archivo.FileName, "VACIO", "El archivo no contiene datos.");
                    continue;
                }

                if (archivo.Length > maxBytes)
                {
                    Rechazar(
                        archivo.FileName,
                        "TAMANO_EXCESIVO",
                        "El archivo supera el tamaño máximo permitido.");
                    continue;
                }

                var extension = Path.GetExtension(archivo.FileName);
                if (!AllowedExtensions.Contains(extension))
                {
                    Rechazar(
                        archivo.FileName,
                        "FORMATO_INVALIDO",
                        "Solo se permiten imágenes JPG, PNG o WEBP.");
                    continue;
                }

                var nombreGuardado = $"{Guid.NewGuid():N}{extension.ToLowerInvariant()}";
                var rutaRelativa = $"vuelos/{vuelo.IdVuelo}/{nombreGuardado}";
                var rutaAbsoluta = Path.Combine(carpetaVuelo, nombreGuardado);
                string hashSha256;

                try
                {
                    hashSha256 = await GuardarArchivoConHashAsync(
                        archivo,
                        rutaAbsoluta,
                        cancellationToken);
                }
                catch (Exception exception)
                {
                    EliminarArchivo(rutaAbsoluta);
                    logger.LogWarning(
                        exception,
                        "No fue posible guardar {Archivo}.",
                        archivo.FileName);
                    Rechazar(
                        archivo.FileName,
                        "ERROR_ESCRITURA",
                        "No fue posible guardar el archivo.");
                    continue;
                }

                var cabecera = await LeerPrefijoAsync(
                    rutaAbsoluta,
                    2 * 1024 * 1024,
                    cancellationToken);

                var anchoPx = 0;
                var altoPx = 0;

                if (!ImageHeaderReader.TryLeerDimensiones(
                        cabecera,
                        out anchoPx,
                        out altoPx))
                {
                    using var imagen = Cv2.ImDecode(
                        await File.ReadAllBytesAsync(rutaAbsoluta, cancellationToken),
                        ImreadModes.Color);

                    if (imagen.Empty())
                    {
                        EliminarArchivo(rutaAbsoluta);
                        Rechazar(
                            archivo.FileName,
                            "IMAGEN_INVALIDA",
                            "El archivo no contiene una imagen válida.");
                        continue;
                    }

                    anchoPx = imagen.Width;
                    altoPx = imagen.Height;
                }

                if (anchoPx > 12000 ||
                    altoPx > 12000 ||
                    (long)anchoPx * altoPx > 100_000_000)
                {
                    EliminarArchivo(rutaAbsoluta);
                    Rechazar(
                        archivo.FileName,
                        "DIMENSION_EXCESIVA",
                        $"La imagen tiene dimensiones no permitidas ({anchoPx} x {altoPx}).");
                    continue;
                }

                var duplicado = hashesAceptados.Contains(hashSha256) ||
                    await db.Fotografias.AnyAsync(
                        x => x.HashSha256 == hashSha256,
                        cancellationToken);

                if (duplicado)
                {
                    EliminarArchivo(rutaAbsoluta);
                    Rechazar(
                        archivo.FileName,
                        "DUPLICADO",
                        "La imagen ya existe en el sistema.");
                    continue;
                }

                var metadatos = DjiMetadataExtractor.Extraer(cabecera, anchoPx);
                var fechaCaptura = metadatos.FechaCaptura ?? ahora;
                if (metadatos.EsImagenDron &&
                    metadatos.FechaCaptura.HasValue &&
                    (!primeraFechaCaptura.HasValue ||
                     metadatos.FechaCaptura.Value < primeraFechaCaptura.Value))
                {
                    primeraFechaCaptura = metadatos.FechaCaptura.Value;
                }

                DerivadosImagen derivados;
                try
                {
                    derivados = await ImageDerivativeService.GenerarAsync(
                        rutaAbsoluta,
                        rutaRelativa,
                        Path.GetFileNameWithoutExtension(nombreGuardado),
                        anchoPx,
                        altoPx,
                        cancellationToken);
                }
                catch (Exception exception)
                {
                    logger.LogWarning(
                        exception,
                        "No fue posible generar derivados para {Archivo}.",
                        archivo.FileName);
                    derivados = new DerivadosImagen(null, null);
                }

                db.Fotografias.Add(new Fotografia
                {
                    NombreArchivo = LimpiarNombre(archivo.FileName),
                    FechaCaptura = fechaCaptura,
                    IdVuelo = vuelo.IdVuelo,
                    RutaRelativa = rutaRelativa,
                    RutaPreview = derivados.RutaPreview,
                    RutaMiniatura = derivados.RutaMiniatura,
                    MimeType = ObtenerMime(extension, archivo.ContentType),
                    TamanoBytes = archivo.Length,
                    AnchoPx = anchoPx,
                    AltoPx = altoPx,
                    HashSha256 = hashSha256,
                    FechaCarga = ahora,
                    Metadatos = metadatos.Json,
                    Latitud = metadatos.Latitud,
                    Longitud = metadatos.Longitud,
                    AltitudAbsoluta = metadatos.AltitudAbsoluta,
                    AltitudRelativa = metadatos.AltitudRelativa,
                    GimbalYaw = metadatos.GimbalYaw,
                    GimbalPitch = metadatos.GimbalPitch,
                    GimbalRoll = metadatos.GimbalRoll,
                    VueloYaw = metadatos.VueloYaw,
                    VueloPitch = metadatos.VueloPitch,
                    VueloRoll = metadatos.VueloRoll,
                    RtkEstado = metadatos.RtkEstado,
                    RtkStdLat = metadatos.RtkStdLat,
                    RtkStdLon = metadatos.RtkStdLon,
                    RtkStdHgt = metadatos.RtkStdHgt,
                    ModeloCamara = metadatos.ModeloCamara,
                    SerialCamara = metadatos.SerialCamara,
                    SerialDron = metadatos.SerialDron,
                    UtcExposicion = metadatos.UtcExposicion,
                    GsdCmPx = metadatos.GsdCmPx,
                    EsImagenDron = metadatos.EsImagenDron,
                });

                hashesAceptados.Add(hashSha256);
                aceptados++;
            }

            if (rechazados.Count > 0)
            {
                db.ArchivosRechazados.AddRange(rechazados);
            }

            if (primeraFechaCaptura.HasValue)
            {
                vuelo.FechaInicio = primeraFechaCaptura.Value;
                vuelo.CodigoVuelo = CrearCodigoVuelo(sector.Codigo, vuelo.FechaInicio);
            }

            vuelo.EstadoCarga = aceptados == 0
                ? "ERROR"
                : rechazados.Count == 0
                    ? "COMPLETADO"
                    : "COMPLETADO_CON_ERRORES";
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            logger.LogInformation(
                "Lote {CodigoVuelo} creado con {TotalArchivos} imágenes.",
                vuelo.CodigoVuelo,
                archivos.Count);

            var creado = await db.Vuelos
                .AsNoTracking()
                .Include(x => x.Sector)
                .Include(x => x.Fotografias)
                .Include(x => x.ArchivosRechazados)
                .FirstAsync(x => x.IdVuelo == vuelo.IdVuelo, cancellationToken);

            return MapVuelo(creado);
        }
        catch
        {
            await transaction.RollbackAsync(CancellationToken.None);

            if (carpetaVuelo is not null && Directory.Exists(carpetaVuelo))
            {
                try
                {
                    Directory.Delete(carpetaVuelo, recursive: true);
                }
                catch (Exception exception)
                {
                    logger.LogWarning(
                        exception,
                        "No fue posible limpiar la carpeta del lote {Carpeta}.",
                        carpetaVuelo);
                }
            }

            throw;
        }
    }


    private static async Task<string> GuardarArchivoConHashAsync(
        IFormFile archivo,
        string rutaDestino,
        CancellationToken cancellationToken)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buffer = ArrayPool<byte>.Shared.Rent(128 * 1024);

        try
        {
            await using var origen = archivo.OpenReadStream();
            await using var destino = new FileStream(
                rutaDestino,
                FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None,
                128 * 1024,
                FileOptions.Asynchronous | FileOptions.SequentialScan);

            int leidos;
            while ((leidos = await origen.ReadAsync(
                       buffer.AsMemory(0, buffer.Length),
                       cancellationToken)) > 0)
            {
                await destino.WriteAsync(
                    buffer.AsMemory(0, leidos),
                    cancellationToken);
                hash.AppendData(buffer, 0, leidos);
            }
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer);
        }

        return Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
    }

    private static async Task<byte[]> LeerPrefijoAsync(
        string rutaArchivo,
        int maximoBytes,
        CancellationToken cancellationToken)
    {
        var longitud = (int)Math.Min(
            new FileInfo(rutaArchivo).Length,
            maximoBytes);
        var resultado = new byte[longitud];
        var offset = 0;

        await using var stream = new FileStream(
            rutaArchivo,
            FileMode.Open,
            FileAccess.Read,
            FileShare.Read,
            64 * 1024,
            FileOptions.Asynchronous | FileOptions.SequentialScan);

        while (offset < longitud)
        {
            var leidos = await stream.ReadAsync(
                resultado.AsMemory(offset, longitud - offset),
                cancellationToken);

            if (leidos == 0)
            {
                break;
            }

            offset += leidos;
        }

        return offset == longitud ? resultado : resultado[..offset];
    }

    private static VueloDetalleDto MapVuelo(Vuelo vuelo)
    {
        var fotos = vuelo.Fotografias
            .OrderBy(x => x.IdFoto)
            .Select(x => new FotografiaDto(
                x.IdFoto,
                x.NombreArchivo,
                ConstruirUrl(x.RutaRelativa),
                ConstruirUrl(x.RutaPreview),
                ConstruirUrl(x.RutaMiniatura),
                x.MimeType,
                x.TamanoBytes,
                x.AnchoPx,
                x.AltoPx,
                x.FechaCaptura,
                x.Metadatos,
                x.Latitud,
                x.Longitud,
                x.AltitudAbsoluta,
                x.AltitudRelativa,
                x.GimbalYaw,
                x.GimbalPitch,
                x.GimbalRoll,
                x.RtkEstado,
                x.RtkStdLat,
                x.RtkStdLon,
                x.RtkStdHgt,
                x.ModeloCamara,
                x.UtcExposicion,
                x.GsdCmPx,
                x.EsImagenDron))
            .ToList();

        return new VueloDetalleDto(
            vuelo.IdVuelo,
            vuelo.CodigoVuelo,
            vuelo.FechaInicio,
            vuelo.EstadoCarga,
            vuelo.TotalArchivos,
            vuelo.IdSector,
            vuelo.Sector?.Codigo ?? string.Empty,
            fotos,
            vuelo.ArchivosRechazados
                .OrderBy(x => x.IdRechazo)
                .Select(x => new ArchivoRechazadoDto(
                    x.IdRechazo,
                    x.NombreArchivo,
                    x.Motivo,
                    x.Detalle,
                    x.FechaDeteccion))
                .ToList());
    }

    private static string? ConstruirUrl(string? rutaRelativa) =>
        string.IsNullOrWhiteSpace(rutaRelativa)
            ? null
            : $"/media/{rutaRelativa.Replace('\\', '/').TrimStart('/')}";

    public string ObtenerRutaAbsolutaMedia(string rutaRelativa)
    {
        var root = Path.GetFullPath(ObtenerRaizMedia());
        var fullPath = Path.GetFullPath(Path.Combine(root, rutaRelativa));
        var rootWithSeparator = root.EndsWith(Path.DirectorySeparatorChar)
            ? root
            : $"{root}{Path.DirectorySeparatorChar}";

        if (!fullPath.StartsWith(rootWithSeparator, StringComparison.OrdinalIgnoreCase))
        {
            throw new IngestaValidacionException("La ruta del archivo no es válida.");
        }

        return fullPath;
    }

    private string ObtenerRaizMedia()
    {
        var configured = configuration["Storage:RootPath"] ?? "media";
        return Path.IsPathRooted(configured)
            ? configured
            : Path.Combine(environment.ContentRootPath, configured);
    }

    private static string CrearCodigoVuelo(string sectorCodigo, DateTimeOffset fecha)
    {
        var sufijo = Guid.NewGuid().ToString("N")[..4].ToUpperInvariant();
        var sector = string.Join(
            "-",
            sectorCodigo
                .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(part => part.ToUpperInvariant()));
        if (string.IsNullOrWhiteSpace(sector))
        {
            sector = "SIN-SECTOR";
        }

        return $"VUELO {fecha.ToString("dd/MM/yy", CultureInfo.InvariantCulture)} · {sector} · {sufijo}";
    }

    private static string LimpiarNombre(string fileName)
    {
        var name = Path.GetFileName(fileName);
        if (string.IsNullOrWhiteSpace(name))
        {
            return "imagen";
        }

        if (name.Length <= 255)
        {
            return name;
        }

        var extension = Path.GetExtension(name);
        var baseName = Path.GetFileNameWithoutExtension(name);
        var maxBaseLength = Math.Max(1, 255 - extension.Length);
        return $"{baseName[..Math.Min(baseName.Length, maxBaseLength)]}{extension}";
    }

    private static string ObtenerMime(string extension, string? contentType)
    {
        if (!string.IsNullOrWhiteSpace(contentType) &&
            contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
        {
            return contentType;
        }

        return extension.ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "application/octet-stream",
        };
    }
}

public sealed class IngestaValidacionException(string message) : Exception(message);
