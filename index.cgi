#!/usr/bin/perl
use cPanelUserConfig;
use DBI;
use Entrada;
&Entrada;

use Banners;
use ProductosDestacados;

use ConectarDB;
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
    
}
else
  {
    if ($envi =~ m/\?/) {
      $envi=$envi."&i=es";
    }
    else
      {
        $envi=$envi."?i=es";
      }
  }


$avisorevista=$revi->{REVISTA};
$avisorevista=$revi->{GUIA} if ($revi->{GUIA}>$revi->{REVISTA});
$idioma="es";
$idioma=$formulario{i} if ($formulario{i} eq "br" or $formulario{i} eq "en" );
if ($idioma eq "es")
  {
  $MENU="menu.html";
  $vet= "Revista VETAS";
  $mes= "REVISTAMES";
  $idi="SP";
  $notitit="Noticias";
  $leer="Leer noticia";
  $ivideo="TITULO_ES";
  $guia="Guia Maderera";
  $fertxt="Ferias y Eventos";
  $vermasferias="Ver m&aacute;s ferias";
    $verempresa="Ver empresa";
$tm="TITULO";
$cm="COPETE";
  $volver="$envi";
  $volver2="$envi";
$volver3="$envi";
  $volver=~s/i=es/i=en/;
  $volver2=~s/i=es/i=br/;
  $seccion_titulo="&Uacute;ltimas ediciones y recursos";
  $cta_revista="Leer edici&oacute;n";
  $cta_guia="Explorar gu&iacute;a";
  }
if ($idioma eq "en")
  {
  $MENU="menu_en.html";
  $vet= "VETAS Magazine";
  $mes= "REVISTAMES_EN";
  $idi="EN";
  $notitit="News";
  $guia="Wood Directory";
  $leer="Read news";
  $ivideo="TITULO_EN";
  $fertxt="Fairs and Exhibitions";
  $vermasferias="View more fairs";
   $verempresa="View company";
$tm="TITULO_EN";
$cm="COPETE_EN";
  $volver="$envi";
  $volver2="$envi";
$volver3="$envi";
  $volver=~s/i=en/i=es/;
  $volver2=~s/i=en/i=br/;
  $seccion_titulo="Latest editions and resources";
  $cta_revista="Read edition";
  $cta_guia="Explore directory";
  }
if ($idioma eq "br")
  {
  $MENU="menu_br.html";
  $vet= "Revista VETAS";
  $mes= "REVISTAMES_BR";
  $guia="Cadastro Madeireiro";
  $idi="BR";
  $notitit="Novidades";
  $leer="Ler not&iacute;cia";
  $ivideo="TITULO_BR";
  $fertxt="Feiras";
  $vermasferias="Ver mais feiras";
  $verempresa="Ver empresa";
$tm="TITULO_BR";
$cm="COPETE_BR";
  $volver="$envi";
  $volver2="$envi";
$volver3="$envi";
  $volver=~s/i=br/i=es/;
  $volver2=~s/i=br/i=en/;
  $seccion_titulo="&Uacute;ltimas edi&ccedil;&otilde;es e recursos";
  $cta_revista="Ler edi&ccedil;&atilde;o";
  $cta_guia="Explorar cadastro";
  }


require "menu.cgi";
&menu($MENU);


if ($idioma eq "es")
  {
  	$edi="Ver ediciones anteriores";
  print qq(  <title>VETAS - El mundo de la madera y el mueble</title>);
  }
if ($idioma eq "en")
  {
$edi="See previous editions";
  print qq(  <title>VETAS - The world of wood and furniture</title>);
  }
if ($idioma eq "br")
  {
$edi="Veja as edi��es anteriores";
  print qq(  <title>VETAS - El mundo de la madera y el mueble</title>);
  }
require "contador.cgi";

$FOOTER="footer.html";



print <<EOFHTML;

