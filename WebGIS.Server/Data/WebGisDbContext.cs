using Microsoft.EntityFrameworkCore;
using WebGIS.Server.Models;

namespace WebGIS.Server.Data;

public sealed class WebGisDbContext(DbContextOptions<WebGisDbContext> options)
    : DbContext(options)
{
    public DbSet<Usuario> Usuarios => Set<Usuario>();
    public DbSet<Sector> Sectores => Set<Sector>();
    public DbSet<Vuelo> Vuelos => Set<Vuelo>();
    public DbSet<Fotografia> Fotografias => Set<Fotografia>();
    public DbSet<ArchivoRechazado> ArchivosRechazados => Set<ArchivoRechazado>();
    public DbSet<Informe> Informes => Set<Informe>();
    public DbSet<Incidencia> Incidencias => Set<Incidencia>();
    public DbSet<Categoria> Categorias => Set<Categoria>();
    public DbSet<Evidencia> Evidencias => Set<Evidencia>();
    public DbSet<Historial> Historiales => Set<Historial>();
    public DbSet<ComparacionHistorial> Comparaciones => Set<ComparacionHistorial>();
    public DbSet<InformeIncidencia> InformeIncidencias => Set<InformeIncidencia>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.HasDefaultSchema("epa");

        modelBuilder.Entity<Usuario>(entity =>
        {
            entity.ToTable("usuario");
            entity.HasKey(x => x.IdUsuario);
            entity.Property(x => x.IdUsuario)
                .HasColumnName("id_usuario")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.Nombre).HasColumnName("nombre").HasMaxLength(120).IsRequired();
            entity.Property(x => x.Email).HasColumnName("email").HasMaxLength(254).IsRequired();
            entity.Property(x => x.Rol).HasColumnName("rol").HasMaxLength(20).IsRequired();
            entity.Property(x => x.PasswordHash)
                .HasColumnName("password_hash")
                .HasMaxLength(255)
                .IsRequired();
            entity.Property(x => x.Activo).HasColumnName("activo");
            entity.Property(x => x.FechaCreacion).HasColumnName("fecha_creacion");
            entity.Property(x => x.UltimoAcceso).HasColumnName("ultimo_acceso");
        });

        modelBuilder.Entity<Sector>(entity =>
        {
            entity.ToTable("sector");
            entity.HasKey(x => x.IdSector);
            entity.Property(x => x.IdSector)
                .HasColumnName("id_sector")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.Codigo).HasColumnName("codigo").HasMaxLength(30).IsRequired();
            entity.Property(x => x.Nombre).HasColumnName("nombre").HasMaxLength(120).IsRequired();
            entity.Property(x => x.Descripcion).HasColumnName("descripcion").IsRequired();
            entity.Property(x => x.Color).HasColumnName("color").HasMaxLength(20).IsRequired();
            entity.Property(x => x.Activo).HasColumnName("activo");
        });

        modelBuilder.Entity<Vuelo>(entity =>
        {
            entity.ToTable("vuelo");
            entity.HasKey(x => x.IdVuelo);
            entity.Property(x => x.IdVuelo)
                .HasColumnName("id_vuelo")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.CodigoVuelo)
                .HasColumnName("codigo_vuelo")
                .HasMaxLength(50)
                .IsRequired();
            entity.Property(x => x.FechaInicio).HasColumnName("fecha_inicio");
            entity.Property(x => x.EstadoCarga)
                .HasColumnName("estado_carga")
                .HasMaxLength(30)
                .IsRequired();
            entity.Property(x => x.TotalArchivos).HasColumnName("total_archivos");
            entity.Property(x => x.IdSector).HasColumnName("id_sector");
            entity.Property(x => x.IdUsuario).HasColumnName("id_usuario");

            entity.HasOne(x => x.Sector)
                .WithMany(x => x.Vuelos)
                .HasForeignKey(x => x.IdSector);
            entity.HasOne(x => x.Usuario)
                .WithMany()
                .HasForeignKey(x => x.IdUsuario);
            entity.HasMany(x => x.Fotografias)
                .WithOne(x => x.Vuelo)
                .HasForeignKey(x => x.IdVuelo)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ArchivoRechazado>(entity =>
        {
            entity.ToTable("archivo_rechazado");
            entity.HasKey(x => x.IdRechazo);
            entity.Property(x => x.IdRechazo)
                .HasColumnName("id_rechazo")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.IdVuelo).HasColumnName("id_vuelo");
            entity.Property(x => x.NombreArchivo)
                .HasColumnName("nombre_archivo")
                .HasMaxLength(255)
                .IsRequired();
            entity.Property(x => x.Motivo)
                .HasColumnName("motivo")
                .HasMaxLength(40)
                .IsRequired();
            entity.Property(x => x.Detalle)
                .HasColumnName("detalle")
                .IsRequired();
            entity.Property(x => x.FechaDeteccion)
                .HasColumnName("fecha_deteccion");

            entity.HasOne(x => x.Vuelo)
                .WithMany(x => x.ArchivosRechazados)
                .HasForeignKey(x => x.IdVuelo)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Fotografia>(entity =>
        {
            entity.ToTable("fotografia");
            entity.HasKey(x => x.IdFoto);
            entity.Property(x => x.IdFoto)
                .HasColumnName("id_foto")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.NombreArchivo)
                .HasColumnName("nombre_archivo")
                .HasMaxLength(255)
                .IsRequired();
            entity.Property(x => x.FechaCaptura).HasColumnName("fecha_captura");
            entity.Property(x => x.IdVuelo).HasColumnName("id_vuelo");
            entity.Property(x => x.RutaRelativa)
                .HasColumnName("ruta_relativa")
                .HasMaxLength(500);
            entity.Property(x => x.RutaPreview)
                .HasColumnName("ruta_preview")
                .HasMaxLength(500);
            entity.Property(x => x.RutaMiniatura)
                .HasColumnName("ruta_miniatura")
                .HasMaxLength(500);
            entity.Property(x => x.MimeType)
                .HasColumnName("mime_type")
                .HasMaxLength(100);
            entity.Property(x => x.TamanoBytes).HasColumnName("tamano_bytes");
            entity.Property(x => x.AnchoPx).HasColumnName("ancho_px");
            entity.Property(x => x.AltoPx).HasColumnName("alto_px");
            entity.Property(x => x.HashSha256)
                .HasColumnName("hash_sha256")
                .HasColumnType("char(64)");
            entity.Property(x => x.FechaCarga)
                .HasColumnName("fecha_carga")
                .HasDefaultValueSql("now()");
            entity.Property(x => x.Metadatos)
                .HasColumnName("metadatos")
                .HasColumnType("jsonb")
                .IsRequired();
            entity.Property(x => x.Latitud).HasColumnName("latitud");
            entity.Property(x => x.Longitud).HasColumnName("longitud");
            entity.Property(x => x.AltitudAbsoluta).HasColumnName("altitud_absoluta");
            entity.Property(x => x.AltitudRelativa).HasColumnName("altitud_relativa");
            entity.Property(x => x.GimbalYaw).HasColumnName("gimbal_yaw");
            entity.Property(x => x.GimbalPitch).HasColumnName("gimbal_pitch");
            entity.Property(x => x.GimbalRoll).HasColumnName("gimbal_roll");
            entity.Property(x => x.VueloYaw).HasColumnName("vuelo_yaw");
            entity.Property(x => x.VueloPitch).HasColumnName("vuelo_pitch");
            entity.Property(x => x.VueloRoll).HasColumnName("vuelo_roll");
            entity.Property(x => x.RtkEstado).HasColumnName("rtk_estado").HasMaxLength(20);
            entity.Property(x => x.RtkStdLat).HasColumnName("rtk_std_lat");
            entity.Property(x => x.RtkStdLon).HasColumnName("rtk_std_lon");
            entity.Property(x => x.RtkStdHgt).HasColumnName("rtk_std_hgt");
            entity.Property(x => x.ModeloCamara).HasColumnName("modelo_camara").HasMaxLength(60);
            entity.Property(x => x.SerialCamara).HasColumnName("serial_camara").HasMaxLength(80);
            entity.Property(x => x.SerialDron).HasColumnName("serial_dron").HasMaxLength(80);
            entity.Property(x => x.UtcExposicion).HasColumnName("utc_exposicion");
            entity.Property(x => x.GsdCmPx).HasColumnName("gsd_cm_px");
            entity.Property(x => x.EsImagenDron)
                .HasColumnName("es_imagen_dron")
                .HasDefaultValue(false);
        });

        modelBuilder.Entity<Informe>(entity =>
        {
            entity.ToTable("informe");
            entity.HasKey(x => x.IdInforme);
            entity.Property(x => x.IdInforme)
                .HasColumnName("id_informe")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.Numero).HasColumnName("numero").HasMaxLength(30).IsRequired();
            entity.Property(x => x.Estado).HasColumnName("estado").HasMaxLength(20).IsRequired();
            entity.Property(x => x.IdUsuario).HasColumnName("id_usuario");
            entity.Property(x => x.Datos)
                .HasColumnName("datos")
                .HasColumnType("jsonb")
                .IsRequired();
            entity.Property(x => x.CreadoEn).HasColumnName("creado_en");
            entity.Property(x => x.ActualizadoEn).HasColumnName("actualizado_en");
            entity.Property(x => x.RutaPdf).HasColumnName("ruta_pdf").HasMaxLength(500);

            entity.HasOne(x => x.Usuario)
                .WithMany()
                .HasForeignKey(x => x.IdUsuario);

            entity.HasMany(x => x.Incidencias)
                .WithOne(x => x.Informe)
                .HasForeignKey(x => x.IdInforme)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Incidencia>(entity =>
        {
            entity.ToTable("incidencia");
            entity.HasKey(x => x.IdIncidencia);
            entity.Property(x => x.IdIncidencia)
                .HasColumnName("id_incidencia")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.CodigoIncidencia)
                .HasColumnName("codigo_incidencia")
                .HasMaxLength(30)
                .IsRequired();
            entity.Property(x => x.Categoria)
                .HasColumnName("categoria")
                .HasMaxLength(60)
                .IsRequired();
            entity.Property(x => x.IdCategoria).HasColumnName("id_categoria");
            entity.Property(x => x.Descripcion).HasColumnName("descripcion").IsRequired();
            entity.Property(x => x.Estado).HasColumnName("estado").HasMaxLength(20).IsRequired();
            entity.Property(x => x.Severidad).HasColumnName("severidad").HasMaxLength(20).IsRequired();
            entity.Property(x => x.Fecha).HasColumnName("fecha");
            entity.Property(x => x.Latitud).HasColumnName("latitud");
            entity.Property(x => x.Longitud).HasColumnName("longitud");
            entity.Property(x => x.IdSector).HasColumnName("id_sector");
            entity.Property(x => x.IdUsuario).HasColumnName("id_usuario");

            entity.HasOne(x => x.Sector)
                .WithMany()
                .HasForeignKey(x => x.IdSector);
            entity.HasOne(x => x.CategoriaEntidad)
                .WithMany()
                .HasForeignKey(x => x.IdCategoria);
            entity.HasMany(x => x.Evidencias)
                .WithOne(x => x.Incidencia)
                .HasForeignKey(x => x.IdIncidencia)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Evidencia>(entity =>
        {
            entity.ToTable("evidencia");
            entity.HasKey(x => new { x.IdIncidencia, x.IdFoto, x.Orden });
            entity.Property(x => x.IdIncidencia).HasColumnName("id_incidencia");
            entity.Property(x => x.IdFoto).HasColumnName("id_foto");
            entity.Property(x => x.IdUsuario).HasColumnName("id_usuario");
            entity.Property(x => x.Orden).HasColumnName("orden");
            entity.Property(x => x.Tipo).HasColumnName("tipo").HasMaxLength(20);
            entity.Property(x => x.FechaAsociacion).HasColumnName("fecha_asociacion");

            entity.HasOne(x => x.Fotografia)
                .WithMany()
                .HasForeignKey(x => x.IdFoto);
        });

        modelBuilder.Entity<Historial>(entity =>
        {
            entity.ToTable("historial");
            entity.HasKey(x => new { x.IdIncidencia, x.FechaCambio });
            entity.Property(x => x.IdIncidencia).HasColumnName("id_incidencia");
            entity.Property(x => x.FechaCambio).HasColumnName("fecha_cambio");
            entity.Property(x => x.EstadoAnterior).HasColumnName("estado_anterior");
            entity.Property(x => x.EstadoNuevo).HasColumnName("estado_nuevo");
            entity.Property(x => x.IdUsuario).HasColumnName("id_usuario");

            entity.HasOne(x => x.Incidencia)
                .WithMany()
                .HasForeignKey(x => x.IdIncidencia);
        });

        modelBuilder.Entity<Categoria>(entity =>
        {
            entity.ToTable("categoria");
            entity.HasKey(x => x.IdCategoria);
            entity.Property(x => x.IdCategoria)
                .HasColumnName("id_categoria")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.Nombre).HasColumnName("nombre").HasMaxLength(80).IsRequired();
            entity.Property(x => x.Descripcion).HasColumnName("descripcion").IsRequired();
            entity.Property(x => x.Color).HasColumnName("color").HasMaxLength(20).IsRequired();
            entity.Property(x => x.Activo).HasColumnName("activo");
            entity.Property(x => x.CreadoEn).HasColumnName("creado_en");
        });

        modelBuilder.Entity<ComparacionHistorial>(entity =>
        {
            entity.ToTable("comparacion");
            entity.HasKey(x => x.IdComparacion);
            entity.Property(x => x.IdComparacion)
                .HasColumnName("id_comparacion")
                .UseIdentityAlwaysColumn();
            entity.Property(x => x.IdUsuario).HasColumnName("id_usuario");
            entity.Property(x => x.Modulo).HasColumnName("modulo").HasMaxLength(20).IsRequired();
            entity.Property(x => x.Datos).HasColumnName("datos").HasColumnType("jsonb").IsRequired();
            entity.Property(x => x.CreadoEn).HasColumnName("creado_en");
        });

        modelBuilder.Entity<InformeIncidencia>(entity =>
        {
            entity.ToTable("informe_incidencia");
            entity.HasKey(x => new { x.IdInforme, x.IdIncidencia });
            entity.Property(x => x.IdInforme).HasColumnName("id_informe");
            entity.Property(x => x.IdIncidencia).HasColumnName("id_incidencia");

            entity.HasOne(x => x.Informe)
                .WithMany(x => x.Incidencias)
                .HasForeignKey(x => x.IdInforme);

            entity.HasOne(x => x.Incidencia)
                .WithMany(x => x.Informes)
                .HasForeignKey(x => x.IdIncidencia);
        });
    }
}
