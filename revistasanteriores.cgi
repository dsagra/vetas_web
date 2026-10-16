#!/usr/bin/perl
use cPanelUserConfig;
use DBI;
use Entrada;
&Entrada;

use ConectarDB;
$dbh = ConectarDB->connectWeb();

sub fecha_revista_calculada {
  my ($numero_revista, $idioma) = @_;

  my @meses_es = ("Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre");
  my @meses_en = ("January","February","March","April","May","June","July","August","September","October","November","December");
  my @meses_br = ("Janeiro","Fevereiro","Mar&ccedil;o","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro");

  my $revista_base = 526;
  my $mes_base = 5;
  my $anio_base = 2026;

  my $diferencia = $numero_revista - $revista_base;
  my $mes_total = ($anio_base * 12) + ($mes_base - 1) + $diferencia;

  my $anio = int($mes_total / 12);
  my $mes_index = $mes_total % 12;

  if ($idioma eq "en") {
    return $meses_en[$mes_index] . " " . $anio;
  }
  elsif ($idioma eq "br") {
    return $meses_br[$mes_index] . " " . $anio;
  }
  else {
    return $meses_es[$mes_index] . " " . $anio;
  }
}

sub anio_revista_calculado {
  my ($numero_revista) = @_;

  my $revista_base = 526;
  my $mes_base = 5;
  my $anio_base = 2026;

  my $diferencia = $numero_revista - $revista_base;
  my $mes_total = ($anio_base * 12) + ($mes_base - 1) + $diferencia;

  return int($mes_total / 12);
}

sub obtener_anio_desde_fecha {
  my ($fecha) = @_;
  if ($fecha && $fecha =~ /(\d{4})/) {
    return $1;
  }
  return "";
}

$stm2 = $dbh->prepare("select * from CONFIG where ID=1");
$stm2->execute();
$revi = $stm2->fetchrow_hashref;

$stm2 = $dbh->prepare("select * from REVISTAS_CONFIG where REVISTA=$revi->{REVISTA}");
$stm2->execute();
$revista = $stm2->fetchrow_hashref;

$stm2 = $dbh->prepare("select * from REVISTAS_CONFIG where REVISTA=$revi->{MUEBLE}");
$stm2->execute();
$mueble = $stm2->fetchrow_hashref;

$envi = "$ENV{REQUEST_URI}";
if ($envi =~ m/i=/) {
}
else {
  if ($envi =~ m/\?/) {
    $envi = $envi . "&i=es";
  }
  else {
    $envi = $envi . "?i=es";
  }
}

$idioma = "es";
$idioma = $formulario{i} if ($formulario{i} eq "br" or $formulario{i} eq "en");

$MENU = "menu.html";
$MENU = "menu_en.html" if ($idioma eq "en");
$MENU = "menu_br.html" if ($idioma eq "br");

if ($idioma eq "es") {
  $volver = "$envi";
  $volver2 = "$envi";
  $volver =~ s/i=es/i=en/;
  $volver2 =~ s/i=es/i=br/;
  $sp = "SP";
  $rev = "Revista VETAS";
  $mes = "MES";
}

if ($idioma eq "en") {
  $volver = "$envi";
  $volver2 = "$envi";
  $volver =~ s/i=en/i=es/;
  $volver2 =~ s/i=en/i=br/;
  $sp = "EN";
  $rev = "VETAS Magazine";
  $mes = "MES_EN";
}

if ($idioma eq "br") {
  $volver = "$envi";
  $volver2 = "$envi";
  $volver =~ s/i=br/i=es/;
  $volver2 =~ s/i=br/i=en/;
  $sp = "BR";
  $rev = "Revista VETAS";
  $mes = "MES_BR";
}

$FOOTER = "footer.html";

require "menu.cgi";
&menu($MENU);

$por_pagina = 20;
$pagina = int($formulario{p} || 1);
$pagina = 1 if ($pagina < 1);

$filtro_anio = $formulario{anio} || "";
$filtro_desde = $formulario{desde} || "";
$filtro_hasta = $formulario{hasta} || "";
$filtro_buscar = $formulario{buscar} || "";

$filtro_anio =~ s/[^0-9]//g;
$filtro_desde =~ s/[^0-9]//g;
$filtro_hasta =~ s/[^0-9]//g;

my @where = ();
my @params = ();

if ($filtro_desde ne "") {
  push @where, "REVISTA >= ?";
  push @params, $filtro_desde;
}

if ($filtro_hasta ne "") {
  push @where, "REVISTA <= ?";
  push @params, $filtro_hasta;
}

if ($filtro_buscar ne "") {
  push @where, "REVISTA in (select distinct REVISTA from REVISTAS where $sp like ?)";
  push @params, "%" . $filtro_buscar . "%";
}

$where_sql = "";
if (@where) {
  $where_sql = " where " . join(" and ", @where);
}

$sql = "select * from REVISTAS_CONFIG $where_sql order by REVISTA desc";
$stm2 = $dbh->prepare($sql);
$stm2->execute(@params);

@revistas_filtradas = ();

