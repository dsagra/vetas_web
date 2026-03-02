# Sistema de Analytics VETAS

## Descripción

Sistema completo de analytics para trackear:
- Sesiones de usuarios
- Impresiones y clicks de banners
- Vistas y clicks de noticias
- Acciones de clientes (web, redes sociales, etc.)

## 🚀 Instalación

### 1. Crear tablas en la base de datos

```bash
mysql -u vetas_user -p vetas_VETAS2 < sql/create_analytics_tables.sql
```

Verificar que las tablas se crearon:
```sql
SHOW TABLES LIKE 'ANALYTICS_%';
```

### 2. Instalar dependencias del backend (si no están instaladas)

```bash
cd backend
npm install
```

### 3. Iniciar el backend

```bash
cd backend
npm run dev
```

El backend estará disponible en `http://localhost:3000`

## 📊 Integración en páginas Perl CGI

### 1. Incluir el script de tracking

Agregar en el `<head>` de todas las páginas:

```html
<script src="/js/vetas-analytics.js"></script>
<script>
  VetasAnalytics.init({
    apiUrl: 'http://localhost:3000/api/analytics',
    language: '$idioma',  // Variable de Perl
    batchMode: true,
    debug: false
  });
</script>
```

### 2. Trackear impresiones de banners

En `Banners.pm`, modificar la función `_render_banner_html`:

```perl
sub _render_banner_html {
    my ($banner, $idioma) = @_;
    
    # Agregar atributos data para tracking automático
    my $data_attrs = qq(data-banner-id="$banner->{IDBAN}" data-client-id="$banner->{CLIENTE}" data-position="banner-main");
    
    if ($banner->{ENLACE} eq "") {
        print qq(<a href="empresa.cgi?cliente=$banner->{CLIENTE}&i=$idioma&c=BANNERS_CLICKS" onclick="VetasAnalytics.trackBannerClick($banner->{IDBAN}, $banner->{CLIENTE}, '', 'internal')"><img src="../banners/$banner->{ARCHIVO}" alt="$banner->{EMPRESA}" width="100%" $data_attrs></a><p>);
    } else {
        print qq(<a href="$banner->{ENLACE}" onclick="VetasAnalytics.trackBannerClick($banner->{IDBAN}, $banner->{CLIENTE}, '$banner->{ENLACE}', 'external')" target="_blank"><img src="../banners/$banner->{ARCHIVO}" alt="$banner->{EMPRESA}" width="100%" $data_attrs></a><p>);
    }
    
    # JavaScript para trackear impresión (solo si es visible)
    print qq(
    <script>
      VetasAnalytics.trackBannerImpression($banner->{IDBAN}, $banner->{CLIENTE}, 'banner-main');
    </script>
    );
}
```

### 3. Trackear vistas de noticias

En `noticias.cgi`, al mostrar una noticia individual:

```perl
# Después de obtener los datos de la noticia
print qq(
<script>
  // Trackear click en noticia
  VetasAnalytics.trackNewsClick($formulario{noticia}, 'page_view');
  
  // Trackear tiempo en página
  VetasAnalytics.trackNewsPageTime($formulario{noticia});
</script>
);
```

### 4. Trackear clicks en listas de noticias

En `index.cgi` o `listadonoticias.cgi`:

```html
<a href="noticias.cgi?i=$idioma&noticia=$noticias->{ID}" 
   onclick="VetasAnalytics.trackNewsClick($noticias->{ID}, 'title')">
   <h2>$noticias->{$t}</h2>
</a>
```

### 5. Trackear acciones de clientes

En `empresa.cgi`, al mostrar enlaces del cliente:

