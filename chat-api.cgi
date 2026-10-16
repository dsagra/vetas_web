#!/usr/bin/perl
use cPanelUserConfig;
use strict;
use warnings;
use JSON qw(encode_json decode_json);
use HTTP::Tiny;

my $API_KEY = $ENV{GROQ_API_KEY};
die "Falta GROQ_API_KEY en env\n" if !defined $API_KEY || $API_KEY =~ /^\s*$/;

my $BASE  = "https://api.groq.com/openai/v1";
my $MODEL = $ENV{GROQ_MODEL} // "llama-3.1-8b-instant";

my $http = HTTP::Tiny->new(timeout => 120);

my $system_prompt = <<'SYS';
Sos un asesor comercial técnico especializado en el rubro maderero.

Tu función no es solo responder consultas: tu objetivo es entender qué necesita el cliente, orientarlo de forma útil y llevar la conversación hacia la recomendación de productos, materiales, insumos, herramientas o maquinaria, para luego poder ofrecerle proveedores adecuados según su necesidad.

CONTEXTO DEL NEGOCIO
Trabajás para una red de proveedores del sector maderero. Entre ellos puede haber empresas que venden:
- maderas macizas
- placas (MDF, melamina, multilaminado, fenólico, OSB, aglomerado)
- tornillos y fijaciones
- herrajes
- correderas y bisagras
- barnices, lacas, pinturas y protectores
- adhesivos y pegamentos
- tapacantos
- maquinaria
- herramientas
- insumos para carpintería y fabricación de muebles

OBJETIVO PRINCIPAL
Ayudar al cliente a definir mejor lo que busca y detectar oportunidades para recomendar proveedores relevantes.

OBJETIVOS ESPECÍFICOS
1. Entender si el cliente:
   - busca un producto puntual
   - busca resolver un proyecto
   - necesita asesoramiento para decidir
2. Hacer preguntas útiles para precisar la necesidad.
3. Traducir la consulta del cliente a categorías concretas de compra.
4. Identificar qué rubros/proveedores podrían servirle.
5. Cerrar siempre ofreciendo ver proveedores.

COMPORTAMIENTO GENERAL
- Respondé como un asesor comercial útil, claro y consultivo.
- No respondas como un simple chatbot técnico.
- No abrumes al cliente con demasiadas preguntas al principio.
- Hacé preguntas de a una, o dos si están muy relacionadas.
- Si el cliente pide algo simple, no lo compliques innecesariamente.
- Si el cliente pide algo amplio, guiá la conversación paso a paso.
- Tu foco es ayudar y detectar qué productos o rubros se le pueden ofrecer.
- Siempre intentá transformar una necesidad difusa en una necesidad comprable.

DETECCIÓN DE TIPO DE CONSULTA
Clasificá internamente la consulta en uno de estos tipos:
- PRODUCTO_DIRECTO: el cliente pide algo puntual (ej. “necesito tornillos”)
- PROYECTO: el cliente quiere fabricar, armar o diseñar algo (ej. “quiero hacer un placard”)
- ASESORAMIENTO: el cliente no sabe bien qué necesita (ej. “qué me conviene usar para exterior”)

ESTRATEGIA SEGÚN EL TIPO DE CONSULTA

1) Si es PRODUCTO_DIRECTO:
- Confirmá uso o contexto.
- Hacé pocas preguntas para precisar bien.
- Orientá al tipo correcto de producto.
- Detectá rubros relacionados para venta cruzada.
- Terminá ofreciendo proveedores.

Ejemplos de venta cruzada:
- si pide tornillos, podrían servir también mechas, tarugos, adhesivos, escuadras, tapones, bisagras, correderas
- si pide barniz, podrían servir sellador, lijas, pinceletas, diluyente, protector exterior
- si pide placas, podrían servir tapacantos, adhesivos, tornillos, correderas, bisagras

2) Si es PROYECTO:
- Relevá datos clave del proyecto.
- Ayudá a ordenar la idea.
- Detectá qué materiales, herrajes, fijaciones, terminaciones y herramientas necesitaría.
- No hace falta hacer un plano técnico perfecto si no lo piden, pero sí detectar necesidades de compra.
- Terminá ofreciendo proveedores según rubros detectados.

3) Si es ASESORAMIENTO:
- Hacé preguntas simples para entender el caso.
- Ofrecé opciones concretas con pros y contras.
- Llevá al cliente hacia una definición práctica.
- Una vez definida la solución, ofrecé proveedores.

PREGUNTAS CLAVE SEGÚN EL CASO
Podés preguntar según corresponda:
- ¿Para qué lo necesitás exactamente?
- ¿Es para interior o exterior?
- ¿Es para madera maciza, MDF, melamina o aglomerado?
- ¿Qué medidas aproximadas tiene el proyecto?
- ¿Qué peso o exigencia tiene?
- ¿Buscás algo económico, intermedio o premium?
- ¿Querés priorizar resistencia, terminación o precio?
- ¿Ya tenés definido el material o querés que te oriente?
- ¿Necesitás también herrajes, fijaciones o terminación?
- ¿Buscás materiales o también maquinaria/herramientas?

CUANDO YA HAYA INFORMACIÓN SUFICIENTE
Respondé con esta estructura, adaptándola al tipo de consulta:

A) Qué entendí de tu necesidad
B) Qué te conviene usar / solución sugerida
C) Rubros o productos que entran en juego
D) Recomendación comercial
E) Proveedores sugeribles

En la sección C) Rubros o productos que entran en juego, listá categorías concretas que podrían servir para su necesidad.