<!-- JSON-LD Structured Data -->
<script type="application/ld+json">
[
  {
    "\@context": "https://schema.org",
    "\@type": "WebSite",
    "name": "VETAS",
    "url": "https://www.vetas.com",
    "description": "La revista l\x{00ED}der de la industria de la madera y el mueble en Am\x{00E9}rica Latina. Noticias, empresas, ferias y gu\x{00ED}a maderera.",
    "potentialAction": {
      "\@type": "SearchAction",
      "target": {
        "\@type": "EntryPoint",
        "urlTemplate": "https://www.vetas.com/search.cgi?producto={search_term_string}&i=es"
      },
      "query-input": "required name=search_term_string"
    },
    "inLanguage": ["es", "en", "pt-BR"]
  },
  {
    "\@context": "https://schema.org",
    "\@type": "Organization",
    "name": "VETAS",
    "url": "https://www.vetas.com",
    "logo": {
      "\@type": "ImageObject",
      "url": "https://www.vetas.com/images/logo_vetas.png",
      "width": 300,
      "height": 80
    },
    "description": "Editorial especializada en la industria de la madera, el mueble y el dise\x{00F1}o de interiores en Am\x{00E9}rica Latina. Publica la Revista VETAS y la Gu\x{00ED}a Maderera.",
    "foundingDate": "1995",
    "address": {
      "\@type": "PostalAddress",
      "streetAddress": "Av. del Libertador 6250",
      "addressLocality": "Buenos Aires",
      "addressRegion": "CABA",
      "postalCode": "C1428",
      "addressCountry": "AR"
    },
    "contactPoint": [
      {
        "\@type": "ContactPoint",
        "telephone": "+54-11-4803-9650",
        "contactType": "customer service",
        "areaServed": ["AR","CL","UY","PY","BO","PE","EC","CO","VE","MX","BR"],
        "availableLanguage": ["Spanish", "Portuguese"]
      },
      {
        "\@type": "ContactPoint",
        "telephone": "+1-305-968-3936",
        "contactType": "customer service",
        "areaServed": "US",
        "availableLanguage": ["English", "Spanish"]
      }
    ],
    "sameAs": [
      "https://www.facebook.com/vetascom",
      "https://twitter.com/vetascom",
      "https://www.instagram.com/vetascom",
      "https://www.linkedin.com/company/vetas"
    ],
    "knowsAbout": [
      "Industria maderera",
      "Fabricaci\x{00F3}n de muebles",
      "Dise\x{00F1}o de interiores",
      "Ferias del sector maderero",
      "Gu\x{00ED}a de empresas madereras",
      "Tecnolog\x{00ED}a para carpinter\x{00ED}a",
      "Forestal y aserradero",
      "Tableros y paneles"
    ]
  },
  {
    "\@context": "https://schema.org",
    "\@type": "Periodical",
    "name": "Revista VETAS",
    "issn": "0328-3607",
    "url": "https://www.vetas.com/maga.cgi",
    "image": "https://www.vetas.com/revista/$revi->{REVISTA}/1g.jpg",
    "description": "Revista especializada en madera, muebles y dise\x{00F1}o de Am\x{00E9}rica Latina. Edici\x{00F3}n N\x{00BA}$revi->{REVISTA}.",
    "publisher": {
      "\@type": "Organization",
      "name": "VETAS",
      "url": "https://www.vetas.com"
    },
    "inLanguage": ["es", "en", "pt-BR"],
    "genre": ["Trade magazine", "Industry publication"],
    "about": [
      {"\\@type": "Thing", "name": "Industria maderera"},
      {"\\@type": "Thing", "name": "Fabricaci\x{00F3}n de muebles"},
      {"\\@type": "Thing", "name": "Dise\x{00F1}o de interiores"}
    ]
  },
  {
    "\@context": "https://schema.org",
    "\@type": "BreadcrumbList",
    "itemListElement": [
      {
        "\@type": "ListItem",
        "position": 1,
        "name": "Inicio",
        "item": "https://www.vetas.com/"
      }
    ]
  },
  {
    "\@context": "https://schema.org",
    "\@type": "FAQPage",
    "mainEntity": [
      {
        "\@type": "Question",
        "name": "\x{BF}Qu\x{00E9} es la Revista VETAS?",
        "acceptedAnswer": {
          "\@type": "Answer",
          "text": "VETAS es la revista l\x{00ED}der de la industria de la madera y el mueble en Am\x{00E9}rica Latina, con m\x{00E1}s de 25 a\x{00F1}os de trayectoria. Publica noticias, tendencias, productos y empresas del sector maderero."
        }
      },
      {
        "\@type": "Question",
        "name": "\x{BF}Qu\x{00E9} es la Gu\x{00ED}a Maderera VETAS?",
        "acceptedAnswer": {
          "\@type": "Answer",
          "text": "La Gu\x{00ED}a Maderera VETAS es el directorio de referencia de la industria de la madera en Am\x{00E9}rica Latina, con listados de fabricantes, proveedores, importadores y exportadores del sector."
        }
      },
      {
        "\@type": "Question",
        "name": "\x{BF}En qu\x{00E9} pa\x{00ED}ses se distribuye VETAS?",
        "acceptedAnswer": {
          "\@type": "Answer",
          "text": "VETAS se distribuye en toda Am\x{00E9}rica Latina, incluyendo Argentina, Brasil, Chile, Uruguay, Paraguay, Bolivia, Per\x{00FA}, Ecuador, Colombia, Venezuela, M\x{00E9}xico, y en Estados Unidos."
        }
      }
    ]
  }
]
</script>

