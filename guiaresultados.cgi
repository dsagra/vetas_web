#!/usr/bin/perl
use cPanelUserConfig;
use DBI;
use Entrada;
&Entrada;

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

$idioma="es";
$idioma=$formulario{i} if ($formulario{i} eq "br" or $formulario{i} eq "en" );
$MENU="menu.html";
$MENU="menu_en.html" if ($idioma eq "en") ;
$MENU="menu_br.html" if ($idioma eq "br") ;
if ($idioma eq "es")
  {
  $volver="$envi";
  $volver2="$envi";
  $volver=~s/i=es/i=en/;
  $volver2=~s/i=es/i=br/;
  $titulo="Guía Internacional de la Industria Maderera";
  $subtitulo="Equipos, Herrajes, Herramientas, Materiales, Maderas y Máquinas";
  $subtitulo2="Busque los datos (teléfono, fax, e-mail, dirección) de proveedores de productos o servicios.";
  $rub="RUBRO_ES";
  $verempresa="Ver empresa";
  $filtrar="Filtrar por";
  $idescript="DESCRIPT";
$des="DESCRIPT";
  }
if ($idioma eq "en")
  {
  $volver="$envi";
  $volver2="$envi";
  $volver=~s/i=en/i=es/;
  $volver2=~s/i=en/i=br/;
  $idescript="DESCRIPT_EN";
    $titulo="International Wood Industry Directory";
  $subtitulo="Equipments, Hardware, machinery, Materials, Tooling and Woods";
  $subtitulo2="Use our search engine to find a company or product in the directory.";
  $rub="RUBRO_EN";
  $verempresa="View company";
  $filtrar="Filter by";
$des="DESCRIPT_EN";
  }
if ($idioma eq "br")
  {
  $volver="$envi";
  $volver2="$envi";
  $volver=~s/i=br/i=es/;
  $volver2=~s/i=br/i=en/;
    $titulo="Cadastro Internacional da Industria Madeireira";
  $subtitulo="Equipas, Herrajes, Ferramentas, Materiais, Madeiras e Maquinas";
  $subtitulo2="Procure os dados (telefono, fax, e-mail, direccion) de provedores de produtos ou serviços.";
  $rub="RUBRO_BR";
  $idescript="DESCRIPT_BR";
  $verempresa="Ver empresa";
  $filtrar="Filtrar por";
$des="DESCRIPT_BR";
  }


$FOOTER="footer.html";

require "menu.cgi";
&menu($MENU);



print <<EOFHTML;
 <main role="main" class="bg-negro">
        <div class="container">
          <h2 class="text-center text-guia"><b>$titulo</b></h2>
                    <h4 class="text-center text-guia">$subtitulo</h4>
          <p class="text-center text-white">$subtitulo2</p>
        </div>
        <div class="container bg-gray">
        <!-- Example row of columns -->
        <div class="row">
          <div class="col-md-12">
          <p>
 <div class="dropdown" >
    <button class="btn btn-primary dropdown-toggle text-wrap" type="button" data-toggle="dropdown">$filtrar...
    <span class="caret"></span></button>
    <ul class="dropdown-menu">
    
EOFHTML
$letra="";