while ($revista = $stm2->fetchrow_hashref) {
  $fecha_mostrar = $revista->{$mes};

  if ((!$fecha_mostrar || $fecha_mostrar eq "") && $revista->{REVISTA} >= 100) {
    $fecha_mostrar = fecha_revista_calculada($revista->{REVISTA}, $idioma);
  }

  $anio_mostrar = obtener_anio_desde_fecha($fecha_mostrar);

  if ((!$anio_mostrar || $anio_mostrar eq "") && $revista->{REVISTA} >= 100) {
    $anio_mostrar = anio_revista_calculado($revista->{REVISTA});
  }

  if ($filtro_anio ne "" && $anio_mostrar ne $filtro_anio) {
    next;
  }

  $revista->{FECHA_MOSTRAR} = $fecha_mostrar;
  push @revistas_filtradas, $revista;
}

$total_revistas = scalar @revistas_filtradas;
$total_paginas = int(($total_revistas + $por_pagina - 1) / $por_pagina);
$total_paginas = 1 if ($total_paginas < 1);

if ($pagina > $total_paginas) {
  $pagina = $total_paginas;
}

$offset = ($pagina - 1) * $por_pagina;

$query_filtros = "i=$idioma";
$query_filtros .= "&anio=$filtro_anio" if ($filtro_anio ne "");
$query_filtros .= "&desde=$filtro_desde" if ($filtro_desde ne "");
$query_filtros .= "&hasta=$filtro_hasta" if ($filtro_hasta ne "");
$query_filtros .= "&buscar=$filtro_buscar" if ($filtro_buscar ne "");

print <<EOFHTML;

<style>
.container.mt-4 {
  margin-top: 1.5rem !important;
}

.display-4 {
  font-size: 3.5rem;
  font-weight: 300;
  line-height: 1.2;
}

.lead {
  font-size: 1.25rem;
  font-weight: 300;
}

.text-muted {
  color: #6c757d !important;
}

.revistas-header {
  margin-bottom: 2rem;
}

.filtros-revistas {
  background: #f8f9fa;
  border-radius: 15px;
  padding: 1.5rem;
  margin-bottom: 2rem;
  box-shadow: 0 4px 15px rgba(0,0,0,0.06);
}

.filtros-revistas label {
  font-weight: bold;
  color: #2c3e50;
  font-size: 0.9rem;
}

.filtros-revistas .form-control {
  margin-bottom: 1rem;
}

.btn-vetas {
  background: #72bf44;
  border-color: #72bf44;
  color: white;
}

.btn-vetas:hover {
  background: #5fa638;
  border-color: #5fa638;
  color: white;
}

.revista-card {
  transition: all 0.3s ease;
  border: none;
  border-radius: 15px;
  overflow: hidden;
  box-shadow: 0 4px 15px rgba(0,0,0,0.08);
  background: white;
  height: 100%;
}

.revista-card:hover {
  transform: translateY(-8px);
  box-shadow: 0 12px 30px rgba(0,0,0,0.15);
}

.revista-card .card-body {
  padding: 1.5rem;
}

.revista-card h4 {
  color: #2c3e50;
  font-weight: bold;
  margin-bottom: 0.75rem;
  font-size: 1.4rem;
}

.revista-card h4 a {
  color: #2c3e50;
  text-decoration: none;
  transition: color 0.3s ease;
}

.revista-card h4 a:hover {
  color: #72bf44;
}

.fecha-revista {
  color: #6c757d;
  font-size: 0.95rem;
  font-weight: 500;
  margin-bottom: 1rem;
  display: flex;
  align-items: center;
}

.fecha-revista::before {
  content: "\\1F4C5";
  margin-right: 0.5rem;
}

.revista-notas {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.titvetas {
  text-decoration: none;
  font-size: 0.9rem;
  color: #495057;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  padding: 0.4rem 0.6rem;
  border-radius: 8px;
  background: #f8f9fa;
}

.titvetas:hover {
  text-decoration: none;
  color: #72bf44;
  background: #e8f5e9;
  padding-left: 1rem;
  transform: translateX(4px);
}

.titvetas .glyphicon {
  margin-right: 0.5rem;
  color: #72bf44;
}

.revista-cover {
  position: relative;
  overflow: hidden;
  border-radius: 10px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  transition: transform 0.3s ease;
  flex-shrink: 0;
}

.revista-card:hover .revista-cover {
  transform: scale(1.05);
}

.revista-cover img {
  width: 100px;
  height: 140px;
  display: block;
  object-fit: cover;
}

.revista-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(500px, 1fr));
  gap: 2rem;
  margin-bottom: 2rem;
}

.pagination {
  margin: 2rem 0;
}

.pagination .page-link {
  color: #72bf44;
}

.pagination .active .page-link {
  background-color: #72bf44;
  border-color: #72bf44;
  color: white;
}

.sin-resultados {
  text-align: center;
  padding: 3rem;
  color: #6c757d;
  background: #f8f9fa;
  border-radius: 15px;
}

@media (max-width: 768px) {
  .revista-grid {
    grid-template-columns: 1fr;
  }

  .display-4 {
    font-size: 2.5rem;
  }

  .revista-cover img {
    width: 80px;
    height: 112px;
  }
}
</style>