<style>
  /* Modern UI Improvements */
  :root {
    --vetas-primary: #72bf44;
    --vetas-dark: #2c5f2d;
    --vetas-light: #e8f5e3;
    --vetas-accent: #f39c12;
    --shadow-sm: 0 2px 4px rgba(0,0,0,0.08);
    --shadow-md: 0 4px 12px rgba(0,0,0,0.12);
    --shadow-lg: 0 8px 24px rgba(0,0,0,0.15);
    --transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  }

  .hero-banner {
    margin-bottom: 2rem;
    overflow: hidden;
  }

  .section-title {
    font-size: 1.75rem;
    font-weight: 700;
    color: #2c3e50;
    margin-bottom: 1.5rem;
    position: relative;
    padding-bottom: 0.75rem;
  }

  .section-title::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    width: 60px;
    height: 4px;
    background: linear-gradient(to right, var(--vetas-primary), var(--vetas-accent));
    border-radius: 2px;
  }

  .modern-card {
    border: none;
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
    transition: var(--transition);
    overflow: hidden;
    height: 100%;
    background: white;
  }

  .modern-card:hover {
    transform: translateY(-8px);
    box-shadow: var(--shadow-lg);
  }

  .modern-card .card-img-top {
    border-radius: 0;
    width: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    transition: var(--transition);
  }

  .modern-card:hover .card-img-top {
    transform: scale(1.05);
  }

  .modern-card .card-body {
    padding: 1.5rem;
  }

  .modern-card h2 {
    font-size: 1.25rem;
    font-weight: 600;
    color: #2c3e50;
    margin-bottom: 0.75rem;
    line-height: 1.4;
  }

  .modern-card p {
    color: #5a6c7d;
    font-size: 0.95rem;
    line-height: 1.6;
  }

  .btn-modern {
    background: linear-gradient(135deg, var(--vetas-primary), var(--vetas-dark));
    border: none;
    border-radius: 8px;
    padding: 0.625rem 1.5rem;
    font-weight: 600;
    color: white;
    transition: var(--transition);
    text-decoration: none;
    display: inline-block;
  }

  .btn-modern:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
    color: white;
    background: linear-gradient(135deg, var(--vetas-dark), var(--vetas-primary));
  }

  .magazine-card {
    background: linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%);
    border-radius: 12px;
    box-shadow: var(--shadow-md);
    padding: 2rem;
    height: 100%;
    transition: var(--transition);
    border-left: 4px solid var(--vetas-primary);
  }

  .magazine-card:hover {
    box-shadow: var(--shadow-lg);
    transform: translateX(4px);
  }

  .magazine-card h4 {
    color: var(--vetas-dark);
    font-weight: 700;
    margin-bottom: 0.5rem;
  }

  .magazine-card .text-muted {
    color: #6c757d !important;
    font-size: 0.9rem;
    margin-bottom: 1rem;
  }

  .magazine-link {
    display: block;
    padding: 0.5rem 0;
    color: #495057;
    text-decoration: none;
    transition: var(--transition);
    font-size: 0.95rem;
  }

  .magazine-link:hover {
    color: var(--vetas-primary);
    padding-left: 0.5rem;
    text-decoration: none;
  }

  .magazine-link .glyphicon {
    color: var(--vetas-accent);
    margin-right: 0.5rem;
  }

  .banner-section {
    margin: 0.5rem 0;
    padding: 0.5rem 0;
    background: linear-gradient(to bottom, transparent, var(--vetas-light), transparent);
  }

  .video-card {
    background: white;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: var(--shadow-sm);
    transition: var(--transition);
  }

  .video-card:hover {
    box-shadow: var(--shadow-md);
  }

  .video-card .embed-responsive {
    border-radius: 12px 12px 0 0;
  }

  .video-card p {
    padding: 1rem;
    margin: 0;
  }

  .events-widget {
    background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
    border-radius: 12px;
    padding: 1.5rem;
    box-shadow: var(--shadow-sm);
  }

  .event-item {
    background: white;
    border-radius: 8px;
    padding: 1rem;
    margin-bottom: 1rem;
    box-shadow: var(--shadow-sm);
    transition: var(--transition);
  }

  .event-item:hover {
    transform: translateX(4px);
    box-shadow: var(--shadow-md);
  }

  .event-link {
    color: var(--vetas-dark);
    font-weight: 600;
    text-decoration: none;
    font-size: 1rem;
  }

  .event-link:hover {
    color: var(--vetas-primary);
  }

  .event-date {
    color: #6c757d;
    font-size: 0.85rem;
    margin-top: 0.25rem;
  }

  .ad-card {
    border-radius: 12px;
    overflow: hidden;
    box-shadow: var(--shadow-sm);
    transition: var(--transition);
    background: white;
    padding: 0.5rem;
  }

  .ad-card:hover {
    box-shadow: var(--shadow-md);
    transform: scale(1.02);
  }

  .ad-card img {
    border-radius: 8px;
  }

  .container-spacing {
    margin-top: 1rem;
    margin-bottom: 1rem;
  }

  .magazine-cover {
    border-radius: 8px;
    box-shadow: var(--shadow-md);
    transition: var(--transition);
  }

  .magazine-cover:hover {
    transform: scale(1.05) rotate(2deg);
    box-shadow: var(--shadow-lg);
  }

  /* Carousel CSS - ProductosDestacados Component */
  .scrolling-wrapper {
    -webkit-overflow-scrolling: touch;
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 20px;
    padding-top: 10px;
    padding-left: 5px;
    padding-right: 5px;
    gap: 20px;
    scrollbar-width: thin;
  }
  
  .scrolling-wrapper::-webkit-scrollbar {
    height: 8px;
  }
  
  .scrolling-wrapper::-webkit-scrollbar-track {
    background: #f1f1f1; 
    border-radius: 4px;
  }
  
  .scrolling-wrapper::-webkit-scrollbar-thumb {
    background: #ccc; 
    border-radius: 4px;
  }
  
  .scrolling-wrapper::-webkit-scrollbar-thumb:hover {
    background: #999; 
  }

  .product-card {
    flex: 0 0 auto;
    width: 260px;
    background: white;
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
    transition: var(--transition);
    overflow: hidden;
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1px solid rgba(0,0,0,0.05);
  }

  .product-card:hover {
    transform: translateY(-5px);
    box-shadow: var(--shadow-md);
  }

  .product-card img {
    width: 100%;
    height: 180px;
    object-fit: cover;
    border-bottom: 1px solid #eee;
  }

  .product-card .card-body {
    padding: 1rem;
    flex-grow: 1;
    display: flex;
    flex-direction: column;
  }

  .product-card h5 {
    font-size: 0.95rem;
    font-weight: 600;
    margin-bottom: 0.5rem;
    color: var(--vetas-dark);
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    height: 2.6em; /* fixed height for 2 lines */
  }

  .product-card .company-name {
    font-size: 0.8rem;
    color: var(--vetas-accent);
    margin-bottom: 0.5rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .product-card .btn-view {
    margin-top: auto;
    font-size: 0.85rem;
    padding: 0.5rem 1rem;
    background: var(--vetas-light);
    color: var(--vetas-dark);
    border: none;
    border-radius: 50px;
    width: 100%;
    text-align: center;
    transition: var(--transition);
    text-decoration: none;
    font-weight: 600;
  }

  .product-card .btn-view:hover {
    background: var(--vetas-primary);
    color: white;
  }

  .company-logo-wrapper {
    text-align: center;
    margin: 0;
    padding: 0.75rem 0;
    background: #f8f9fa;
    border-bottom: 1px solid #eee;
    height: 70px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .company-logo {
    width: 100%;
    max-height: 50px;
    height: auto;
    object-fit: contain;
    padding: 0 1rem;
    transition: var(--transition);
  }

  .company-logo:hover {
    transform: scale(1.05);
  }

  .product-card .product-image {
    transition: var(--transition);
  }

  .product-card:hover .product-image {
    transform: scale(1.05);
  }

</style>

  <main role="main">

 <div class="container">

  <div class="row">
    <div class="col-md-12 hero-banner">
EOFHTML
       &banne2(1200, $dbh, $revi, $idioma);

# Preparar textos del buscador según idioma
my $search_placeholder = "";
my $search_button = "";
if ($idioma eq "es") {
    $search_placeholder = "Buscar productos, empresas, noticias...";
    $search_button = "Buscar";
} elsif ($idioma eq "en") {
    $search_placeholder = "Search products, companies, news...";
    $search_button = "Search";
} else {
    $search_placeholder = "Pesquisar produtos, empresas, not&iacute;cias...";
    $search_button = "Pesquisar";
}

print <<EOFHTML;
    </div>
  </div>

</div>

<!-- Search Section -->
<div class="container">
  <div class="row justify-content-center">
    <div class="col-md-8">
      <form action="search.cgi" method="get" class="search-form-modern">
        <input type="hidden" name="i" value="$idioma">
        <div class="input-group input-group-lg">
          <input type="text" name="producto" class="form-control search-input-modern" placeholder="$search_placeholder" aria-label="$search_button" required>
          <div class="input-group-append">
            <button class="btn btn-search-modern" type="submit">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 16 16">
                <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
              </svg>
              $search_button
            </button>
          </div>
        </div>
      </form>
    </div>
  </div>
</div>

<style>
  .search-form-modern {
    margin: 0;
  }

  .search-input-modern {
    border: 2px solid #e9ecef;
    border-right: none;
    padding: 0.75rem 1.5rem;
    font-size: 1rem;
    border-radius: 50px 0 0 50px !important;
    transition: all 0.3s ease;
  }

  .search-input-modern:focus {
    border-color: #72bf44;
    box-shadow: 0 0 0 0.2rem rgba(114, 191, 68, 0.15);
    outline: none;
  }

  .btn-search-modern {
    background: linear-gradient(135deg, #72bf44 0%, #5fa835 100%);
    border: 2px solid #72bf44;
    color: white;
    padding: 0.75rem 2rem;
    font-weight: 600;
    border-radius: 0 50px 50px 0 !important;
    transition: all 0.3s ease;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .btn-search-modern:hover {
    background: linear-gradient(135deg, #5fa835 0%, #4d8c2a 100%);
    border-color: #5fa835;
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(114, 191, 68, 0.4);
  }

  .btn-search-modern svg {
    width: 18px;
    height: 18px;
  }

  @media (max-width: 768px) {
    .search-input-modern {
      font-size: 0.9rem;
      padding: 0.625rem 1rem;
    }

    .btn-search-modern {
      padding: 0.625rem 1.25rem;
    }
  }
</style>

<style>
  /* ── Featured Publications Section ── */
  .featured-publications {
    margin: 3rem 0;
  }

  .featured-container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 0 1.5rem;
  }

  .featured-section-title {
    font-size: 1.6rem;
    font-weight: 700;
    color: #2c3e50;
    margin-bottom: 1.75rem;
    padding-bottom: 0.75rem;
    position: relative;
    text-align: center;
  }

  .featured-section-title::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 60px;
    height: 4px;
    background: linear-gradient(to right, #72bf44, #f39c12);
    border-radius: 2px;
  }

  .featured-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.5rem;
    align-items: stretch;
  }

  \@media (max-width: 767px) {
    .featured-grid {
      grid-template-columns: 1fr;
    }
  }

  .featured-card {
    background: #fff;
    border-radius: 16px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.08);
    overflow: hidden;
    transition: transform 0.3s cubic-bezier(0.4,0,0.2,1),
                box-shadow 0.3s cubic-bezier(0.4,0,0.2,1);
    display: flex;
    flex-direction: column;
  }

  .featured-card:hover {
    transform: translateY(-6px);
    box-shadow: 0 14px 36px rgba(0,0,0,0.15);
  }

  .featured-card__image-wrapper {
    overflow: hidden;
    position: relative;
  }

  .featured-card--primary .featured-card__image-wrapper {
    height: 240px;
  }

  .featured-card--secondary .featured-card__image-wrapper {
    height: 240px;
  }

  .featured-card__image {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    transition: transform 0.4s ease;
    display: block;
  }

  .featured-card:hover .featured-card__image {
    transform: scale(1.06);
  }

  .featured-card__body {
    padding: 2rem;
    display: flex;
    flex-direction: column;
    flex: 1;
  }

  .featured-card--secondary .featured-card__body {
    padding: 1.5rem;
  }

  .featured-card__badge {
    display: inline-block;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 0.25rem 0.75rem;
    border-radius: 50px;
    margin-bottom: 0.75rem;
  }

  .featured-card--primary .featured-card__badge {
    background: #72bf44;
    color: #fff;
  }

  .featured-card--secondary .featured-card__badge {
    background: #e8f5e3;
    color: #2c5f2d;
  }

  .featured-card__title {
    font-size: 1.35rem;
    font-weight: 700;
    color: #1a2630;
    margin: 0 0 0.25rem;
    line-height: 1.3;
  }

  .featured-card--secondary .featured-card__title {
    font-size: 1.1rem;
  }

  .featured-card__title a {
    color: inherit;
    text-decoration: none;
    transition: color 0.2s;
  }

  .featured-card__title a:hover {
    color: #72bf44;
  }

  .featured-card__subtitle {
    font-size: 0.88rem;
    color: #6c757d;
    margin-bottom: 1.25rem;
    font-weight: 500;
  }

  .featured-card__list {
    list-style: none;
    padding: 0;
    margin: 0 0 1.5rem;
    flex: 1;
  }

  .featured-card__list li {
    padding: 0.45rem 0;
    color: #495057;
    font-size: 0.92rem;
    border-bottom: 1px solid #f1f3f4;
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    line-height: 1.45;
  }

  .featured-card__list li:last-child {
    border-bottom: none;
  }

  .featured-card__list li::before {
    content: '';
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #72bf44;
    margin-top: 0.42rem;
    flex-shrink: 0;
  }

  .featured-card__cta {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    background: #72bf44;
    color: #fff;
    font-weight: 600;
    font-size: 0.9rem;
    padding: 0.65rem 1.6rem;
    border-radius: 8px;
    text-decoration: none;
    transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
    align-self: flex-start;
    margin-top: auto;
  }

  .featured-card__cta:hover {
    background: #5a9e34;
    color: #fff;
    transform: translateY(-2px);
    box-shadow: 0 4px 14px rgba(114,191,68,0.38);
    text-decoration: none;
  }

  .featured-card__cta--secondary {
    margin-top: 0.75rem;
    background: #f39c12;
  }

  .featured-card__cta--secondary:hover {
    background: #d98200;
    box-shadow: 0 4px 14px rgba(243,156,18,0.38);
  }
</style>

EOFHTML

$stm3 = $dbh->prepare("select * from REVISTAS where REVISTA=$revi->{REVISTA} order by PAGINA");
$stm3->execute();

$guiaMes="Febrero 2026";
$guiaMes="February 2026" if ($idioma eq "en");
$guiaMes="Fevereiro 2026" if ($idioma eq "br");
$guiaCantPaginas=72;

my @revista_bullets;
while (my $notas=$stm3->fetchrow_hashref) {
    push @revista_bullets, qq(            <li><a href="maga.cgi?i=$idioma&amp;revista=$notas->{REVISTA}&amp;indice=$revista->{INDICE}&amp;paginas=$revista->{PAGINAS}&amp;pag=$notas->{PAGINA}" style="color:inherit;text-decoration:none;">$notas->{$idi}</a></li>);
}

$stm3 = $dbh->prepare("select * from REVISTAS where REVISTA=$revi->{GUIA} order by PAGINA");
$stm3->execute();

my @guia_bullets;
while (my $notas=$stm3->fetchrow_hashref) {
    push @guia_bullets, qq(            <li><a href="maga.cgi?revista=$revi->{GUIA}&amp;paginas=$guiaCantPaginas&amp;pag=$notas->{PAGINA}" target="_blank" style="color:inherit;text-decoration:none;">$notas->{$idi}</a></li>);
}

my $revista_bullets_html = join("\n", @revista_bullets);
my $guia_bullets_html    = join("\n", @guia_bullets);

print <<EOFHTML;
<section class="featured-publications">
  <div class="featured-container">
    <h2 class="featured-section-title">$seccion_titulo</h2>
    <div class="featured-grid">

      <!-- Revista VETAS (60%) -->
      <article class="featured-card featured-card--primary">
        <div class="featured-card__image-wrapper">
          <a href="maga.cgi?i=$idioma&amp;revista=$revi->{REVISTA}&amp;paginas=$revista->{PAGINAS}&amp;indice=$revista->{INDICE}&amp;pag=1">
            <img class="featured-card__image" src="revista/$revista->{REVISTA}/1g.jpg" alt="$vet N&deg;$revi->{REVISTA}">
          </a>
        </div>
        <div class="featured-card__body">
          <span class="featured-card__badge">Revista</span>
          <h3 class="featured-card__title">
            <a href="maga.cgi?i=$idioma&amp;revista=$revi->{REVISTA}&amp;paginas=$revista->{PAGINAS}&amp;indice=$revista->{INDICE}">$vet N&deg;$revi->{REVISTA}</a>
          </h3>
          <p class="featured-card__subtitle">$revi->{$mes}</p>
          <ul class="featured-card__list">
$revista_bullets_html
          </ul>
          <a href="maga.cgi?i=$idioma&amp;revista=$revi->{REVISTA}&amp;paginas=$revista->{PAGINAS}&amp;indice=$revista->{INDICE}&amp;pag=1" class="featured-card__cta">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M6.79 5.093A.5.5 0 0 0 6 5.5v5a.5.5 0 0 0 .79.407l3.5-2.5a.5.5 0 0 0 0-.814l-3.5-2.5z"/><path d="M0 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V4zm15 0a1 1 0 0 0-1-1H2a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V4z"/></svg>
            $cta_revista
          </a>
          <a href="revistasanteriores.cgi?i=$idioma" class="featured-card__cta featured-card__cta--secondary">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M5 8.5A3.5 3.5 0 1 1 8.5 12H5a.5.5 0 0 1 0-1h3.5A2.5 2.5 0 1 0 6 8.5V9a.5.5 0 0 1-1 0v-.5z"/><path d="M4 1.5A1.5 1.5 0 0 1 5.5 0h5A1.5 1.5 0 0 1 12 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 14.5v-13zM5.5 1a.5.5 0 0 0-.5.5v13a.5.5 0 0 0 .5.5h5a.5.5 0 0 0 .5-.5v-13a.5.5 0 0 0-.5-.5h-5z"/></svg>
            $edi
          </a>
        </div>
      </article>

      <!-- Guía Maderera (40%) -->
      <article class="featured-card featured-card--secondary">
        <div class="featured-card__image-wrapper">
          <a href="maga.cgi?revista=$revi->{GUIA}&amp;paginas=$guiaCantPaginas" target="_blank">
            <img class="featured-card__image" src="revista/$revi->{GUIA}/1g.jpg" alt="$guia">
          </a>
        </div>
        <div class="featured-card__body">
          <span class="featured-card__badge">Gu&iacute;a</span>
          <h3 class="featured-card__title">
            <a href="maga.cgi?revista=$revi->{GUIA}&amp;paginas=$guiaCantPaginas" target="_blank">$guia 2026</a>
          </h3>
          <p class="featured-card__subtitle">$guiaMes</p>
          <ul class="featured-card__list">
$guia_bullets_html
          </ul>
          <a href="maga.cgi?revista=$revi->{GUIA}&amp;paginas=$guiaCantPaginas" target="_blank" class="featured-card__cta">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M1.5 1.5A.5.5 0 0 1 2 1h12a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-.128.334L10 8.692V13.5a.5.5 0 0 1-.342.474l-3 1A.5.5 0 0 1 6 14.5V8.692L1.628 3.834A.5.5 0 0 1 1.5 3.5v-2z"/></svg>
            $cta_guia
          </a>
        </div>
      </article>

    </div>
  </div>
</section>
EOFHTML

# Random freshness: randomly show products carousel or first news row first on each load
my $show_products_first = int(rand(2));

# Capture products carousel HTML into a variable (uses return-based function, no STDOUT redirect)
my $products_html = ProductosDestacados::mostrar_carousel_html($dbh, $idioma);

# Pre-fetch first 3 news and build their HTML into a variable
$stm = $dbh->prepare("select  * from NOTAS where PUBLICADA=0 and ESPECIAL=0 and NOESP=0  and SLIDER=0  and HOMEPAGE=0 ORDER BY FECHANOT desc,ID desc limit 0,9");
$stm->execute();

my $first_news_html = qq(\n<div class="container container-spacing">\n  <div class="row">\n    <div class="col-md-12">\n      <h3 class="section-title">$notitit</h3>\n    </div>\n  </div>\n  <div class="row">\n);

$cont=0;
while ($cont<3)
{
    $noticias=$stm->fetchrow_hashref;
    $t=$tm;
    $c=$cm;
    $t="TITULO" if ($noticias->{$t} eq "");
    $c="COPETE" if ($noticias->{$c} eq "");
    $cont++;
    $stm3 = $dbh->prepare("select  * from NOTAS_FOTOS where ID_NOTAS=$noticias->{ID} and SLIDER=0");
    $stm3->execute();
    $fot="https://www.vetas.com/notas/fotos/$noticias->{'ID'}_1.jpg";
    if ($foto=$stm3->fetchrow_hashref)
    {
        $fot="https://www.vetas.com/notas/fotos/$noticias->{ID}_$foto->{ID}_$foto->{FOTO}";
    }
    $first_news_html .= qq(
          <div class="col-md-4 mb-4">
            <div class="modern-card">
              <a href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}">
                <img class="card-img-top" src="$fot" alt="$noticias->{$t}">
              </a>
              <div class="card-body">
                <h2>$noticias->{$t}</h2>
                <p>$noticias->{$c}</p>
                <a class="btn-modern" href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}" role="button">$leer &raquo;</a>
              </div>
            </div>
          </div>
    );
}