$stm = $dbh->prepare("select *, R.ID as IDRUBRO, count(*) as cont  from RUBROS_NUEVO as R, CLIRUB as C, USUARIOS as U where R.CODIGO like '$formulario{COD}\%' and R.ID=C.RUBRO and C.CLIENTE=U.ID and (U.ACTIVO_REVISTA!=0  or U.ACTIVO_GUIA=$revi->{GUIA} or U.ACTIVO='1') group by R.ID ORDER BY R.CODIGO,R.$rub"); 
  $stm->execute();
  while ($ru=$stm->fetchrow_hashref)
    {


      print qq(<li><a class="text-wrap " href="guiaresultados.cgi?COD=$formulario{COD}&r=$formulario{r}&i=$idioma&producto=$ru->{$rub}\">$ru->{$rub} ($ru->{cont})</a></li>);
#    print "<a class=\"text-white\" href=\"guiaresultados.cgi?COD=$formulario{COD}&r=$formulario{r}&i=$idioma&producto=$ru->{$rub}\">$ru->{$rub} ($ru->{cont})<\/a><br>\n"; 
    $letra = $letra. " or " if ($letra) ne "";
    $letra=$letra." BUSCADOR like '%.".$ru->{$rub}.".%'";
    }
  
  

  print qq(
</div> </div></div> <div class="row">
    <div class="col-md-12 bg-gray">
    <div class="container">
    <p>

);

  
  $letra="BUSCADOR like  '%.".$formulario{producto}.".%'" if ($formulario{producto});
$txt="SELECT *, MATCH (BUSCADOR) AGAINST ('$formulario{r}') as puntuacion FROM  USUARIOS WHERE (ACTIVO_REVISTA!=0 or ACTIVO_GUIA=$revi->{GUIA} or ACTIVO=1) and (".$letra.") order by puntuacion desc";
$txt="SELECT *, MATCH (BUSCADOR) AGAINST ('$formulario{producto}') as puntuacion FROM  USUARIOS WHERE (ACTIVO_REVISTA!=0 or  ACTIVO_GUIA=$revi->{GUIA} or ACTIVO=1) and (".$letra.") order by puntuacion desc" if ($formulario{producto});

$stm = $dbh->prepare("$txt"); 
  $stm->execute();
  while ($cli=$stm->fetchrow_hashref)
    {
      $stm40=$dbh->prepare("SELECT *, F.ID as fot FROM FOTOS AS F, RUBROS_NUEVO AS R WHERE F.CLIENTE=$cli->{ID} and R.RUBRO_ES='$formulario{producto}' and F.RUBRO=R.ID and F.REVISTA=0 and F.DESCRIPT not like 'VETAS%'"); 
       $stm40->execute();

      print qq(
<div class="row shadow p-3 mb-2 bg-white rounded align-items-center">
<div class="col-md-3">
);
$tama="col-md-7";
if ($fot=$stm40->fetchrow_hashref and $cli->{NOPUBLICARUBRO}==0)
  {
    print qq(

  <img class="card-img-top" src="https://www.vetas.com/clientes/fotos/$fot->{fot}.jpg" alt="Card image cap">
  
  );
    $tama="col-md-7";
  }
else{
	$stm41=$dbh->prepare("SELECT *, F.ID as fot FROM FOTOS AS F WHERE F.CLIENTE=$cli->{ID} and FOTODEFECTO=1"); 
    $stm41->execute();
    if ($foti=$stm41->fetchrow_hashref and $cli->{NOPUBLICARUBRO}==0)
  {
    print qq(

  <img class="card-img-top" src="https://www.vetas.com/clientes/fotos/$foti->{fot}.jpg" alt="Card image cap">
  
  );
    $tama="col-md-7";
}
}

  print qq(

  <a href="empresa.cgi?cliente=$cli->{ID}&i=$idioma&c=GUIA_CLICKS&utm_source=web&utm_medium=guia&utm_campaign=$cli->{EMPRESA}" ><img class="card-img-top" src="https://www.vetas.com/clientes/logos/$cli->{ID}.jpg" alt="Card image cap"></a>
  </div>
  <div class="$tama">
<b>  <a href="empresa.cgi?cliente=$cli->{ID}&i=$idioma&c=GUIA_CLICKS&utm_source=web&utm_medium=guia&utm_campaign=$cli->{EMPRESA}" >$cli->{EMPRESA}</a></b><br>
);
if ($cli->{NOPUBLICARUBRO}==0)
{
print qq($formulario{r});
print qq( - $formulario{producto}) if ( $formulario{producto} ne"");
print qq( - $fot->{$des})  if ($fot->{$des} ne "");
print qq( <br>$cli->{$idescript})   if ($fot->{$des} eq "");
}

print qq(
  </div>
  <div class="col-md-2">
  <a href="empresa.cgi?cliente=$cli->{ID}&i=$idioma&c=GUIA_CLICKS&utm_source=web&utm_medium=guia&utm_campaign=$cli->{EMPRESA}" class="btn btn-primary">$verempresa >></a>
  </div>
</div>);
    }

  print qq(
    </div>
    </div>);



        

print <<EOFHTML;    
</div>
      </div>
      </div> <!-- /container -->

    </main>
EOFHTML

open FOOTER;
while (<FOOTER>) 
	{
	$linea = $_;
	print "$linea";
	}

$dbh->disconnect;
