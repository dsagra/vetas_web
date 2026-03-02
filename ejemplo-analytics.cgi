#!/usr/bin/perl
use cPanelUserConfig;
use DBI;
use Entrada;
&Entrada;

use ConectarDB;
use Banners;
use ProductosDestacados;

$dbh=ConectarDB->connectWeb();

$stm2 = $dbh->prepare("select * from CONFIG where ID=1");
$stm2->execute();
$revi=$stm2->fetchrow_hashref;

$stm2 = $dbh->prepare("select * from REVISTAS_CONFIG where REVISTA=$revi->{REVISTA}");
$stm2->execute();
$revista=$stm2->fetchrow_hashref;

$stm2 = $dbh->prepare("select * from REVISTAS_CONFIG where REVISTA=$revi->{MUEBLE}");
$stm2->execute();
$mueble=$stm2->fetchrow_hashref;

$envi="$ENV{REQUEST_URI}";
if ($envi =~ m/i=/) {
} else {
    if ($envi =~ m/\?/) {
        $envi=$envi."&i=es";
    } else {
        $envi=$envi."?i=es";
    }
}

$idioma="es";
if ($formulario{i} eq "en") { $idioma="en"; }
if ($formulario{i} eq "br") { $idioma="br"; }

# Configuración de textos según idioma
if ($idioma eq "es") {
    $titulo = "VETAS - Ejemplo con Analytics";
    $notitit = "Últimas Noticias";
} elsif ($idioma eq "en") {
    $titulo = "VETAS - Analytics Example";
    $notitit = "Latest News";
} elsif ($idioma eq "br") {
    $titulo = "VETAS - Exemplo com Analytics";
    $notitit = "Últimas Notícias";
}

print "Content-Type: text/html; charset=utf-8\n\n";

print <<EOFHTML;
<!DOCTYPE html>
<html lang="$idioma">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>$titulo</title>
    
    <!-- CSS -->
    <link rel="stylesheet" href="css/bootstrap.min.css">
    <link rel="stylesheet" href="css/estilos.css">
    
    <!-- VETAS Analytics - INCLUIR EN TODAS LAS PÁGINAS -->
    <script src="/js/vetas-analytics.js"></script>
    <script>
        // Inicializar analytics
        VetasAnalytics.init({
            apiUrl: 'http://localhost:3000/api/analytics',
            language: '$idioma',
            batchMode: true,
            debug: true  // Cambiar a false en producción
        });
    </script>
</head>
<body>

<div class="container">
    <h1>$titulo</h1>
    
    <!-- Sección de banners -->
    <div class="row mt-4">
        <div class="col-md-8">
            <h2>Banner Principal</h2>
            <div id="banner-principal">
EOFHTML

# Mostrar banner principal (ya incluye tracking automático)
&banne(728, $dbh, $revi, $idioma);

print <<EOFHTML;
            </div>
        </div>
        
        <div class="col-md-4">
            <h2>Banner Lateral</h2>
            <div id="banner-lateral">
EOFHTML

# Mostrar banner lateral
&banne2(300, $dbh, $revi, $idioma);

print <<EOFHTML;
            </div>
        </div>
    </div>
    
    <!-- Sección de noticias con tracking -->
    <div class="row mt-5">
        <div class="col-12">
            <h2>$notitit</h2>
        </div>
EOFHTML

# Obtener últimas 6 noticias
$stm = $dbh->prepare("SELECT * FROM NOTAS WHERE ACTIVA=1 ORDER BY FECHA DESC LIMIT 6");
$stm->execute();