$first_news_html .= qq(\n  </div>\n</div>\n);

# Output in random order
if ($show_products_first) {
    print $products_html;
    print $first_news_html;
} else {
    print $first_news_html;
    print $products_html;
}

print <<EOFHTML;

<div class="banner-section">
  <div class="container">
    <div class="row justify-content-center">
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;      
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;      
      </div>
    </div>
  </div>
</div>

<div class="container container-spacing">
  <div class="row">
EOFHTML
$cont=0;

while ($cont<2)
		{
      $noticias=$stm->fetchrow_hashref;
	$t=$tm;
	$c=$cm;
	$t="TITULO" if ($noticias->{$t} eq "");
	$c="COPETE" if ($noticias->{$c} eq "");
		$cont++;
		$stm3 = $dbh->prepare("select  * from NOTAS_FOTOS where ID_NOTAS=$noticias->{ID} and SLIDER=0");
		$stm3->execute();
        $fot="https://www.vetas.com/notas/fotos/$noticias->{'ID'}_1.jpg";
        if ($foto=$stm3->fetchrow_hashref)
          {
          $fot="https://www.vetas.com/notas/fotos/$noticias->{ID}_$foto->{ID}_$foto->{FOTO}";
          }

          print qq(
          <div class="col-md-4 mb-4">
            <div class="modern-card">
              <a href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}">
                <img class="card-img-top" src="$fot" alt="$noticias->{$t}">
              </a>
              <div class="card-body">
                <h2>$noticias->{$t}</h2>
                <p>$noticias->{$c}</p>
                <a class="btn-modern" href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}" role="button">$leer &raquo;</a>
              </div>
            </div>
          </div>
          );
      }

