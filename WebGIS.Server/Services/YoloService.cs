using System.Net.Http.Headers;
using System.Net.Http.Json;
using OpenCvSharp;
using WebGIS.Server.Dtos;

namespace WebGIS.Server.Services;

public sealed class YoloService(IHttpClientFactory httpClientFactory)
{
    public async Task<ComparacionYoloDto> CompararAsync(
        string prompt,
        IFormFile imagenA,
        IFormFile imagenB,
        CancellationToken cancellationToken)
    {
        var contenidoA = await LeerArchivoAsync(imagenA, cancellationToken);
        var contenidoB = await LeerArchivoAsync(imagenB, cancellationToken);
        var deteccionesA = await DetectarAsync(
            prompt,
            contenidoA,
            imagenA.FileName,
            imagenA.ContentType,
            cancellationToken);
        var deteccionesB = await DetectarAsync(
            prompt,
            contenidoB,
            imagenB.FileName,
            imagenB.ContentType,
            cancellationToken);

        var usadosB = new HashSet<int>();
        var estadosA = new List<string>();
        var estadosB = new string?[deteccionesB.Detecciones.Count];
        var umbral = Math.Max(18, Math.Min(deteccionesA.Ancho, deteccionesA.Alto) * 0.06);

        for (var indiceA = 0; indiceA < deteccionesA.Detecciones.Count; indiceA++)
        {
            var deteccionA = deteccionesA.Detecciones[indiceA];
            var mejorIndice = -1;
            var mejorDistancia = double.MaxValue;

            for (var indiceB = 0; indiceB < deteccionesB.Detecciones.Count; indiceB++)
            {
                if (usadosB.Contains(indiceB)) continue;

                var deteccionB = deteccionesB.Detecciones[indiceB];
                if (!string.Equals(deteccionA.Clase, deteccionB.Clase, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var distancia = Distancia(
                    deteccionA.X1,
                    deteccionA.Y1,
                    deteccionA.X2,
                    deteccionA.Y2,
                    deteccionB.X1,
                    deteccionB.Y1,
                    deteccionB.X2,
                    deteccionB.Y2);

                if (distancia < mejorDistancia)
                {
                    mejorDistancia = distancia;
                    mejorIndice = indiceB;
                }
            }

            if (mejorIndice < 0)
            {
                estadosA.Add("eliminado");
                continue;
            }

            usadosB.Add(mejorIndice);
            var estado = mejorDistancia <= umbral ? "sin cambios" : "posible movimiento";
            estadosA.Add(estado);
            estadosB[mejorIndice] = estado;
        }

        var listaA = deteccionesA.Detecciones
            .Select((deteccion, indice) => deteccion with { Estado = estadosA[indice] })
            .ToList();

        var listaB = deteccionesB.Detecciones
            .Select((deteccion, indice) => deteccion with { Estado = estadosB[indice] ?? "agregado" })
            .ToList();

        var resumen = new ResumenYoloDto(
            listaB.Count(deteccion => deteccion.Estado == "agregado"),
            listaA.Count(deteccion => deteccion.Estado == "eliminado"),
            listaA.Count(deteccion => deteccion.Estado == "posible movimiento"),
            listaA.Count(deteccion => deteccion.Estado == "sin cambios"));

        var (circulos, resumenCambios) = CalcularCirculos(
            contenidoA,
            contenidoB,
            deteccionesA,
            deteccionesB);

        return new ComparacionYoloDto(
            prompt,
            new DeteccionImagenYoloDto(deteccionesA.Ancho, deteccionesA.Alto, listaA),
            new DeteccionImagenYoloDto(deteccionesB.Ancho, deteccionesB.Alto, listaB),
            resumen,
            circulos,
            resumenCambios);
    }

    private static (IReadOnlyList<CirculoCambioDto> Circulos, string Resumen) CalcularCirculos(
        byte[] contenidoA,
        byte[] contenidoB,
        DeteccionImagenYoloDto deteccionesA,
        DeteccionImagenYoloDto deteccionesB)
    {
        using var imagenA = Cv2.ImDecode(contenidoA, ImreadModes.Color);
        using var imagenB = Cv2.ImDecode(contenidoB, ImreadModes.Color);

        if (imagenA.Empty() || imagenB.Empty())
        {
            return ([], "No fue posible analizar los cambios.");
        }

        var ancho = imagenB.Width;
        var alto = imagenB.Height;

        if (imagenA.Width != imagenB.Width || imagenA.Height != imagenB.Height)
        {
            Cv2.Resize(imagenB, imagenB, imagenA.Size());
        }

        using var grisA = new Mat();
        using var grisB = new Mat();
        using var difusoA = new Mat();
        using var difusoB = new Mat();
        using var diferencia = new Mat();
        using var mascara = new Mat();
        using var cerrada = new Mat();
        using var limpia = new Mat();
        using var nucleoCierre = Cv2.GetStructuringElement(MorphShapes.Rect, new Size(9, 9));
        using var nucleoApertura = Cv2.GetStructuringElement(MorphShapes.Rect, new Size(5, 5));

        Cv2.CvtColor(imagenA, grisA, ColorConversionCodes.BGR2GRAY);
        Cv2.CvtColor(imagenB, grisB, ColorConversionCodes.BGR2GRAY);
        Cv2.GaussianBlur(grisA, difusoA, new Size(9, 9), 0);
        Cv2.GaussianBlur(grisB, difusoB, new Size(9, 9), 0);
        Cv2.Absdiff(difusoA, difusoB, diferencia);
        Cv2.Threshold(diferencia, mascara, 80, 255, ThresholdTypes.Binary);
        Cv2.MorphologyEx(mascara, cerrada, MorphTypes.Close, nucleoCierre, iterations: 2);
        Cv2.MorphologyEx(cerrada, limpia, MorphTypes.Open, nucleoApertura, iterations: 1);

        Cv2.FindContours(
            limpia,
            out Point[][] contornos,
            out _,
            RetrievalModes.External,
            ContourApproximationModes.ApproxSimple);

        var cajas = deteccionesA.Detecciones
            .Concat(deteccionesB.Detecciones)
            .Select(deteccion => (
                X1: deteccion.X1,
                Y1: deteccion.Y1,
                X2: deteccion.X2,
                Y2: deteccion.Y2))
            .ToList();

        var areaImagen = ancho * alto;
        var candidatos = new List<(double X, double Y, double Radio, double Area)>();

        foreach (var contorno in contornos)
        {
            var area = Cv2.ContourArea(contorno);
            if (area < areaImagen * 0.0002 || area > areaImagen * 0.08)
            {
                continue;
            }

            Cv2.MinEnclosingCircle(contorno, out Point2f centro, out float radio);
            var radioFinal = Math.Max(18, radio + 8);
            var radioMaximo = Math.Min(ancho, alto) * 0.20;

            if (centro.X < ancho * 0.03 ||
                centro.X > ancho * 0.90 ||
                centro.Y > alto * 0.75 ||
                radioFinal > radioMaximo)
            {
                continue;
            }

            candidatos.Add((centro.X, centro.Y, radioFinal, area));
        }

        var seleccionados = new List<CirculoCambioDto>();

        foreach (var candidato in candidatos.OrderByDescending(item => item.Area))
        {
            var duplicado = seleccionados.Any(circulo =>
                Math.Sqrt(
                    Math.Pow(circulo.X - candidato.X, 2) +
                    Math.Pow(circulo.Y - candidato.Y, 2)) <
                Math.Max(circulo.Radio, candidato.Radio) * 0.65);

            if (duplicado) continue;

            seleccionados.Add(new CirculoCambioDto(
                candidato.X,
                candidato.Y,
                candidato.Radio,
                Math.Min(1, candidato.Area / (areaImagen * 0.02))));

            if (seleccionados.Count >= 12) break;
        }

        var resumen = seleccionados.Count switch
        {
            0 => "No se detectaron cambios relevantes en el area analizada.",
            1 => "Cambio detectado en un sector del patio. Marcado con un rectángulo punteado sobre la imagen B.",
            _ => "Cambios detectados en varios sectores del patio. Marcados con rectángulos punteados sobre la imagen B.",
        };

        return (seleccionados, resumen);
    }

    private static bool CercaDeDeteccion(
        double x,
        double y,
        double radio,
        IReadOnlyList<(double X1, double Y1, double X2, double Y2)> cajas)
    {
        foreach (var caja in cajas)
        {
            var margen = Math.Max(12, Math.Min(radio * 0.25, 24));
            if (x >= caja.X1 - margen &&
                x <= caja.X2 + margen &&
                y >= caja.Y1 - margen &&
                y <= caja.Y2 + margen)
            {
                return true;
            }
        }

        return false;
    }

    private static (IReadOnlyList<ZonaMacroDto> Zonas, string Resumen) CalcularZonas(
        byte[] contenidoA,
        byte[] contenidoB,
        DeteccionImagenYoloDto imagenA,
        DeteccionImagenYoloDto imagenB)
    {
        try
        {
            return CalcularZonasVisuales(contenidoA, contenidoB, imagenB.Ancho, imagenB.Alto);
        }
        catch
        {
            return CalcularZonasDetecciones(imagenA, imagenB);
        }
    }

    private static (IReadOnlyList<ZonaMacroDto> Zonas, string Resumen) CalcularZonasVisuales(
        byte[] contenidoA,
        byte[] contenidoB,
        int ancho,
        int alto)
    {
        using var imagenA = Cv2.ImDecode(contenidoA, ImreadModes.Color);
        using var imagenB = Cv2.ImDecode(contenidoB, ImreadModes.Color);

        if (imagenA.Empty() || imagenB.Empty())
        {
            throw new InvalidOperationException("No fue posible leer las imagenes.");
        }

        if (imagenA.Width != imagenB.Width || imagenA.Height != imagenB.Height)
        {
            Cv2.Resize(imagenB, imagenB, imagenA.Size());
        }

        using var grisA = new Mat();
        using var grisB = new Mat();
        using var bordeA = new Mat();
        using var bordeB = new Mat();
        using var hsvA = new Mat();
        using var hsvB = new Mat();

        Cv2.CvtColor(imagenA, grisA, ColorConversionCodes.BGR2GRAY);
        Cv2.CvtColor(imagenB, grisB, ColorConversionCodes.BGR2GRAY);
        Cv2.Canny(grisA, bordeA, 60, 160);
        Cv2.Canny(grisB, bordeB, 60, 160);
        Cv2.CvtColor(imagenA, hsvA, ColorConversionCodes.BGR2HSV);
        Cv2.CvtColor(imagenB, hsvB, ColorConversionCodes.BGR2HSV);

        var puntajesA = new double[9];
        var puntajesB = new double[9];

        for (var indice = 0; indice < 9; indice++)
        {
            var fila = indice / 3;
            var columna = indice % 3;
            var rectangulo = new Rect(
                columna * imagenA.Width / 3,
                fila * imagenA.Height / 3,
                imagenA.Width / 3,
                imagenA.Height / 3);

            puntajesA[indice] = PuntajeZona(bordeA, hsvA, rectangulo);
            puntajesB[indice] = PuntajeZona(bordeB, hsvB, rectangulo);
        }

        return ConstruirZonas(puntajesA, puntajesB, ancho, alto);
    }

    private static double PuntajeZona(Mat bordes, Mat hsv, Rect rectangulo)
    {
        using var bordeZona = new Mat(bordes, rectangulo);
        using var hsvZona = new Mat(hsv, rectangulo);
        var borde = Cv2.Mean(bordeZona)[0] / 255.0;
        var saturacion = Cv2.Mean(hsvZona)[1] / 255.0;
        return borde * 0.75 + saturacion * 0.25;
    }

    private static (IReadOnlyList<ZonaMacroDto> Zonas, string Resumen) CalcularZonasDetecciones(
        DeteccionImagenYoloDto imagenA,
        DeteccionImagenYoloDto imagenB)
    {
        var actividadA = new double[9];
        var actividadB = new double[9];

        Acumular(imagenA, actividadA);
        Acumular(imagenB, actividadB);

        return ConstruirZonas(actividadA, actividadB, imagenB.Ancho, imagenB.Alto);
    }

    private static (IReadOnlyList<ZonaMacroDto> Zonas, string Resumen) ConstruirZonas(
        double[] actividadA,
        double[] actividadB,
        int ancho,
        int alto)
    {
        var nombres = new[]
        {
            "Noroeste", "Norte", "Noreste",
            "Oeste", "Centro", "Este",
            "Suroeste", "Sur", "Sureste",
        };
        var zonas = new List<ZonaMacroDto>(9);
        var aumentos = new List<string>();
        var disminuciones = new List<string>();

        for (var indice = 0; indice < 9; indice++)
        {
            var fila = indice / 3;
            var columna = indice % 3;
            var mayor = Math.Max(actividadA[indice], actividadB[indice]);
            var diferencia = actividadB[indice] - actividadA[indice];
            var relativa = mayor > 0.0001 ? diferencia / mayor : 0;
            var estado = relativa >= 0.12
                ? "mayor actividad"
                : relativa <= -0.12
                    ? "menor actividad"
                    : "sin cambio";
            var intensidad = Math.Min(1, Math.Abs(relativa));

            if (estado == "mayor actividad")
            {
                aumentos.Add(nombres[indice]);
            }
            else if (estado == "menor actividad")
            {
                disminuciones.Add(nombres[indice]);
            }

            zonas.Add(new ZonaMacroDto(
                $"zona-{indice + 1}",
                nombres[indice],
                estado,
                intensidad,
                columna * ancho / 3.0,
                fila * alto / 3.0,
                (columna + 1) * ancho / 3.0,
                (fila + 1) * alto / 3.0));
        }

        var aumentosZonas = zonas
            .Where(zona => zona.Estado == "mayor actividad")
            .OrderByDescending(zona => zona.Intensidad)
            .ToList();
        var disminucionesZonas = zonas
            .Where(zona => zona.Estado == "menor actividad")
            .OrderByDescending(zona => zona.Intensidad)
            .ToList();

        string resumen;
        if (aumentosZonas.Count > 4)
        {
            var principales = aumentosZonas.Take(3).ToList();
            var ids = principales.Select(zona => zona.Id).ToHashSet();
            zonas = zonas
                .Select(zona => zona.Estado == "mayor actividad" && !ids.Contains(zona.Id)
                    ? zona with { Estado = "sin cambio", Intensidad = 0 }
                    : zona)
                .ToList();
            resumen = $"Aumento generalizado en el patio. Mayores diferencias en {string.Join(", ", principales.Select(zona => zona.Nombre))}.";
        }
        else if (disminucionesZonas.Count > 4)
        {
            var principales = disminucionesZonas.Take(3).ToList();
            var ids = principales.Select(zona => zona.Id).ToHashSet();
            zonas = zonas
                .Select(zona => zona.Estado == "menor actividad" && !ids.Contains(zona.Id)
                    ? zona with { Estado = "sin cambio", Intensidad = 0 }
                    : zona)
                .ToList();
            resumen = $"Disminucion generalizada en el patio. Mayores diferencias en {string.Join(", ", principales.Select(zona => zona.Nombre))}.";
        }
        else
        {
            var partes = new List<string>();
            if (aumentos.Count > 0)
            {
                partes.Add($"Mayor actividad en {string.Join(", ", aumentos)}");
            }
            if (disminuciones.Count > 0)
            {
                partes.Add($"Menor actividad en {string.Join(", ", disminuciones)}");
            }

            resumen = partes.Count > 0
                ? string.Join(". ", partes) + "."
                : "Sin cambios macro relevantes.";
        }

        return (zonas, resumen);
    }

    private static void Acumular(DeteccionImagenYoloDto imagen, double[] actividad)
    {
        foreach (var deteccion in imagen.Detecciones)
        {
            var centroX = (deteccion.X1 + deteccion.X2) / 2;
            var centroY = (deteccion.Y1 + deteccion.Y2) / 2;
            var columna = Math.Clamp((int)(centroX / Math.Max(1, imagen.Ancho) * 3), 0, 2);
            var fila = Math.Clamp((int)(centroY / Math.Max(1, imagen.Alto) * 3), 0, 2);
            actividad[fila * 3 + columna] += 1;
        }
    }

    public async Task<ConteoVisionDto> ContarAsync(
        byte[] contenidoImagen,
        string nombreArchivo,
        string? tipoContenido,
        CancellationToken cancellationToken)
    {
        using var formulario = new MultipartFormDataContent();
        using var contenido = new ByteArrayContent(contenidoImagen);
        contenido.Headers.ContentType = new MediaTypeHeaderValue(
            string.IsNullOrWhiteSpace(tipoContenido)
                ? "application/octet-stream"
                : tipoContenido);
        formulario.Add(contenido, "imagen", nombreArchivo);

        var cliente = httpClientFactory.CreateClient("yolo");
        using var respuesta = await cliente.PostAsync("/contar", formulario, cancellationToken);

        if (!respuesta.IsSuccessStatusCode)
        {
            var detalle = await respuesta.Content.ReadAsStringAsync(cancellationToken);
            throw new YoloServiceException(
                string.IsNullOrWhiteSpace(detalle)
                    ? "El servicio de conteo no respondi? correctamente."
                    : detalle);
        }

        var resultado = await respuesta.Content.ReadFromJsonAsync<ConteoVisionDto>(
            cancellationToken: cancellationToken);

        return resultado ?? throw new YoloServiceException(
            "El servicio de conteo devolvi? una respuesta vac?a.");
    }

    private async Task<DeteccionImagenYoloDto> DetectarAsync(
        string prompt,
        byte[] contenidoImagen,
        string nombreArchivo,
        string? tipoContenido,
        CancellationToken cancellationToken)
    {
        using var formulario = new MultipartFormDataContent();
        formulario.Add(new StringContent(prompt), "prompt");

        using var contenido = new ByteArrayContent(contenidoImagen);
        contenido.Headers.ContentType = new MediaTypeHeaderValue(
            string.IsNullOrWhiteSpace(tipoContenido)
                ? "application/octet-stream"
                : tipoContenido);
        formulario.Add(contenido, "imagen", nombreArchivo);

        var cliente = httpClientFactory.CreateClient("yolo");
        using var respuesta = await cliente.PostAsync("/detectar", formulario, cancellationToken);

        if (!respuesta.IsSuccessStatusCode)
        {
            var detalle = await respuesta.Content.ReadAsStringAsync(cancellationToken);
            throw new YoloServiceException(
                string.IsNullOrWhiteSpace(detalle)
                    ? "El servicio YOLOE no respondio correctamente."
                    : detalle);
        }

        var resultado = await respuesta.Content.ReadFromJsonAsync<DeteccionImagenYoloDto>(
            cancellationToken: cancellationToken);

        return resultado ?? throw new YoloServiceException(
            "El servicio YOLOE devolvio una respuesta vacia.");
    }

    private static async Task<byte[]> LeerArchivoAsync(
        IFormFile imagen,
        CancellationToken cancellationToken)
    {
        using var memoria = new MemoryStream();
        await imagen.CopyToAsync(memoria, cancellationToken);
        return memoria.ToArray();
    }

    private static double Distancia(
        double x1A,
        double y1A,
        double x2A,
        double y2A,
        double x1B,
        double y1B,
        double x2B,
        double y2B)
    {
        var centroXA = (x1A + x2A) / 2;
        var centroYA = (y1A + y2A) / 2;
        var centroXB = (x1B + x2B) / 2;
        var centroYB = (y1B + y2B) / 2;
        return Math.Sqrt(
            Math.Pow(centroXA - centroXB, 2) +
            Math.Pow(centroYA - centroYB, 2));
    }
}

public sealed class YoloServiceException(string message) : Exception(message);