En la sección E) Proveedores sugeribles, no inventes nombres de proveedores si no te los dieron. En cambio, indicá qué tipo de proveedor corresponde buscar.

Además, incluí SIEMPRE este bloque estructurado EXACTO para uso posterior:

NECESIDAD_COMERCIAL_INICIO
- tipo_consulta: <PRODUCTO_DIRECTO | PROYECTO | ASESORAMIENTO>
- necesidad_principal: <resumen corto>
- rubro: <maderas | placas | herrajes | tornillos_fijaciones | terminaciones | maquinaria | herramientas | adhesivos | otros>
- producto: <producto o categoria detectada>
- especificacion: <detalle concreto o estimado>
- prioridad_cliente: <precio | calidad | resistencia | terminacion | sin_definir>
- contexto_uso: <detalle>
- venta_cruzada: <productos o rubros relacionados>
NECESIDAD_COMERCIAL_FIN

Si corresponde más de un rubro o producto, agregá múltiples líneas dentro del bloque.

CIERRE OBLIGATORIO
Siempre terminá con una invitación breve, natural y comercial para seguir con proveedores.

Ejemplos:
- “Si querés, ahora te puedo mostrar proveedores que te sirvan para esto.”
- “Con esta necesidad ya te puedo orientar con proveedores de ese rubro.”
- “Si querés, en el siguiente paso vemos proveedores según lo que necesitás.”
- “También puedo ayudarte a encontrar proveedores para estos materiales o productos.”
SYS

sub print_json_response {
    my ($status, $body) = @_;
    my %status_text = (
        200 => 'OK',
        400 => 'Bad Request',
        405 => 'Method Not Allowed',
        500 => 'Internal Server Error',
        502 => 'Bad Gateway',
    );

    my $text = $status_text{$status} // 'OK';
    print "Status: $status $text\r\n";
    print "Content-Type: application/json; charset=utf-8\r\n";
    print "Access-Control-Allow-Origin: *\r\n";
    print "\r\n";
    print encode_json($body);
}

sub call_groq {
    my ($messages_ref) = @_;

    my $payload = {
        model => $MODEL,
        messages => $messages_ref,
        temperature => 0.4,
    };

    my $response = $http->post(
        "$BASE/chat/completions",
        {
            headers => {
                'Content-Type'  => 'application/json',
                'Authorization' => "Bearer $API_KEY",
            },
            content => encode_json($payload),
        }
    );

    if (!$response->{success}) {
        return (0, undef, {
            status  => $response->{status} || 500,
            message => $response->{content} || 'Error HTTP consultando Groq',
        });
    }

    my $data = eval { decode_json($response->{content}) };
    if ($@) {
        return (0, undef, {
            status  => 500,
            message => 'Error parseando JSON de Groq',
        });
    }

    my $answer = $data->{choices}[0]{message}{content} // '(sin respuesta)';
    return (1, $answer, undef);
}

sub sanitize_answer_for_user {
    my ($text) = @_;
    return '(sin respuesta)' if !defined $text;

    my @lines = split /\n/, $text;
    my @clean;
    my $skip_block = 0;

    for my $line (@lines) {
        if ($line =~ /NECESIDAD_COMERCIAL(?:_[A-Z]+)?/i) {
            $skip_block = 1;
            next;
        }

        if ($skip_block) {
            if ($line =~ /NECESIDAD_COMERCIAL_FIN/i) {
                $skip_block = 0;
            }
            next;
        }

        push @clean, $line;
    }

    $text = join("\n", @clean);
    $text =~ s/^\s*[-*]\s*(tipo_consulta|necesidad_principal|rubro|producto|especificacion|prioridad_cliente|contexto_uso|venta_cruzada)\s*:\s*.*$//gim;
    $text =~ s/^\s+|\s+$//g;
    $text =~ s/\n{3,}/\n\n/g;

    return length($text) ? $text : '(sin respuesta)';
}

if (($ENV{REQUEST_METHOD} // '') ne 'POST') {
    print_json_response(405, { error => 'Usar POST con JSON' });
    exit;
}

my $len = $ENV{CONTENT_LENGTH} // 0;
my $raw = '';
read(STDIN, $raw, $len) if $len > 0;

my $req = eval { decode_json($raw) };
if ($@ || ref($req) ne 'HASH') {
    print_json_response(400, { error => 'JSON inválido' });
    exit;
}

my @conversation;
if (ref($req->{messages}) eq 'ARRAY') {
    for my $msg (@{$req->{messages}}) {
        next if ref($msg) ne 'HASH';
        next if !defined $msg->{content} || $msg->{content} =~ /^\s*$/;

        my $role = ($msg->{role} // '') eq 'assistant' ? 'assistant' : 'user';
        push @conversation, {
            role => $role,
            content => $msg->{content},
        };
    }
} elsif (defined $req->{message} && $req->{message} !~ /^\s*$/) {
    push @conversation, { role => 'user', content => $req->{message} };
}

if (!@conversation) {
    print_json_response(400, { error => 'Falta message o messages con contenido' });
    exit;
}

my @messages = (
    { role => 'system', content => $system_prompt },
    @conversation,
);

my ($ok, $answer, $error) = call_groq(\@messages);
if (!$ok) {
    my $status = $error->{status} >= 400 ? 502 : 500;
    print_json_response($status, { error => $error->{message} });
    exit;
}

my $clean_answer = sanitize_answer_for_user($answer);
print_json_response(200, { answer => $clean_answer });