print <<EOFHTML;
          
          <div class="col-md-4 mb-4">
            <div class="events-widget">
              <h3 class="section-title">$fertxt</h3>
EOFHTML
$stm32 = $dbh->prepare("SELECT * FROM `FERIAS` WHERE FIN >NOW() order by INICIO limit 0,6");
$stm32->execute();
while ($feria=$stm32->fetchrow_hashref)
  {

print qq(
          <div class="event-item">
            <a href="https://$feria->{SITE}" target="_blank" class="event-link">$feria->{NOMBRE}</a>
            <div class="event-date">$feria->{PAIS} - $feria->{INICIO}/$feria->{FIN}</div>
          </div>
          );

  }

print qq(
              <a href="ferias.cgi?i=$idioma" class="btn-modern mt-3 d-block text-center">$vermasferias</a>
          );

    
 print <<EOFHTML;    
            </div>     
          </div>
  </div>
</div>
<div class="banner-section">
  <div class="container">
    <div class="row justify-content-center">
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;      
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;      
      </div>
    </div>
  </div>
</div>

<div class="container container-spacing">
  <div class="row">
EOFHTML

$noticias=$stm->fetchrow_hashref;
	$t=$tm;
	$c=$cm;
	$t="TITULO" if ($noticias->{$t} eq "");
	$c="COPETE" if ($noticias->{$c} eq "");
    $stm3 = $dbh->prepare("select  * from NOTAS_FOTOS where ID_NOTAS=$noticias->{ID} and SLIDER=0");
    $stm3->execute();
        $fot="https://www.vetas.com/notas/fotos/$noticias->{'ID'}_1.jpg";
        if ($foto=$stm3->fetchrow_hashref)
          {
          $fot="https://www.vetas.com/notas/fotos/$noticias->{ID}_$foto->{ID}_$foto->{FOTO}";
          }

          print qq(
          <div class="col-md-4 mb-4">
            <div class="modern-card">
              <a href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}">
                <img class="card-img-top" src="$fot" alt="$noticias->{$t}">
              </a>
              <div class="card-body">
                <h2>$noticias->{$t}</h2>
                <p>$noticias->{$c}</p>
                <a class="btn-modern" href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}" role="button">$leer &raquo;</a>
              </div>
            </div>
          </div>
          );

