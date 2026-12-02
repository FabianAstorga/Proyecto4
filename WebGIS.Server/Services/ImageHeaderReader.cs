using System.Buffers.Binary;

namespace WebGIS.Server.Services;

public static class ImageHeaderReader
{
    public static bool TryLeerDimensiones(
        ReadOnlySpan<byte> contenido,
        out int ancho,
        out int alto)
    {
        ancho = 0;
        alto = 0;

        if (contenido.Length >= 24 &&
            contenido[0] == 0x89 &&
            contenido[1] == 0x50 &&
            contenido[2] == 0x4E &&
            contenido[3] == 0x47)
        {
            ancho = BinaryPrimitives.ReadInt32BigEndian(contenido.Slice(16, 4));
            alto = BinaryPrimitives.ReadInt32BigEndian(contenido.Slice(20, 4));
            return ancho > 0 && alto > 0;
        }

        if (contenido.Length >= 4 &&
            contenido[0] == 0xFF &&
            contenido[1] == 0xD8)
        {
            return TryLeerJpeg(contenido, out ancho, out alto);
        }

        if (contenido.Length >= 30 &&
            contenido[0] == (byte)'R' &&
            contenido[1] == (byte)'I' &&
            contenido[2] == (byte)'F' &&
            contenido[3] == (byte)'F' &&
            contenido[8] == (byte)'W' &&
            contenido[9] == (byte)'E' &&
            contenido[10] == (byte)'B' &&
            contenido[11] == (byte)'P' &&
            contenido[12] == (byte)'V' &&
            contenido[13] == (byte)'P' &&
            contenido[14] == (byte)'8' &&
            contenido[15] == (byte)'X')
        {
            ancho = 1 + (contenido[24] | contenido[25] << 8 | contenido[26] << 16);
            alto = 1 + (contenido[27] | contenido[28] << 8 | contenido[29] << 16);
            return ancho > 0 && alto > 0;
        }

        return false;
    }

    private static bool TryLeerJpeg(
        ReadOnlySpan<byte> contenido,
        out int ancho,
        out int alto)
    {
        ancho = 0;
        alto = 0;
        var offset = 2;

        while (offset + 1 < contenido.Length)
        {
            if (contenido[offset] != 0xFF)
            {
                offset++;
                continue;
            }

            while (offset + 1 < contenido.Length && contenido[offset + 1] == 0xFF)
            {
                offset++;
            }

            var marcador = contenido[offset + 1];
            var inicioSegmento = offset + 2;

            if (marcador == 0xD8 ||
                marcador == 0xD9 ||
                marcador == 0x01 ||
                (marcador >= 0xD0 && marcador <= 0xD7))
            {
                offset = inicioSegmento;
                continue;
            }

            if (inicioSegmento + 2 > contenido.Length)
            {
                return false;
            }

            var longitud = (contenido[inicioSegmento] << 8) |
                           contenido[inicioSegmento + 1];

            if (longitud < 2 || inicioSegmento + longitud > contenido.Length)
            {
                return false;
            }

            var esDimension =
                (marcador >= 0xC0 && marcador <= 0xC3) ||
                (marcador >= 0xC5 && marcador <= 0xC7) ||
                (marcador >= 0xC9 && marcador <= 0xCB) ||
                (marcador >= 0xCD && marcador <= 0xCF);

            if (esDimension && inicioSegmento + 7 <= contenido.Length)
            {
                alto = (contenido[inicioSegmento + 3] << 8) |
                       contenido[inicioSegmento + 4];
                ancho = (contenido[inicioSegmento + 5] << 8) |
                        contenido[inicioSegmento + 6];
                return ancho > 0 && alto > 0;
            }

            offset = inicioSegmento + longitud;
        }

        return false;
    }
}
