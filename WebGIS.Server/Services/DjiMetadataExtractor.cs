using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace WebGIS.Server.Services;

public sealed record DjiMetadata(
    string Json,
    double? Latitud,
    double? Longitud,
    double? AltitudAbsoluta,
    double? AltitudRelativa,
    double? GimbalYaw,
    double? GimbalPitch,
    double? GimbalRoll,
    double? VueloYaw,
    double? VueloPitch,
    double? VueloRoll,
    string? RtkEstado,
    double? RtkStdLat,
    double? RtkStdLon,
    double? RtkStdHgt,
    string? ModeloCamara,
    string? SerialCamara,
    string? SerialDron,
    DateTimeOffset? UtcExposicion,
    double? GsdCmPx,
    DateTimeOffset? FechaCaptura,
    bool EsImagenDron);

public static partial class DjiMetadataExtractor
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = false,
    };

    public static DjiMetadata Extraer(byte[] contenido, int? anchoPx)
    {
        // El XMP de DJI se encuentra en la cabecera del JPEG. Decodificar el
        // archivo completo como texto multiplica el uso de memoria sin aportar
        // información adicional para las imágenes de 5280 x 3956.
        const int maximoBytesMetadatos = 2 * 1024 * 1024;
        var longitud = Math.Min(contenido.Length, maximoBytesMetadatos);
        var texto = Encoding.UTF8.GetString(contenido.AsSpan(0, longitud));
        var atributos = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (Match match in AtributoRegex().Matches(texto))
        {
            var clave = $"{match.Groups["prefijo"].Value}:{match.Groups["nombre"].Value}";
            if (!atributos.ContainsKey(clave))
            {
                atributos[clave] = match.Groups["valor"].Value;
            }
        }

        var xmp = ExtraerPaqueteXmp(texto);
        var utcExposicion = ParseFecha(
            Buscar(atributos, "drone-dji", "UTCAtExposure"),
            asumirUtc: true);
        var fechaCreacion = ParseFecha(
            Buscar(atributos, "xmp", "CreateDate") ??
            Buscar(atributos, "photoshop", "DateCreated"),
            asumirUtc: false);
        var fechaCaptura = utcExposicion ?? fechaCreacion;

        var altitudRelativa = ParseNumero(
            Buscar(atributos, "drone-dji", "RelativeAltitude"));
        // CalibratedFocalLength viene en pixeles, no en milimetros.
        // La camara RGB del M3M tiene una focal nominal de 12.29 mm.
        const double focal = 12.29;
        var gsd = CalcularGsd(altitudRelativa, focal, anchoPx);

        var modelo = Buscar(atributos, "drone-dji", "DroneModel") ??
            Buscar(atributos, "tiff", "Model") ??
            Buscar(atributos, "exif", "Model");
        var fabricante = Buscar(atributos, "tiff", "Make") ??
            Buscar(atributos, "exif", "Make");

        var esImagenDron =
            atributos.Keys.Any(clave =>
                clave.StartsWith("drone-dji:", StringComparison.OrdinalIgnoreCase)) ||
            (modelo?.Contains("DJI", StringComparison.OrdinalIgnoreCase) ?? false) ||
            (fabricante?.Contains("DJI", StringComparison.OrdinalIgnoreCase) ?? false);

        if (!esImagenDron)
        {
            var sinMetadatos = JsonSerializer.Serialize(
                new Dictionary<string, object?>
                {
                    ["origen"] = "SIN-METADATOS-DRON",
                },
                JsonOptions);

            return new DjiMetadata(
                Json: sinMetadatos,
                Latitud: null,
                Longitud: null,
                AltitudAbsoluta: null,
                AltitudRelativa: null,
                GimbalYaw: null,
                GimbalPitch: null,
                GimbalRoll: null,
                VueloYaw: null,
                VueloPitch: null,
                VueloRoll: null,
                RtkEstado: null,
                RtkStdLat: null,
                RtkStdLon: null,
                RtkStdHgt: null,
                ModeloCamara: null,
                SerialCamara: null,
                SerialDron: null,
                UtcExposicion: null,
                GsdCmPx: null,
                FechaCaptura: null,
                EsImagenDron: false);
        }

        var salida = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase)
        {
            ["origen"] = "DJI-XMP",
            ["es_imagen_dron"] = true,
            ["xmp"] = xmp,
        };

        foreach (var (clave, valor) in atributos)
        {
            salida[clave] = valor;
        }

        if (gsd.HasValue)
        {
            salida["gsd_cm_px_estimado"] = Math.Round(gsd.Value, 4);
        }

        return new DjiMetadata(
            JsonSerializer.Serialize(salida, JsonOptions),
            ParseNumero(Buscar(atributos, "drone-dji", "GpsLatitude")),
            ParseNumero(Buscar(atributos, "drone-dji", "GpsLongitude")),
            ParseNumero(Buscar(atributos, "drone-dji", "AbsoluteAltitude")),
            altitudRelativa,
            ParseNumero(Buscar(atributos, "drone-dji", "GimbalYawDegree")),
            ParseNumero(Buscar(atributos, "drone-dji", "GimbalPitchDegree")),
            ParseNumero(Buscar(atributos, "drone-dji", "GimbalRollDegree")),
            ParseNumero(Buscar(atributos, "drone-dji", "FlightYawDegree")),
            ParseNumero(Buscar(atributos, "drone-dji", "FlightPitchDegree")),
            ParseNumero(Buscar(atributos, "drone-dji", "FlightRollDegree")),
            Buscar(atributos, "drone-dji", "GpsStatus"),
            ParseNumero(Buscar(atributos, "drone-dji", "RtkStdLat")),
            ParseNumero(Buscar(atributos, "drone-dji", "RtkStdLon")),
            ParseNumero(Buscar(atributos, "drone-dji", "RtkStdHgt")),
            modelo,
            Buscar(atributos, "drone-dji", "CameraSerialNumber"),
            Buscar(atributos, "drone-dji", "DroneSerialNumber"),
            utcExposicion,
            gsd,
            fechaCaptura,
            EsImagenDron: true);
    }

    private static string? Buscar(
        IReadOnlyDictionary<string, string> atributos,
        string prefijo,
        string nombre) =>
        atributos.TryGetValue($"{prefijo}:{nombre}", out var valor)
            ? valor
            : null;

    private static double? ParseNumero(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor)) return null;
        var limpio = valor.Trim().TrimStart('+');
        return double.TryParse(
            limpio,
            NumberStyles.Float,
            CultureInfo.InvariantCulture,
            out var numero)
            ? numero
            : null;
    }

    private static DateTimeOffset? ParseFecha(string? valor, bool asumirUtc)
    {
        if (string.IsNullOrWhiteSpace(valor)) return null;

        if (DateTimeOffset.TryParse(
                valor,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                out var fecha))
        {
            return fecha;
        }

        if (asumirUtc && DateTime.TryParse(
                valor,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                out var fechaSinZona))
        {
            return new DateTimeOffset(fechaSinZona, TimeSpan.Zero);
        }

        return null;
    }

    private static double? CalcularGsd(
        double? altitudRelativa,
        double focalMm,
        int? anchoPx)
    {
        if (!altitudRelativa.HasValue ||
            !anchoPx.HasValue ||
            anchoPx.Value <= 0 ||
            focalMm <= 0)
        {
            return null;
        }

        // Aproximacion para la camara RGB del M3M: sensor de 17,3 mm.
        const double anchoSensorMm = 17.3;
        return altitudRelativa.Value * anchoSensorMm /
               (focalMm * anchoPx.Value) * 100;
    }

    private static string ExtraerPaqueteXmp(string contenido)
    {
        var inicio = contenido.IndexOf("<x:xmpmeta", StringComparison.OrdinalIgnoreCase);
        if (inicio < 0) return string.Empty;

        var fin = contenido.IndexOf("</x:xmpmeta>", inicio, StringComparison.OrdinalIgnoreCase);
        if (fin < 0) return string.Empty;

        return contenido[inicio..(fin + "</x:xmpmeta>".Length)];
    }

    [GeneratedRegex(
        "(?<prefijo>drone-dji|xmp|tiff|exif|photoshop):(?<nombre>[A-Za-z0-9_]+)=\"(?<valor>[^\"]*)\"",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex AtributoRegex();
}