$stm5 = $dbh->prepare("select  * from ORDEN as O, FOTOS AS F where O.REVISTA=$avisorevista and F.CLIENTE=O.ID_CLIENTE and F.REVISTA=$avisorevista and (F.FORMATO='PAGINA' or F.FORMATO='CUARTO') order by RAND()");
$stm5->execute();
$aviso=$stm5->fetchrow_hashref;
$fot="https://www.vetas.com/clientes/fotos/".$aviso->{ARCHIVO};
print <<EOFHTML;         
           <div class="col-md-4 mb-4">
              <a href="empresa.cgi?cliente=$aviso->{ID_CLIENTE}&i=$idioma&c=AVISO_CLICKS">
                <img class="imgaviso" src="$fot" width="100%" alt="Anuncio">
              </a>
          </div>
EOFHTML

$noticias=$stm->fetchrow_hashref;
	$t=$tm;
	$c=$cm;
	$t="TITULO" if ($noticias->{$t} eq "");
	$c="COPETE" if ($noticias->{$c} eq "");
    $stm3 = $dbh->prepare("select  * from NOTAS_FOTOS where ID_NOTAS=$noticias->{ID} and SLIDER=0");
    $stm3->execute();
        $fot="https://www.vetas.com/notas/fotos/$noticias->{'ID'}_1.jpg";
        if ($foto=$stm3->fetchrow_hashref)
          {
          $fot="https://www.vetas.com/notas/fotos/$noticias->{ID}_$foto->{ID}_$foto->{FOTO}";
          }

          print qq(
          <div class="col-md-4 mb-4">
            <div class="modern-card">
              <a href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}">
                <img class="card-img-top" src="$fot" alt="$noticias->{$t}">
              </a>
              <div class="card-body">
                <h2>$noticias->{$t}</h2>
                <p>$noticias->{$c}</p>
                <a class="btn-modern" href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}" role="button">$leer &raquo;</a>
              </div>
            </div>
          </div>
          );