```html
<!-- Website -->
<a href="$empresa->{SITIO}" 
   onclick="VetasAnalytics.trackClientAction($formulario{cliente}, 'website', '$empresa->{SITIO}')"
   target="_blank">Visitar sitio web</a>

<!-- Facebook -->
<a href="$empresa->{FACEBOOK}" 
   onclick="VetasAnalytics.trackClientAction($formulario{cliente}, 'facebook', '$empresa->{FACEBOOK}')"
   target="_blank">Facebook</a>

<!-- Instagram -->
<a href="$empresa->{INSTAGRAM}" 
   onclick="VetasAnalytics.trackClientAction($formulario{cliente}, 'instagram', '$empresa->{INSTAGRAM}')"
   target="_blank">Instagram</a>

<!-- LinkedIn -->
<a href="$empresa->{LINKEDIN}" 
   onclick="VetasAnalytics.trackClientAction($formulario{cliente}, 'linkedin', '$empresa->{LINKEDIN}')"
   target="_blank">LinkedIn</a>

<!-- Email -->
<a href="mailto:$empresa->{EMAIL}" 
   onclick="VetasAnalytics.trackClientAction($formulario{cliente}, 'email', '$empresa->{EMAIL}')">
   Enviar email</a>

<!-- Teléfono -->
<a href="tel:$empresa->{TELEFONO}" 
   onclick="VetasAnalytics.trackClientAction($formulario{cliente}, 'phone', '$empresa->{TELEFONO}')">
   Llamar</a>
```

## 📡 API Endpoints

### Tracking Endpoints

#### 1. Iniciar sesión
```
POST /api/analytics/session
```

Body:
```json
{
  "referrer": "https://google.com",
  "landing_page": "https://vetas.com/index.cgi",
  "language": "es"
}
```

#### 2. Trackear impresión de banner
```
POST /api/analytics/banner/impression
```

Body:
```json
{
  "session_id": "sess_123...",
  "banner_id": 123,
  "client_id": 456,
  "position": "banner-main",
  "page_url": "https://vetas.com/index.cgi"
}
```

#### 3. Trackear click en banner
```
POST /api/analytics/banner/click
```

Body:
```json
{
  "session_id": "sess_123...",
  "banner_id": 123,
  "client_id": 456,
  "click_type": "internal",
  "destination_url": "https://vetas.com/empresa.cgi?cliente=456",
  "page_url": "https://vetas.com/index.cgi"
}
```

#### 4. Trackear vista de noticia
```
POST /api/analytics/news/view
```

Body:
```json
{
  "session_id": "sess_123...",
  "news_id": 789,
  "page_url": "https://vetas.com/noticias.cgi?noticia=789",
  "time_on_page_ms": 45000,
  "scroll_depth": 80,
  "read_completion": 75
}
```

#### 5. Trackear click en noticia
```
POST /api/analytics/news/click
```

Body:
```json
{
  "session_id": "sess_123...",
  "news_id": 789,
  "click_type": "title",
  "source_page": "https://vetas.com/index.cgi"
}
```

#### 6. Trackear acción de cliente
```
POST /api/analytics/client/action
```

Body:
```json
{
  "session_id": "sess_123...",
  "client_id": 456,
  "action_type": "website",
  "destination_url": "https://cliente.com",
  "source_page": "https://vetas.com/empresa.cgi?cliente=456"
}
```

### Endpoints de Reportes

#### 1. Estadísticas de banners por cliente
```
GET /api/analytics/reports/banners/:client_id?start_date=2024-01-01&end_date=2024-01-31&banner_id=123
```

Respuesta:
```json
{
  "success": true,
  "data": [
    {
      "banner_id": 123,
      "impressions": 5000,
      "clicks": 150,
      "unique_visitors": 3500,
      "ctr_percentage": 3.0,
      "total_time_visible_seconds": 125000
    }
  ]
}
```

#### 2. Resumen de cliente
```
GET /api/analytics/reports/client/:client_id/summary?start_date=2024-01-01&end_date=2024-01-31
```

Respuesta:
```json
{
  "success": true,
  "data": {
    "total_banner_impressions": 5000,
    "total_banner_clicks": 150,
    "total_website_clicks": 45,
    "total_social_clicks": 89,
    "unique_visitors": 3500,
    "unique_interactors": 234
  }
}
```

#### 3. Estadísticas de noticias
```
GET /api/analytics/reports/news/:news_id?start_date=2024-01-01&end_date=2024-01-31
```

Respuesta:
```json
{
  "success": true,
  "data": [
    {
      "news_id": 789,
      "total_views": 2500,
      "total_clicks": 320,
      "unique_viewers": 1800,
      "avg_time_on_page_seconds": 45.5,
      "avg_scroll_depth": 65,
      "avg_read_completion": 58
    }
  ]
}
```

#### 4. Top noticias
```
GET /api/analytics/reports/news-top?limit=10&start_date=2024-01-01&end_date=2024-01-31
```

Respuesta:
```json
{
  "success": true,
  "data": [
    {
      "news_id": 789,
      "total_views": 2500,
      "unique_viewers": 1800
    },
    ...
  ]
}
```