<main role="main">
  <div class="container mt-4">

    <div class="row mb-4">
      <div class="col-md-12 text-center revistas-header">
        <h1 class="display-4">Ediciones Anteriores</h1>
        <p class="lead text-muted">Explora nuestra colecci&oacute;n de revistas VETAS</p>
      </div>
    </div>

    <form method="get" action="revistasanteriores.cgi" class="filtros-revistas">
      <input type="hidden" name="i" value="$idioma">

      <div class="row">
        <div class="col-md-3">
          <label>A&ntilde;o</label>
          <input type="text" name="anio" class="form-control" value="$filtro_anio" placeholder="Ej: 2026">
        </div>

        <div class="col-md-2">
          <label>Desde N&deg;</label>
          <input type="text" name="desde" class="form-control" value="$filtro_desde" placeholder="Ej: 500">
        </div>

        <div class="col-md-2">
          <label>Hasta N&deg;</label>
          <input type="text" name="hasta" class="form-control" value="$filtro_hasta" placeholder="Ej: 526">
        </div>

        <div class="col-md-3">
          <label>Buscar nota</label>
          <input type="text" name="buscar" class="form-control" value="$filtro_buscar" placeholder="T&iacute;tulo de nota">
        </div>

        <div class="col-md-2">
          <label>&nbsp;</label>
          <button type="submit" class="btn btn-vetas btn-block">Filtrar</button>
        </div>
      </div>

      <div class="text-right">
        <a href="revistasanteriores.cgi?i=$idioma" class="btn btn-link">Limpiar filtros</a>
      </div>
    </form>

EOFHTML

if ($total_revistas == 0) {
  print <<EOFHTML;
    <div class="sin-resultados">
      <h3>No se encontraron revistas</h3>
      <p>Prob&aacute; cambiando los filtros de b&uacute;squeda.</p>
    </div>
EOFHTML
}
else {
  print <<EOFHTML;
    <div class="revista-grid">
EOFHTML

  for ($idx = $offset; $idx < $offset + $por_pagina && $idx < $total_revistas; $idx++) {
    $revista = $revistas_filtradas[$idx];
    $fecha_mostrar = $revista->{FECHA_MOSTRAR};

print <<EOFHTML;
      <div class="col">
        <div class="revista-card">
          <div class="d-flex flex-column flex-md-row h-100">
            <div class="card-body d-flex flex-column justify-content-between flex-grow-1">
              <div>
                <h4>
                  <a href="maga.cgi?revista=$revista->{REVISTA}&paginas=$revista->{PAGINAS}&i=$idioma">$rev N&deg; $revista->{REVISTA}</a>
                </h4>
EOFHTML

    if ($fecha_mostrar && $fecha_mostrar ne "") {
      print qq(<div class="fecha-revista">$fecha_mostrar</div>);
    }

print <<EOFHTML;
                <div class="revista-notas">
EOFHTML

    $stm3 = $dbh->prepare("select * from REVISTAS where REVISTA=? order by PAGINA");
    $stm3->execute($revista->{REVISTA});

    while ($notas = $stm3->fetchrow_hashref) {
      print qq(<a href="maga.cgi?revista=$notas->{REVISTA}&paginas=$revista->{PAGINAS}&pag=$notas->{PAGINA}&i=$idioma" class="titvetas"><span class="glyphicon glyphicon-star" aria-hidden="true"></span> $notas->{$sp}</a>);
    }

print <<EOFHTML;
                </div>
              </div>
            </div>

            <div class="revista-cover align-self-center m-3">
              <a href="maga.cgi?revista=$revista->{REVISTA}&paginas=$revista->{PAGINAS}&i=$idioma">
                <img src="revista/$revista->{REVISTA}/1g.jpg" alt="Revista VETAS N°$revista->{REVISTA}">
              </a>
            </div>

          </div>
        </div>
      </div>
EOFHTML

  }

  print <<EOFHTML;
    </div>
EOFHTML

  if ($total_paginas > 1) {
    print qq(<nav class="text-center" aria-label="Paginacion revistas">);
    print qq(<ul class="pagination justify-content-center">);

    if ($pagina > 1) {
      $prev = $pagina - 1;
      print qq(<li class="page-item"><a class="page-link" href="revistasanteriores.cgi?$query_filtros&p=$prev">Anterior</a></li>);
    }

    for ($p = 1; $p <= $total_paginas; $p++) {
      $active = ($p == $pagina) ? " active" : "";
      print qq(<li class="page-item$active"><a class="page-link" href="revistasanteriores.cgi?$query_filtros&p=$p">$p</a></li>);
    }

    if ($pagina < $total_paginas) {
      $next = $pagina + 1;
      print qq(<li class="page-item"><a class="page-link" href="revistasanteriores.cgi?$query_filtros&p=$next">Siguiente</a></li>);
    }

    print qq(</ul>);
    print qq(</nav>);
  }
}

print <<EOFHTML;

  </div>
</main>

EOFHTML

open FOOTER;
while (<FOOTER>) {
  $linea = $_;
  print "$linea";
}