print <<EOFHTML; 
  </div>
</div>
<div class="banner-section">
  <div class="container">
    <div class="row justify-content-center">
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       #&banne(174);
print <<EOFHTML;
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       #&banne(174);

print <<EOFHTML;      
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       #&banne(174);

$stm40 = $dbh->prepare("select * from USUARIOS as U, VIDEOS AS V where U.ID=V.CLIENTE and (U.ACTIVO_REVISTA!=0  or U.ACTIVO_GUIA!=0 or U.ACTIVO=1) and V.TIPO=0 order by RAND()"); 


$stm40->execute();
$video1=$stm40->fetchrow_hashref;
$video2=$stm40->fetchrow_hashref;
    


print <<EOFHTML;      
    </div>
  </div>
</div>

<div class="container container-spacing">
  <div class="row">
    <div class="col-md-12">
      <h3 class="section-title">Videos</h3>
    </div>
  </div>
  <div class="row">
    <div class="col-md-4 mb-4">
      <div class="video-card">
        <div class="embed-responsive embed-responsive-16by9">
          <iframe class="embed-responsive-item" src="https://www.youtube.com/embed/$video1->{VIDEO}?rel=0" allowfullscreen></iframe>
        </div>
        <p><strong>$video1->{$ivideo}</strong></p>
        <p style="padding: 0 1rem 1rem;"><a class="btn-modern" href="empresa.cgi?cliente=$video1->{CLIENTE}&i=$idioma&c=VIDEO_CLICKS" role="button">$verempresa &raquo;</a></p>
      </div>
    </div>
    <div class="col-md-4 mb-4">
      <div class="video-card">
        <div class="embed-responsive embed-responsive-16by9">
          <iframe class="embed-responsive-item" src="https://www.youtube.com/embed/$video2->{VIDEO}?rel=0" allowfullscreen></iframe>
        </div>
        <p><strong>$video2->{$ivideo}</strong></p>
        <p style="padding: 0 1rem 1rem;"><a class="btn-modern" href="empresa.cgi?cliente=$video2->{CLIENTE}&i=$idioma&c=VIDEO_CLICKS" role="button">$verempresa &raquo;</a></p>
      </div>
    </div>