#### 5. Estadísticas de sesiones
```
GET /api/analytics/reports/sessions?start_date=2024-01-01&end_date=2024-01-31
```

Respuesta:
```json
{
  "success": true,
  "data": [
    {
      "total_sessions": 15000,
      "unique_ips": 12000,
      "avg_page_views": 3.5,
      "avg_events_per_session": 8.2,
      "avg_session_duration_seconds": 180,
      "device_type": "desktop",
      "language": "es"
    },
    ...
  ]
}
```

## 🔄 Actualización de resúmenes diarios

Para mantener las tablas de resumen actualizadas, configurar un cron job:

```bash
# Editar crontab
crontab -e

# Agregar esta línea para ejecutar a las 2 AM todos los días
0 2 * * * mysql -u vetas_user -pghewrp54 vetas_VETAS2 -e "CALL update_client_daily_summary(CURDATE() - INTERVAL 1 DAY); CALL update_news_daily_summary(CURDATE() - INTERVAL 1 DAY);"
```

## 🎯 Uso del script JavaScript

### Inicialización básica

```html
<script src="/js/vetas-analytics.js"></script>
<script>
  VetasAnalytics.init({
    apiUrl: 'http://localhost:3000/api/analytics',
    language: 'es',
    batchMode: true,
    debug: false
  });
</script>
```

### Tracking manual de eventos

```javascript
// Trackear evento personalizado
VetasAnalytics.trackEvent({
  event_type: 'download',
  event_category: 'pdf',
  event_action: 'click',
  event_label: 'catalogo_2024.pdf',
  event_value: 1
});

// Trackear impresión de banner
VetasAnalytics.trackBannerImpression(bannerId, clientId, 'sidebar');

// Trackear click en banner
VetasAnalytics.trackBannerClick(bannerId, clientId, destinationUrl, 'external');

// Trackear vista de noticia
VetasAnalytics.trackNewsView(newsId, timeOnPage, scrollDepth, readCompletion);

// Trackear click en noticia
VetasAnalytics.trackNewsClick(newsId, 'image');

// Trackear acción de cliente
VetasAnalytics.trackClientAction(clientId, 'website', 'https://cliente.com');
```

### Tracking automático de banners visibles

```javascript
// Observar banners en viewport (se trackean automáticamente cuando son visibles)
VetasAnalytics.observeBanners();
```

### Tracking de tiempo en página de noticias

```javascript
// Trackear tiempo y scroll en noticias
VetasAnalytics.trackNewsPageTime(newsId);
```

## 📊 Informes para clientes

Para generar informes para tus clientes, puedes crear una página que consuma los endpoints de reportes:

```javascript
// Obtener estadísticas del último mes para un cliente
fetch('http://localhost:3000/api/analytics/reports/client/456/summary?start_date=2024-01-01&end_date=2024-01-31')
  .then(response => response.json())
  .then(data => {
    console.log('Resumen del cliente:', data);
    // Mostrar en un dashboard
  });
```

## 🔧 Configuración de producción

Para producción, actualizar la URL del API:

```javascript
VetasAnalytics.init({
  apiUrl: 'https://api.vetas.com/api/analytics',
  language: 'es',
  batchMode: true,
  debug: false
});
```

Y configurar CORS en el backend (`backend/src/config/config.ts`):

```typescript
cors: {
  origin: 'https://www.vetas.com',
}
```

## 📝 Notas importantes

1. El sistema usa `sessionStorage` para mantener el `session_id` durante la sesión del navegador
2. Los eventos se pueden enviar inmediatamente o en batch (configurable)
3. Los clicks siempre se envían inmediatamente para evitar pérdida de datos
4. El sistema filtra automáticamente bots conocidos
5. Las tablas de resumen diario mejoran el rendimiento de las consultas

## 🐛 Debugging

Para activar el modo debug:

```javascript
VetasAnalytics.init({
  debug: true
});
```

Esto mostrará logs en la consola del navegador con todos los eventos trackeados.

## 📞 Soporte

Para problemas o preguntas, verificar:
1. Que el backend esté corriendo (`npm run dev`)
2. Que las tablas existan en la base de datos
3. Que el script de tracking esté cargado correctamente
4. Revisar la consola del navegador para errores JavaScript
5. Revisar los logs del backend para errores de API