while ($noticia = $stm->fetchrow_hashref) {
    my $titulo_campo = "TITULO";
    my $copete_campo = "COPETE";
    
    if ($idioma eq "en") {
        $titulo_campo = "TITULO_EN" if $noticia->{TITULO_EN};
        $copete_campo = "COPETE_EN" if $noticia->{COPETE_EN};
    } elsif ($idioma eq "br") {
        $titulo_campo = "TITULO_BR" if $noticia->{TITULO_BR};
        $copete_campo = "COPETE_BR" if $noticia->{COPETE_BR};
    }
    
    my $titulo_noticia = $noticia->{$titulo_campo};
    my $copete_noticia = $noticia->{$copete_campo};
    my $foto = "https://www.vetas.com/notas/fotos/$noticia->{ID}_1.jpg";
    
    print <<EOFNEWS;
        <div class="col-md-4 mb-4">
            <div class="card h-100">
                <!-- Link con tracking de click en imagen -->
                <a href="noticias.cgi?i=$idioma&noticia=$noticia->{ID}" 
                   onclick="VetasAnalytics.trackNewsClick($noticia->{ID}, 'image'); return true;">
                    <img class="card-img-top" src="$foto" alt="$titulo_noticia">
                </a>
                <div class="card-body">
                    <!-- Link con tracking de click en título -->
                    <h3 class="card-title">
                        <a href="noticias.cgi?i=$idioma&noticia=$noticia->{ID}"
                           onclick="VetasAnalytics.trackNewsClick($noticia->{ID}, 'title'); return true;">
                            $titulo_noticia
                        </a>
                    </h3>
                    <p class="card-text">$copete_noticia</p>
                    <!-- Link con tracking de "leer más" -->
                    <a href="noticias.cgi?i=$idioma&noticia=$noticia->{ID}" 
                       class="btn btn-primary"
                       onclick="VetasAnalytics.trackNewsClick($noticia->{ID}, 'read_more'); return true;">
                       Leer más
                    </a>
                </div>
            </div>
        </div>
EOFNEWS
}

print <<EOFFOOTER;
    </div>
    
    <!-- Ejemplo de botones de acción de cliente -->
    <div class="row mt-5">
        <div class="col-12">
            <h2>Ejemplo de tracking de acciones de cliente</h2>
            <div class="btn-group" role="group">
                <button type="button" class="btn btn-outline-primary"
                        onclick="VetasAnalytics.trackClientAction(123, 'website', 'https://ejemplo.com'); window.open('https://ejemplo.com', '_blank');">
                    Sitio Web
                </button>
                <button type="button" class="btn btn-outline-primary"
                        onclick="VetasAnalytics.trackClientAction(123, 'facebook', 'https://facebook.com/ejemplo'); window.open('https://facebook.com/ejemplo', '_blank');">
                    Facebook
                </button>
                <button type="button" class="btn btn-outline-primary"
                        onclick="VetasAnalytics.trackClientAction(123, 'instagram', 'https://instagram.com/ejemplo'); window.open('https://instagram.com/ejemplo', '_blank');">
                    Instagram
                </button>
                <button type="button" class="btn btn-outline-primary"
                        onclick="VetasAnalytics.trackClientAction(123, 'email', 'mailto:info\@ejemplo.com'); window.location.href='mailto:info\@ejemplo.com';">
                    Email
                </button>
                <button type="button" class="btn btn-outline-primary"
                        onclick="VetasAnalytics.trackClientAction(123, 'phone', 'tel:+5491112345678'); window.location.href='tel:+5491112345678';">
                    Teléfono
                </button>
            </div>
        </div>
    </div>
    
    <!-- Información de debug -->
    <div class="row mt-5 mb-5">
        <div class="col-12">
            <div class="alert alert-info">
                <h4>Información de Analytics</h4>
                <p><strong>Session ID:</strong> <span id="session-id">Cargando...</span></p>
                <p><strong>Idioma:</strong> $idioma</p>
                <p><strong>API URL:</strong> http://localhost:3000/api/analytics</p>
                <p>Abre la consola del navegador (F12) para ver los eventos trackeados en tiempo real.</p>
            </div>
        </div>
    </div>
</div>

<!-- Bootstrap JS -->
<script src="https://cdn.jsdelivr.net/npm/bootstrap\@5.1.3/dist/js/bootstrap.bundle.min.js"></script>

<!-- Script para mostrar session ID -->
<script>
    document.addEventListener('DOMContentLoaded', function() {
        // Mostrar session ID
        setTimeout(function() {
            document.getElementById('session-id').textContent = VetasAnalytics.sessionId;
        }, 500);
        
        // Observar banners para tracking automático cuando son visibles
        VetasAnalytics.observeBanners();
        
        // Ejemplo: trackear evento personalizado
        VetasAnalytics.trackEvent({
            event_type: 'page_load',
            event_category: 'navigation',
            event_action: 'load',
            event_label: 'analytics_example',
            page_url: window.location.href,
            page_title: document.title
        });
    });
</script>

</body>
</html>
EOFFOOTER
EOFHTML
