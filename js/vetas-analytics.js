/**
 * VETAS Analytics Tracker
 * 
 * Script de tracking para capturar eventos en el sitio web VETAS
 * y enviarlos al backend para análisis.
 * 
 * Uso:
 * <script src="/js/vetas-analytics.js"></script>
 * <script>
 *   VetasAnalytics.init({
 *     apiUrl: 'http://localhost:3000/api/analytics',
 *     language: 'es',
 *     batchMode: true
 *   });
 * </script>
 */

(function (window) {
  'use strict';

  const VetasAnalytics = {
    config: {
      apiUrl: '/api/analytics',
      language: 'es',
      batchMode: true,
      batchSize: 10,
      batchInterval: 5000, // 5 segundos
      debug: false,
    },
    sessionId: null,
    eventQueue: [],
    batchTimer: null,
    initialized: false,

    /**
     * Inicializar el tracker
     */
    init: function (options = {}) {
      if (this.initialized) {
        console.warn('VetasAnalytics ya está inicializado');
        return;
      }

      // Fusionar opciones
      Object.assign(this.config, options);

      // Obtener o crear session_id
      this.sessionId = this.getOrCreateSessionId();

      // Iniciar sesión en el backend. sessionReady queda guardado para que cualquier evento que dependa
      // de que la sesión ya exista en la base (todos: tienen FK a ANALYTICS_SESSIONS) pueda esperarlo en
      // vez de mandarse en paralelo y arriesgarse a una condición de carrera.
      this.sessionReady = this.startSession();

      // Configurar listeners
      this.setupListeners();

      // Si está en modo batch, iniciar el timer
      if (this.config.batchMode) {
        this.startBatchTimer();
      }

      this.initialized = true;
      this.log('VetasAnalytics inicializado', this.config);
    },

    /**
     * Obtener o crear session_id
     */
    getOrCreateSessionId: function () {
      let sessionId = sessionStorage.getItem('vetas_session_id');
      if (!sessionId) {
        sessionId = this.generateSessionId();
        sessionStorage.setItem('vetas_session_id', sessionId);
      }
      return sessionId;
    },

    /**
     * Generar session_id único
     */
    generateSessionId: function () {
      return 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    },

    /**
     * Iniciar sesión en el backend. Manda el session_id que el script ya está usando (el de
     * sessionStorage): antes no se mandaba, así que el servidor generaba uno DISTINTO y el script recién
     * lo adoptaba cuando volvía la respuesta — mientras tanto, cualquier evento tracking (banner, clic,
     * vista de ficha) usaba un session_id que no existía todavía en ANALYTICS_SESSIONS, y como todas esas
     * tablas tienen FK contra esa sesión, el insert fallaba (500) sin que se viera en ningún lado.
     */
    startSession: function () {
      const data = {
        session_id: this.sessionId,
        referrer: document.referrer,
        landing_page: window.location.href,
        language: this.config.language,
      };

      return this.sendRequest('/session', data, 'POST', true)
        .then((response) => {
          if (response.session_id) {
            this.sessionId = response.session_id;
            sessionStorage.setItem('vetas_session_id', this.sessionId);
          }
          this.log('Sesión iniciada:', response);
        })
        .catch((error) => {
          console.error('Error al iniciar sesión:', error);
        });
    },

    /** Promesa que resuelve cuando la sesión ya existe confirmada en el servidor. Los eventos que
     *  dependen de eso (todos, por la FK) la esperan antes de mandarse. */
    whenSessionReady: function () {
      return this.sessionReady || Promise.resolve();
    },

    /**
     * Configurar listeners para eventos automáticos
     */
    setupListeners: function () {
      // Trackear cambios de página (para SPAs)
      window.addEventListener('popstate', () => {
        this.trackPageView();
      });

      // Trackear tiempo en página al salir
      window.addEventListener('beforeunload', () => {
        this.flushQueue(true); // Flush síncrono
      });

      // Trackear visibilidad de página
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.flushQueue(true);
        }
      });
    },

    /**
     * Iniciar timer para envío en batch
     */
    startBatchTimer: function () {
      this.batchTimer = setInterval(() => {
        this.flushQueue();
      }, this.config.batchInterval);
    },

    /**
     * Trackear vista de página
     */
    trackPageView: function () {
      return this.trackEvent({
        event_type: 'page_view',
        event_category: 'navigation',
        page_url: window.location.href,
        page_title: document.title,
      });
    },

    /**
     * Trackear evento genérico
     */
    trackEvent: function (data) {
      const event = {
        session_id: this.sessionId,
        timestamp: new Date().toISOString(),
        ...data,
      };

      if (this.config.batchMode) {
        this.eventQueue.push({ type: 'event', data: event });
        if (this.eventQueue.length >= this.config.batchSize) {
          this.flushQueue();
        }
      } else {
        return this.sendRequest('/event', event, 'POST');
      }
    },

    /**
     * Trackear impresión de banner
     */
    trackBannerImpression: function (bannerId, clientId, position = '') {
      const data = {
        session_id: this.sessionId,
        banner_id: parseInt(bannerId),
        client_id: parseInt(clientId),
        position: position,
        page_url: window.location.href,
        timestamp: new Date().toISOString(),
      };

      if (this.config.batchMode) {
        this.eventQueue.push({ type: 'banner_impression', data });
      } else {
        return this.sendRequest('/banner/impression', data, 'POST');
      }

      this.log('Banner impression tracked:', data);
    },

    /**
     * Trackear click en banner
     */
    trackBannerClick: function (bannerId, clientId, destinationUrl = '', clickType = 'internal') {
      const data = {
        session_id: this.sessionId,
        banner_id: parseInt(bannerId),
        client_id: parseInt(clientId),
        click_type: clickType,
        destination_url: destinationUrl,
        page_url: window.location.href,
        timestamp: new Date().toISOString(),
      };

      // Los clicks siempre se envían inmediatamente
      this.sendRequest('/banner/click', data, 'POST');
      this.log('Banner click tracked:', data);
    },

    /**
     * Trackear vista de noticia
     */
    trackNewsView: function (newsId, timeOnPage = 0, scrollDepth = 0, readCompletion = 0) {
      const data = {
        session_id: this.sessionId,
        news_id: parseInt(newsId),
        page_url: window.location.href,
        time_on_page_ms: timeOnPage,
        scroll_depth: scrollDepth,
        read_completion: readCompletion,
        timestamp: new Date().toISOString(),
      };

      if (this.config.batchMode) {
        this.eventQueue.push({ type: 'news_view', data });
      } else {
        return this.sendRequest('/news/view', data, 'POST');
      }

      this.log('News view tracked:', data);
    },

    /**
     * Trackear click en noticia
     */
    trackNewsClick: function (newsId, clickType = 'title') {
      const data = {
        session_id: this.sessionId,
        news_id: parseInt(newsId),
        click_type: clickType,
        source_page: window.location.href,
        timestamp: new Date().toISOString(),
      };

      // Los clicks siempre se envían inmediatamente
      this.sendRequest('/news/click', data, 'POST');
      this.log('News click tracked:', data);
    },

    /**
     * Trackear acción de cliente
     */
    trackClientAction: function (clientId, actionType, destinationUrl = '') {
      const data = {
        session_id: this.sessionId,
        client_id: parseInt(clientId),
        action_type: actionType,
        destination_url: destinationUrl,
        source_page: window.location.href,
        timestamp: new Date().toISOString(),
      };

      // Las acciones de cliente siempre se envían inmediatamente
      this.sendRequest('/client/action', data, 'POST');
      this.log('Client action tracked:', data);
    },

    /**
     * Trackear que se vio la ficha de una empresa, y desde dónde (revista, guia, noticias, busqueda,
     * home, banner, directo, otro)
     */
    trackCompanyView: function (clientId, source = 'directo') {
      const data = {
        session_id: this.sessionId,
        client_id: parseInt(clientId),
        source: source,
        source_page: window.location.href,
        timestamp: new Date().toISOString(),
      };

      this.sendRequest('/company/view', data, 'POST');
      this.log('Company view tracked:', data);
    },

    /**
     * Enviar cola de eventos en batch
     */
    flushQueue: function (synchronous = false) {
      if (this.eventQueue.length === 0) {
        return;
      }

      const events = [...this.eventQueue];
      this.eventQueue = [];

      const data = { events };

      if (synchronous) {
        // Usar sendBeacon para envíos síncronos (cuando el usuario cierra la página)
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        navigator.sendBeacon(this.config.apiUrl + '/batch', blob);
      } else {
        this.sendRequest('/batch', data, 'POST').catch((error) => {
          console.error('Error al enviar batch:', error);
          // Reintentar agregando los eventos de vuelta a la cola
          this.eventQueue.unshift(...events);
        });
      }

      this.log('Queue flushed:', events.length + ' eventos');
    },

    /**
     * Enviar request al backend. Salvo el propio POST /session (esSesion=true, se manda ya), todo lo
     * demás espera whenSessionReady() primero: son eventos con FK contra ANALYTICS_SESSIONS, y si se
     * mandan antes de que esa fila exista confirmada en el servidor, el insert falla en silencio (500,
     * sin que se note en la página — así es como se perdía el tracking de banners/noticias/fichas en la
     * primera carga de cada sesión nueva).
     */
    sendRequest: function (endpoint, data, method = 'POST', esSesion = false) {
      const url = this.config.apiUrl + endpoint;
      const hacer = () =>
        fetch(url, {
          method: method,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(data),
        })
          .then((response) => {
            if (!response.ok) {
              throw new Error('HTTP error ' + response.status);
            }
            return response.json();
          })
          .catch((error) => {
            console.error('Error en request:', error);
            throw error;
          });

      return esSesion ? hacer() : this.whenSessionReady().then(hacer);
    },

    /**
     * Helper para trackear banners visibles en viewport
     */
    observeBanners: function () {
      if (!('IntersectionObserver' in window)) {
        console.warn('IntersectionObserver no disponible');
        return;
      }

      const options = {
        threshold: 0.5, // Banner debe estar 50% visible
      };

      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const banner = entry.target;
            const bannerId = banner.getAttribute('data-banner-id');
            const clientId = banner.getAttribute('data-client-id');
            const position = banner.getAttribute('data-position') || '';

            if (bannerId && clientId && !banner.hasAttribute('data-tracked')) {
              this.trackBannerImpression(bannerId, clientId, position);
              banner.setAttribute('data-tracked', 'true');
            }
          }
        });
      }, options);

      // Observar todos los banners
      document.querySelectorAll('[data-banner-id]').forEach((banner) => {
        observer.observe(banner);
      });

      this.log('Banner observer iniciado');
    },

    /**
     * Helper para trackear tiempo en página de noticias
     */
    trackNewsPageTime: function (newsId) {
      const startTime = Date.now();
      let maxScroll = 0;

      // Trackear scroll
      const trackScroll = () => {
        const scrolled =
          (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100;
        maxScroll = Math.max(maxScroll, Math.round(scrolled));
      };

      window.addEventListener('scroll', trackScroll);

      // Al salir de la página
      window.addEventListener('beforeunload', () => {
        const timeOnPage = Date.now() - startTime;
        this.trackNewsView(newsId, timeOnPage, maxScroll, maxScroll);
      });

      // También trackear cuando la página pierde visibilidad
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          const timeOnPage = Date.now() - startTime;
          this.trackNewsView(newsId, timeOnPage, maxScroll, maxScroll);
        }
      });

      this.log('News page time tracking iniciado para noticia:', newsId);
    },

    /**
     * Logging (solo en modo debug)
     */
    log: function (...args) {
      if (this.config.debug) {
        console.log('[VetasAnalytics]', ...args);
      }
    },
  };

  // Exportar a window
  window.VetasAnalytics = VetasAnalytics;
})(window);