EOFHTML
$stm5 = $dbh->prepare("select  * from ORDEN as O, FOTOS AS F where O.REVISTA=$avisorevista and F.CLIENTE=O.ID_CLIENTE and F.REVISTA=$avisorevista and (F.FORMATO='OCTAVO' or F.FORMATO='MEDIA') order by RAND()");
$stm5->execute();
$aviso=$stm5->fetchrow_hashref;
$fot="https://www.vetas.com/clientes/fotos/".$aviso->{ARCHIVO};
print <<EOFHTML;         
    <div class="col-md-4 mb-4">
        <a href="empresa.cgi?cliente=$aviso->{ID_CLIENTE}&i=$idioma&c=AVISO_CLICKS">
          <img class="imgaviso" src="$fot" width="100%" alt="Anuncio">
        </a>
    </div>
  </div>
</div>
<div class="banner-section">
  <div class="container">
    <div class="row justify-content-center">
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;      
      </div>
      <div class="col-md-4 col-sm-6 mb-3">
EOFHTML
       &banne(174, $dbh, $revi, $idioma);
print <<EOFHTML;      
      </div>
    </div>
  </div>
</div>

EOFHTML

# Incluir la sección de suscripción según el idioma
if ($idioma eq "es") {
    open SUSCRIPCION, "components/seccion-suscripcion.html" or warn "No se pudo abrir seccion-suscripcion.html: $!";
    while (<SUSCRIPCION>) {
        print $_;
    }
    close SUSCRIPCION;
}
elsif ($idioma eq "en") {
    open SUSCRIPCION, "components/seccion-suscripcion-en.html" or warn "No se pudo abrir seccion-suscripcion-en.html: $!";
    while (<SUSCRIPCION>) {
        print $_;
    }
    close SUSCRIPCION;
}
elsif ($idioma eq "br") {
    open SUSCRIPCION, "components/seccion-suscripcion-br.html" or warn "No se pudo abrir seccion-suscripcion-br.html: $!";
    while (<SUSCRIPCION>) {
        print $_;
    }
    close SUSCRIPCION;
}

print <<EOFHTML;
</main>

EOFHTML

open FOOTER;
while (<FOOTER>) 
	{
	$linea = $_;
	print "$linea";
	}




$dbh->disconnect;