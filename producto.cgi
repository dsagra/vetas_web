#!/usr/bin/perl
use cPanelUserConfig;
use CGI::Carp qw/fatalsToBrowser/;
use DBI;
use Entrada;
&Entrada;
use ConectarDB;
$dbh=ConectarDB->connectWeb();



$idioma="es";
$idioma=$formulario{i} if ($formulario{i} eq "br" or $formulario{i} eq "en" );
$MENU="menu.html";
$MENU="menu_en.html" if ($idioma eq "en") ;
$MENU="menu_br.html" if ($idioma eq "br") ;
if ($idioma eq "es")
  {
$videoproducto="Ver catalogo";
$descidioma="DESCRIPT";
  $MENU="menu.html";
  $idi="SP";
  $irubro="RUBRO_ES";
  $idescript="DESCRIPT";
  $prodtxt="Productos";
  $desc="DESCRIPT";
  $desc2="DESCRIPT_2";
  $txtcontact="Contactar con la empresa";
  $txtenviar="Enviar un mensaje";
  $txtnot="Noticias";
  $txtvideos="Videos";
  $volver="$envi";
  $volver2="$envi";
  $volver=~s/i=es/i=en/;
  $volver2=~s/i=es/i=br/;
  $ivideo="TITULO_SP";
  $txtempresa="Empresa";
$txtnombre="Nombre";
$txttel="Telefono";
$txtpais="Pais";
$txtconsulta="Consulta";
$txtenvi= "Enviar";
$tm="TITULO";
$cm="COPETE";
$ti="es";
 $mensajeenviado="Su mensaje fue enviado con exito!!!";
  }
if ($idioma eq "en")
  {
$videoproducto="See catalog";
$descidioma="DESCRIPT_EN";
$tm="TITULO_EN";
$cm="COPETE_EN";
  $MENU="menu_en.html";
  $idi="EN";
  $irubro="RUBRO_EN";
  $idescript="DESCRIPT_EN";
  $prodtxt="Products";
  $desc="DESCRIPT_EN";
  $desc2="DESCRIPT_2EN";
  $txtcontact="Contact the company";
  $txtenviar="Send a message";
  $txtnot="News";
  $txtvideos="Videos";
  $volver="$envi";
  $volver2="$envi";
  $volver=~s/i=en/i=es/;
  $volver2=~s/i=en/i=br/;
  $ivideo="TITULO_EN";
  $txtempresa="Company";
$txtnombre="Name";
$txttel="Phone";
$txtpais="Country";
$txtconsulta="Inquiry";
$txtenvi= "Send";
$ti="en";
$mensajeenviado="Your email was send successfully!!!";
  }
if ($idioma eq "br")
  {
$videoproducto="Ver catálogo";
$ti="br";
$descidioma="DESCRIPT_BR";
$tm="TITULO_BR";
$cm="COPETE_BR";
  $MENU="menu_br.html";
  $irubro="RUBRO_BR";
  $idescript="DESCRIPT_BR";
  $idi="BR";
  $prodtxt="Produtos";
  $desc="DESCRIPT_BR";
  $desc2="DESCRIPT_2BR";
  $txtcontact="Entre em contato com a empresa";
  $txtenviar="Enviar uma consulta";
  $txtnot="Novidades";
  $txtvideos="Videos";
  $volver="$envi";
  $volver2="$envi";
  $volver=~s/i=br/i=es/;
  $volver2=~s/i=br/i=en/;
  $ivideo="TITULO_BR";
  $txtempresa="Empresa";
$txtnombre="Nome";
$txttel="Telefono";
$txtpais="Pais";
$txtconsulta="Consulta";
$txtenvi= "Enviar";
$mensajeenviado="Seu email foi enviado com sucesso!!!";
  }


$FOOTER="footer_vacio.html";
$MENU="menu_vacio.html" ;
require "menu.cgi";
&menu($MENU);

require "contador.cgi";

$stm40=$dbh->prepare("SELECT *, F.ID as fot FROM FOTOS AS F, RUBROS_NUEVO AS R WHERE F.ID=$formulario{ID} and F.RUBRO=R.ID"); 
$stm40->execute();
$producto=$stm40->fetchrow_hashref ;
$foto=$producto->{fot}.".jpg";
$foto=$producto->{ARCHIVO} if ($producto->{ARCHIVO} ne "");
$des=$producto->{$idescript};
$des=$producto->{$descidioma} if ($des eq "");

print qq( <div class="container"><div class="row"><div class="col-md-12">);
print qq(

     <div class="col-md-12">
              <div class="card mb-12 shadow-sm">
<A href="javascript:window.open('https://www.vetas.com/producto.cgi?ID=$producto->{fot} &i=$formulario{i}','$des','toolbar=0,location=0,directories=0, status=0,menubar=0,scrollbars=0,resizable=0,width= screen.width,height=screen.height,top=0,left=0');" >
                <img class="card-img-top" src="https://www.vetas.com/clientes/fotos/$foto" alt="Card image cap"></a>
               
                <div class="card-body  card-block">
                <b>$producto->{$irubro}</b><br>

                  <p class="card-text">$formulario{producto} - $des</p>
                </div>
);
if ($producto->{VIDEO} ne "")
{
print qq(

  <div class="card-footer">
<div class="embed-responsive embed-responsive-16by9">
  <iframe class="embed-responsive-item" src="https://www.youtube.com/embed/$producto->{VIDEO}" allowfullscreen></iframe>
</div>


  </div>

); 

}
if ($producto->{CATALOGO} ne "")
{

print qq(

  <div class="card-footer text-muted">
  <a href="$producto->{CATALOGO}" target="_blank" class="btn btn-primary">$videoproducto</a>
  </div>

); 
}

print qq(
              </div>


);
print qq(</div></div></div>);
$dbh->disconnect;
