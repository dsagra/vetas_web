export type Lang = 'es' | 'en' | 'br';

export const LEGACY = (process.env.LEGACY_BASE || import.meta.env.LEGACY_BASE || 'https://www.vetas.com').replace(/\/$/, '');

export interface ReaderStrings {
  title: (id: number) => string;
  page: string;
  of: string;
  prev: string;
  next: string;
  pages: string;
  contents: string;
  zoomIn: string;
  zoomOut: string;
  fullscreen: string;
  exitFullscreen: string;
  share: string;
  copied: string;
  links: string;
  pdf: string;
  close: string;
  goTo: string;
  visit: (name: string) => string;
  visitGeneric: string;
  index: string;
  notFoundTitle: string;
  notFoundText: string;
  errorTitle: string;
  errorText: string;
  allIssues: string;
  noscript: string;
  slider: string;
}

export interface CompanyStrings {
  about: string;
  originalLanguage: string;
  products: string;
  all: string;
  featured: string;
  videos: string;
  news: string;
  locations: string;
  location: string;
  howToGet: string;
  viewMap: string;
  website: string;
  call: string;
  whatsapp: string;
  message: string;
  contactCompany: string;
  followUs: string;
  viewCatalog: string;
  viewVideo: string;
  playVideo: string;
  close: string;
  prev: string;
  next: string;
  filterBy: string;
  previewNotice: string;
  inactiveTitle: string;
  inactiveText: string;
  goToGuide: string;
  readNews: string;
  more: string;
  less: string;
  /** Cuando la ficha no existe (id inválido, empresa borrada, etc.) — distinto de "inactiveTitle": esa es
   *  para una empresa que SÍ existe pero no está activa; esta es para cuando directamente no se encontró. */
  notFoundTitle: string;
  notFoundText: string;
  /** Cuando falla el pedido a la API (problema temporal), no cuando la empresa no existe. */
  errorTitle: string;
  errorText: string;
  form: {
    title: string;
    email: string;
    company: string;
    name: string;
    phone: string;
    country: string;
    selectCountry: string;
    inquiry: string;
    send: string;
    sending: string;
    success: string;
    errorGeneric: string;
    errorCaptcha: string;
    errorTooMany: string;
    errorUnavailable: string;
    required: string;
  };
}

export interface GuiaStrings {
  title: string;
  description: string;
  subtitle: string;
  search: string;
  searchButton: string;
  searchPlaceholder: string;
  clear: string;
  count: (n: number) => string;
  companies: string;
  filterByProduct: string;
  filterByCountry: string;
  allProducts: string;
  allCountries: string;
  viewCompany: string;
  empty: string;
  emptyHint: string;
  backToDirectory: string;
  breadcrumbHome: string;
  notFoundTitle: string;
  notFoundText: string;
  errorTitle: string;
  errorText: string;
  searchResultsFor: (q: string) => string;
  searchEmpty: (q: string) => string;
  searchHint: string;
}

export interface SearchStrings {
  title: string;
  description: string;
  navLabel: string;
  placeholder: string;
  button: string;
  resultsFor: (q: string) => string;
  companiesTitle: string;
  newsTitle: string;
  magazineTitle: string;
  categoriesTitle: string;
  viewCompany: string;
  emptyTitle: string;
  emptyText: string;
  suggestions: string[];
  browseHome: string;
  browseGuide: string;
  errorTitle: string;
  errorText: string;
}

export interface HomeStrings {
  title: string;
  description: string;
  sectionEdiciones: string;
  badgeRevista: string;
  badgeGuia: string;
  ctaRevista: string;
  ctaGuia: string;
  verEdicionesAnteriores: string;
  productosTitle: string;
  verProducto: string;
  noticiasTitle: string;
  leerNoticia: string;
  feriasTitle: string;
  verMasFerias: string;
  videosTitle: string;
  verEmpresa: string;
  avisoAlt: string;
  aboutTitle: string;
  aboutText: string;
  aboutCta: string;
  contactTitle: string;
  contactText: string;
  contactCta: string;
  errorTitle: string;
  errorText: string;
  /** Link en la topbar del sitio (Header.astro), hacia el login del panel de anunciantes. Corto a
   *  propósito: convive con el resto de los items de navegación ("Inicio", "Noticias", etc.). */
  advertiserLogin: string;
}

export interface RevistasAnterioresStrings {
  title: string;
  description: string;
  filterYear: string;
  filterFrom: string;
  filterTo: string;
  filterSearch: string;
  filterButton: string;
  clearFilters: string;
  leerEdicion: string;
  emptyTitle: string;
  emptyText: string;
  errorTitle: string;
  errorText: string;
}

interface Strings {
  htmlLang: string;
  locale: string;
  siteName: string;
  navHome: string;
  navMagazine: string;
  navFurniture: string;
  navGuide: string;
  navNews: string;
  navFairs: string;
  reader: ReaderStrings;
  company: CompanyStrings;
  guia: GuiaStrings;
  search: SearchStrings;
  home: HomeStrings;
  revistasAnteriores: RevistasAnterioresStrings;
  fairsTitle: string;
  fairsDescription: string;
  fairsSearch: string;
  fairsSearchButton: string;
  fairsClear: string;
  fairsAll: string;
  fairsCount: (n: number) => string;
  fairsWebsite: string;
  fairsCountry: string;
  fairsEmpty: string;
  fairsEmptyHint: string;
  newsTitle: string;
  newsDescription: string;
  readMore: string;
  latest: string;
  page: string;
  prev: string;
  next: string;
  source: string;
  related: string;
  prevArticle: string;
  nextArticle: string;
  gallery: string;
  notFoundTitle: string;
  notFoundText: string;
  backToNews: string;
  errorTitle: string;
  errorText: string;
  footerRights: string;
  footerDesign: string;
  footerAbout: string;
  footerPrivacy: string;
  footerTerms: string;
  footerContact: string;
  officeLatam: string;
  officeBrazil: string;
  language: string;
  skip: string;
}

export const STRINGS: Record<Lang, Strings> = {
  es: {
    htmlLang: 'es',
    locale: 'es-AR',
    siteName: 'VETAS',
    navHome: 'Inicio',
    navMagazine: 'Revista VETAS',
    navFurniture: 'Mueble & Decoracion',
    navGuide: 'Guia de Proveedores',
    navNews: 'Noticias',
    navFairs: 'Ferias',
    company: {
      about: 'Sobre la empresa',
      originalLanguage: 'Texto en el idioma original',
      products: 'Productos',
      all: 'Todos',
      featured: 'Destacado',
      videos: 'Videos',
      news: 'Noticias',
      locations: 'Locaciones',
      location: 'Ubicación',
      howToGet: 'Cómo llegar',
      viewMap: 'Ver en el mapa',
      website: 'Sitio web',
      call: 'Llamar',
      whatsapp: 'WhatsApp',
      message: 'Enviar un mensaje',
      contactCompany: 'Contactar con la empresa',
      followUs: 'Redes',
      viewCatalog: 'Ver catálogo',
      viewVideo: 'Ver video',
      playVideo: 'Reproducir video',
      close: 'Cerrar',
      prev: 'Anterior',
      next: 'Siguiente',
      filterBy: 'Filtrar por rubro',
      previewNotice: 'Vista previa: esta empresa no está activa y no se muestra al público.',
      inactiveTitle: 'Esta empresa no tiene información publicada',
      inactiveText: 'Podés buscar otras empresas del sector en la guía de proveedores.',
      goToGuide: 'Ir a la guía de proveedores',
      notFoundTitle: 'No encontramos esa empresa',
      notFoundText: 'Puede que se haya eliminado o que el enlace esté incompleto.',
      errorTitle: 'No pudimos cargar la empresa',
      errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
      readNews: 'Leer noticia',
      more: 'Ver más',
      less: 'Ver menos',
      form: {
        title: 'Enviar un mensaje',
        email: 'Email',
        company: 'Empresa',
        name: 'Nombre',
        phone: 'Teléfono',
        country: 'País',
        selectCountry: 'Elegí un país',
        inquiry: 'Consulta',
        send: 'Enviar mensaje',
        sending: 'Enviando…',
        success: '¡Tu mensaje fue enviado con éxito!',
        errorGeneric: 'No pudimos enviar el mensaje. Revisá los datos e intentá de nuevo.',
        errorCaptcha: 'No pudimos verificar que sos una persona. Intentá de nuevo.',
        errorTooMany: 'Enviaste varios mensajes seguidos. Probá de nuevo más tarde.',
        errorUnavailable: 'El formulario no está disponible por el momento. Probá de nuevo en unos minutos.',
        required: 'Completá este campo',
      },
    },
    guia: {
      title: 'Guía Internacional de la Industria Maderera',
      description:
        'Equipos, herrajes, herramientas, materiales, maderas y máquinas: encontrá proveedores de la industria maderera y del mueble en toda Latinoamérica.',
      subtitle: 'Equipos, Herrajes, Herramientas, Materiales, Maderas y Máquinas',
      search: 'Buscar en la guía',
      searchButton: 'Buscar',
      searchPlaceholder: 'Buscar empresas o productos…',
      clear: 'Limpiar',
      count: (n) => (n === 1 ? '1 empresa' : `${n} empresas`),
      companies: 'Empresas',
      filterByProduct: 'Filtrar por producto',
      filterByCountry: 'Filtrar por país',
      allProducts: 'Todos los productos',
      allCountries: 'Todos los países',
      viewCompany: 'Ver empresa',
      empty: 'No encontramos empresas con este filtro.',
      emptyHint: 'Probá con otro producto o país, o volvé a toda la categoría.',
      backToDirectory: 'Volver a la guía',
      breadcrumbHome: 'Guía',
      notFoundTitle: 'No encontramos esa categoría',
      notFoundText: 'Puede que el enlace esté incompleto o que la categoría ya no exista.',
      errorTitle: 'No pudimos cargar la guía',
      errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
      searchResultsFor: (q) => `Resultados para "${q}"`,
      searchEmpty: (q) => `No encontramos empresas ni productos para "${q}".`,
      searchHint: 'Buscá por nombre de empresa, producto o material.',
    },
    search: {
      title: 'Buscar en VETAS',
      description: 'Buscá empresas, productos, noticias y revistas de la industria maderera y del mueble.',
      navLabel: 'Buscar en el sitio',
      placeholder: 'Buscar productos, empresas, noticias...',
      button: 'Buscar',
      resultsFor: (q) => `Resultados de búsqueda para "${q}"`,
      companiesTitle: 'Empresas y productos',
      newsTitle: 'Noticias',
      magazineTitle: 'Revista VETAS',
      categoriesTitle: 'Categorías de la guía',
      viewCompany: 'Ver empresa',
      emptyTitle: 'No se encontraron resultados',
      emptyText: 'No encontramos ningún resultado para tu búsqueda.',
      suggestions: [
        'Verificá la ortografía de las palabras de búsqueda',
        'Intentá con palabras más generales o sinónimos',
        'Usá menos palabras para ampliar la búsqueda',
      ],
      browseHome: 'inicio',
      browseGuide: 'Guía de Proveedores',
      errorTitle: 'No pudimos hacer la búsqueda',
      errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
    },
    home: {
      title: 'VETAS - El mundo de la madera y el mueble',
      description:
        'La revista líder de la industria de la madera y el mueble en América Latina. Noticias, empresas, ferias y guía maderera.',
      sectionEdiciones: 'Últimas ediciones y recursos',
      badgeRevista: 'Revista',
      badgeGuia: 'Guía',
      ctaRevista: 'Leer edición',
      ctaGuia: 'Leer guía',
      verEdicionesAnteriores: 'Ver ediciones anteriores',
      productosTitle: 'Productos Destacados',
      verProducto: 'Ver producto',
      noticiasTitle: 'Noticias',
      leerNoticia: 'Leer noticia',
      feriasTitle: 'Ferias y Eventos',
      verMasFerias: 'Ver más ferias',
      videosTitle: 'Videos',
      verEmpresa: 'Ver empresa',
      avisoAlt: 'Anuncio',
      aboutTitle: 'Quiénes somos',
      aboutText: 'Desde 1980, el medio líder de la industria forestal, maderera y del mueble en toda América.',
      aboutCta: 'Conocenos',
      contactTitle: 'Contacto',
      contactText: '¿Tenés una consulta o querés sumar tu empresa a VETAS? Escribinos.',
      contactCta: 'Escribinos',
      advertiserLogin: 'Panel de anunciantes',
      errorTitle: 'No pudimos cargar el inicio',
      errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
    },
    revistasAnteriores: {
      title: 'Ediciones Anteriores',
      description: 'Explorá la colección completa de la Revista VETAS, con filtros por año, número de edición y notas.',
      filterYear: 'Año',
      filterFrom: 'Desde N°',
      filterTo: 'Hasta N°',
      filterSearch: 'Buscar nota',
      filterButton: 'Filtrar',
      clearFilters: 'Limpiar filtros',
      leerEdicion: 'Leer edición',
      emptyTitle: 'No se encontraron revistas',
      emptyText: 'Probá cambiando los filtros de búsqueda.',
      errorTitle: 'No pudimos cargar las ediciones anteriores',
      errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
    },
    reader: {
      title: (id) => `Revista VETAS N°${id}`,
      page: 'Página',
      of: 'de',
      prev: 'Página anterior',
      next: 'Página siguiente',
      pages: 'Páginas',
      contents: 'En esta edición',
      zoomIn: 'Acercar',
      zoomOut: 'Alejar',
      fullscreen: 'Pantalla completa',
      exitFullscreen: 'Salir de pantalla completa',
      share: 'Copiar enlace a esta página',
      copied: 'Enlace copiado',
      links: 'Resaltar enlaces',
      pdf: 'Descargar PDF',
      close: 'Cerrar',
      goTo: 'Ir a la página',
      visit: (name) => `Visitar ${name}`,
      visitGeneric: 'Abrir enlace',
      index: 'Índice',
      notFoundTitle: 'No encontramos esa edición',
      notFoundText: 'Puede que el número no exista o que el enlace esté incompleto.',
      errorTitle: 'No pudimos cargar la revista',
      errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
      allIssues: 'Ver todas las ediciones',
      noscript: 'Para leer la revista con pasador de páginas se necesita JavaScript. Mientras tanto, podés ver las páginas una por una:',
      slider: 'Deslizá para cambiar de página',
    },
    fairsTitle: 'Ferias internacionales de la madera y el mueble',
    fairsDescription:
      'Calendario de ferias y eventos internacionales de la industria de la madera y el mueble: fechas, países y sitios oficiales.',
    fairsSearch: 'Buscar por nombre o país…',
    fairsSearchButton: 'Buscar',
    fairsClear: 'Limpiar',
    fairsAll: 'Ver todas las ferias',
    fairsCount: (n) => (n === 1 ? '1 feria' : `${n} ferias`),
    fairsWebsite: 'Sitio web',
    fairsCountry: 'País',
    fairsEmpty: 'No encontramos ferias que coincidan con tu búsqueda.',
    fairsEmptyHint: 'Probá con otro nombre o país, o mirá el calendario completo.',
    newsTitle: 'Noticias de la industria de la madera y el mueble',
    newsDescription:
      'Las últimas noticias del sector forestal, la madera y el mueble en Latinoamérica, publicadas por VETAS.',
    readMore: 'Leer noticia',
    latest: 'Más noticias',
    page: 'Página',
    prev: 'Anterior',
    next: 'Siguiente',
    source: 'Fuente',
    related: 'Seguir leyendo',
    prevArticle: 'Nota anterior',
    nextArticle: 'Nota siguiente',
    gallery: 'Galería de imágenes',
    notFoundTitle: 'No encontramos esa noticia',
    notFoundText: 'Puede que se haya despublicado o que el enlace esté incompleto.',
    backToNews: 'Ver todas las noticias',
    errorTitle: 'No pudimos cargar las noticias',
    errorText: 'Estamos teniendo un problema temporal. Probá de nuevo en unos minutos.',
    footerRights: 'Todos los derechos reservados.',
    footerDesign: 'Diseño & Programación',
    footerAbout: 'Quiénes somos',
    footerPrivacy: 'Política de Privacidad',
    footerTerms: 'Términos de Uso',
    footerContact: 'Contacto',
    officeLatam: 'Latinoamérica',
    officeBrazil: 'Brasil',
    language: 'Idioma',
    skip: 'Saltar al contenido',
  },
  en: {
    htmlLang: 'en',
    locale: 'en-US',
    siteName: 'VETAS',
    navHome: 'Home',
    navMagazine: 'VETAS Magazine',
    navFurniture: 'Furniture & Deco Magazine',
    navGuide: 'Suppliers Directory',
    navNews: 'News',
    navFairs: 'Exhibitions',
    company: {
      about: 'About the company',
      originalLanguage: 'Text in the original language',
      products: 'Products',
      all: 'All',
      featured: 'Featured',
      videos: 'Videos',
      news: 'News',
      locations: 'Locations',
      location: 'Location',
      howToGet: 'Get directions',
      viewMap: 'View on map',
      website: 'Website',
      call: 'Call',
      whatsapp: 'WhatsApp',
      message: 'Send a message',
      contactCompany: 'Contact the company',
      followUs: 'Social media',
      viewCatalog: 'See catalog',
      viewVideo: 'Watch video',
      playVideo: 'Play video',
      close: 'Close',
      prev: 'Previous',
      next: 'Next',
      filterBy: 'Filter by category',
      previewNotice: 'Preview: this company is not active and is not shown to the public.',
      inactiveTitle: 'This company has no published information',
      inactiveText: 'You can look for other companies in the industry in the suppliers directory.',
      goToGuide: 'Go to the suppliers directory',
      notFoundTitle: 'We could not find that company',
      notFoundText: 'It may have been removed or the link may be incomplete.',
      errorTitle: 'We could not load the company',
      errorText: 'We are having a temporary problem. Please try again in a few minutes.',
      readNews: 'Read article',
      more: 'Read more',
      less: 'Show less',
      form: {
        title: 'Send a message',
        email: 'Email',
        company: 'Company',
        name: 'Name',
        phone: 'Phone',
        country: 'Country',
        selectCountry: 'Choose a country',
        inquiry: 'Inquiry',
        send: 'Send message',
        sending: 'Sending…',
        success: 'Your message was sent successfully!',
        errorGeneric: 'We could not send the message. Check your details and try again.',
        errorCaptcha: 'We could not verify that you are a person. Please try again.',
        errorTooMany: 'You sent several messages in a row. Please try again later.',
        errorUnavailable: 'The form is not available right now. Please try again in a few minutes.',
        required: 'Please fill in this field',
      },
    },
    guia: {
      title: 'International Wood Industry Directory',
      description:
        'Equipment, hardware, tooling, materials, wood and machinery: find suppliers for the wood and furniture industry across Latin America.',
      subtitle: 'Equipment, Hardware, Machinery, Materials, Tooling and Woods',
      search: 'Search the directory',
      searchButton: 'Search',
      searchPlaceholder: 'Search companies or products…',
      clear: 'Clear',
      count: (n) => (n === 1 ? '1 company' : `${n} companies`),
      companies: 'Companies',
      filterByProduct: 'Filter by product',
      filterByCountry: 'Filter by country',
      allProducts: 'All products',
      allCountries: 'All countries',
      viewCompany: 'View company',
      empty: 'We could not find companies matching this filter.',
      emptyHint: 'Try another product or country, or go back to the full category.',
      backToDirectory: 'Back to the directory',
      breadcrumbHome: 'Directory',
      notFoundTitle: 'We could not find that category',
      notFoundText: 'The link may be incomplete, or the category may no longer exist.',
      errorTitle: 'We could not load the directory',
      errorText: 'We are having a temporary problem. Please try again in a few minutes.',
      searchResultsFor: (q) => `Results for "${q}"`,
      searchEmpty: (q) => `We could not find companies or products for "${q}".`,
      searchHint: 'Search by company name, product or material.',
    },
    search: {
      title: 'Search VETAS',
      description: 'Search companies, products, news and magazine issues from the wood and furniture industry.',
      navLabel: 'Search the site',
      placeholder: 'Search products, companies, news...',
      button: 'Search',
      resultsFor: (q) => `Search results for "${q}"`,
      companiesTitle: 'Companies and products',
      newsTitle: 'News',
      magazineTitle: 'VETAS Magazine',
      categoriesTitle: 'Directory categories',
      viewCompany: 'View company',
      emptyTitle: 'No results found',
      emptyText: "We couldn't find any results for your search.",
      suggestions: [
        'Check the spelling of your search terms',
        'Try more general words or synonyms',
        'Use fewer words to broaden your search',
      ],
      browseHome: 'home page',
      browseGuide: 'Suppliers Guide',
      errorTitle: 'We could not run the search',
      errorText: 'We are having a temporary problem. Please try again in a few minutes.',
    },
    home: {
      title: 'VETAS - The world of wood and furniture',
      description:
        'The leading magazine of the wood and furniture industry in Latin America. News, companies, fairs and the wood industry directory.',
      sectionEdiciones: 'Latest editions and resources',
      badgeRevista: 'Magazine',
      badgeGuia: 'Guide',
      ctaRevista: 'Read edition',
      ctaGuia: 'Read guide',
      verEdicionesAnteriores: 'See previous editions',
      productosTitle: 'Featured Products',
      verProducto: 'View product',
      noticiasTitle: 'News',
      leerNoticia: 'Read news',
      feriasTitle: 'Fairs and Exhibitions',
      verMasFerias: 'View more fairs',
      videosTitle: 'Videos',
      verEmpresa: 'View company',
      avisoAlt: 'Advertisement',
      aboutTitle: 'About us',
      aboutText: 'Since 1980, the leading media outlet for the forestry, wood and furniture industry across the Americas.',
      aboutCta: 'Learn more',
      contactTitle: 'Contact',
      contactText: 'Have a question or want to partner with VETAS? Get in touch.',
      contactCta: 'Get in touch',
      advertiserLogin: 'Advertiser panel',
      errorTitle: 'We could not load the homepage',
      errorText: 'We are having a temporary problem. Please try again in a few minutes.',
    },
    revistasAnteriores: {
      title: 'Previous Issues',
      description: 'Browse the full collection of VETAS Magazine, with filters by year, issue number and articles.',
      filterYear: 'Year',
      filterFrom: 'From No.',
      filterTo: 'To No.',
      filterSearch: 'Search article',
      filterButton: 'Filter',
      clearFilters: 'Clear filters',
      leerEdicion: 'Read edition',
      emptyTitle: 'No issues found',
      emptyText: 'Try changing the search filters.',
      errorTitle: 'We could not load previous issues',
      errorText: 'We are having a temporary problem. Please try again in a few minutes.',
    },
    reader: {
      title: (id) => `VETAS Magazine No. ${id}`,
      page: 'Page',
      of: 'of',
      prev: 'Previous page',
      next: 'Next page',
      pages: 'Pages',
      contents: 'In this issue',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      fullscreen: 'Full screen',
      exitFullscreen: 'Exit full screen',
      share: 'Copy link to this page',
      copied: 'Link copied',
      links: 'Highlight links',
      pdf: 'Download PDF',
      close: 'Close',
      goTo: 'Go to page',
      visit: (name) => `Visit ${name}`,
      visitGeneric: 'Open link',
      index: 'Index',
      notFoundTitle: 'We could not find that issue',
      notFoundText: 'The issue may not exist, or the link may be incomplete.',
      errorTitle: 'We couldn’t load the magazine',
      errorText: 'We’re having a temporary issue. Please try again in a few minutes.',
      allIssues: 'See all issues',
      noscript: 'JavaScript is needed to read the magazine with the page turner. In the meantime, you can view the pages one by one:',
      slider: 'Slide to change page',
    },
    fairsTitle: 'International wood and furniture trade shows',
    fairsDescription:
      'Calendar of international trade shows and events for the wood and furniture industry: dates, countries and official websites.',
    fairsSearch: 'Search by name or country…',
    fairsSearchButton: 'Search',
    fairsClear: 'Clear',
    fairsAll: 'See all trade shows',
    fairsCount: (n) => (n === 1 ? '1 trade show' : `${n} trade shows`),
    fairsWebsite: 'Website',
    fairsCountry: 'Country',
    fairsEmpty: 'No trade shows found matching your search.',
    fairsEmptyHint: 'Try another name or country, or see the full calendar.',
    newsTitle: 'Wood and furniture industry news',
    newsDescription:
      'The latest news from the forestry, wood and furniture sectors across Latin America, published by VETAS.',
    readMore: 'Read article',
    latest: 'More news',
    page: 'Page',
    prev: 'Previous',
    next: 'Next',
    source: 'Source',
    related: 'Keep reading',
    prevArticle: 'Previous article',
    nextArticle: 'Next article',
    gallery: 'Image gallery',
    notFoundTitle: 'We could not find that article',
    notFoundText: 'It may have been unpublished, or the link may be incomplete.',
    backToNews: 'See all news',
    errorTitle: 'We could not load the news',
    errorText: 'We are having a temporary problem. Please try again in a few minutes.',
    footerRights: 'All rights reserved.',
    footerDesign: 'Design & Development',
    footerAbout: 'About us',
    footerPrivacy: 'Privacy Policy',
    footerTerms: 'Terms of Use',
    footerContact: 'Contact',
    officeLatam: 'Latin America',
    officeBrazil: 'Brazil',
    language: 'Language',
    skip: 'Skip to content',
  },
  br: {
    htmlLang: 'pt-BR',
    locale: 'pt-BR',
    siteName: 'VETAS',
    navHome: 'Inicio',
    navMagazine: 'Revista VETAS',
    navFurniture: 'Revista Mueble & Decoracion',
    navGuide: 'Guia de Fornecedores',
    navNews: 'Novidades',
    navFairs: 'Feiras',
    company: {
      about: 'Sobre a empresa',
      originalLanguage: 'Texto no idioma original',
      products: 'Produtos',
      all: 'Todos',
      featured: 'Destaque',
      videos: 'Vídeos',
      news: 'Novidades',
      locations: 'Localizações',
      location: 'Localização',
      howToGet: 'Como chegar',
      viewMap: 'Ver no mapa',
      website: 'Site',
      call: 'Ligar',
      whatsapp: 'WhatsApp',
      message: 'Enviar uma consulta',
      contactCompany: 'Entre em contato com a empresa',
      followUs: 'Redes',
      viewCatalog: 'Ver catálogo',
      viewVideo: 'Ver vídeo',
      playVideo: 'Reproduzir vídeo',
      close: 'Fechar',
      prev: 'Anterior',
      next: 'Próximo',
      filterBy: 'Filtrar por categoria',
      previewNotice: 'Pré-visualização: esta empresa não está ativa e não é exibida ao público.',
      inactiveTitle: 'Esta empresa não tem informações publicadas',
      inactiveText: 'Você pode procurar outras empresas do setor no cadastro de fornecedores.',
      goToGuide: 'Ir para o cadastro de fornecedores',
      notFoundTitle: 'Não encontramos essa empresa',
      notFoundText: 'Pode ter sido removida ou o link pode estar incompleto.',
      errorTitle: 'Não foi possível carregar a empresa',
      errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
      readNews: 'Ler notícia',
      more: 'Ver mais',
      less: 'Ver menos',
      form: {
        title: 'Enviar uma consulta',
        email: 'Email',
        company: 'Empresa',
        name: 'Nome',
        phone: 'Telefone',
        country: 'País',
        selectCountry: 'Escolha um país',
        inquiry: 'Consulta',
        send: 'Enviar mensagem',
        sending: 'Enviando…',
        success: 'Sua mensagem foi enviada com sucesso!',
        errorGeneric: 'Não foi possível enviar a mensagem. Verifique os dados e tente novamente.',
        errorCaptcha: 'Não foi possível verificar que você é uma pessoa. Tente novamente.',
        errorTooMany: 'Você enviou várias mensagens seguidas. Tente novamente mais tarde.',
        errorUnavailable: 'O formulário não está disponível no momento. Tente novamente em alguns minutos.',
        required: 'Preencha este campo',
      },
    },
    guia: {
      title: 'Cadastro Internacional da Indústria Madeireira',
      description:
        'Equipamentos, ferragens, ferramentas, materiais, madeiras e máquinas: encontre fornecedores da indústria da madeira e do móvel em toda a América Latina.',
      subtitle: 'Equipamentos, Ferragens, Ferramentas, Materiais, Madeiras e Máquinas',
      search: 'Pesquisar no cadastro',
      searchButton: 'Pesquisar',
      searchPlaceholder: 'Pesquisar empresas ou produtos…',
      clear: 'Limpar',
      count: (n) => (n === 1 ? '1 empresa' : `${n} empresas`),
      companies: 'Empresas',
      filterByProduct: 'Filtrar por produto',
      filterByCountry: 'Filtrar por país',
      allProducts: 'Todos os produtos',
      allCountries: 'Todos os países',
      viewCompany: 'Ver empresa',
      empty: 'Não encontramos empresas com este filtro.',
      emptyHint: 'Tente outro produto ou país, ou volte para a categoria completa.',
      backToDirectory: 'Voltar ao cadastro',
      breadcrumbHome: 'Cadastro',
      notFoundTitle: 'Não encontramos essa categoria',
      notFoundText: 'O link pode estar incompleto ou a categoria pode não existir mais.',
      errorTitle: 'Não foi possível carregar o guia',
      errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
      searchResultsFor: (q) => `Resultados para "${q}"`,
      searchEmpty: (q) => `Não encontramos empresas ou produtos para "${q}".`,
      searchHint: 'Pesquise por nome da empresa, produto ou material.',
    },
    search: {
      title: 'Pesquisar na VETAS',
      description: 'Pesquise empresas, produtos, notícias e edições da revista da indústria madeireira e moveleira.',
      navLabel: 'Pesquisar no site',
      placeholder: 'Pesquisar produtos, empresas, notícias...',
      button: 'Pesquisar',
      resultsFor: (q) => `Resultados da pesquisa para "${q}"`,
      companiesTitle: 'Empresas e produtos',
      newsTitle: 'Notícias',
      magazineTitle: 'Revista VETAS',
      categoriesTitle: 'Categorias do guia',
      viewCompany: 'Ver empresa',
      emptyTitle: 'Nenhum resultado encontrado',
      emptyText: 'Não encontramos nenhum resultado para sua pesquisa.',
      suggestions: [
        'Verifique a ortografia das palavras de pesquisa',
        'Tente palavras mais gerais ou sinônimos',
        'Use menos palavras para ampliar a pesquisa',
      ],
      browseHome: 'página inicial',
      browseGuide: 'Guia de Fornecedores',
      errorTitle: 'Não foi possível fazer a pesquisa',
      errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
    },
    home: {
      title: 'VETAS - O mundo da madeira e do móvel',
      description:
        'A revista líder da indústria madeireira e moveleira na América Latina. Notícias, empresas, feiras e guia madeireiro.',
      sectionEdiciones: 'Últimas edições e recursos',
      badgeRevista: 'Revista',
      badgeGuia: 'Guia',
      ctaRevista: 'Ler edição',
      ctaGuia: 'Ler guia',
      verEdicionesAnteriores: 'Veja as edições anteriores',
      productosTitle: 'Produtos em Destaque',
      verProducto: 'Ver produto',
      noticiasTitle: 'Notícias',
      leerNoticia: 'Ler notícia',
      feriasTitle: 'Feiras e Eventos',
      verMasFerias: 'Ver mais feiras',
      videosTitle: 'Vídeos',
      verEmpresa: 'Ver empresa',
      avisoAlt: 'Anúncio',
      aboutTitle: 'Quem somos',
      aboutText: 'Desde 1980, o meio líder da indústria florestal, madeireira e moveleira em toda a América.',
      aboutCta: 'Saiba mais',
      contactTitle: 'Contato',
      contactText: 'Tem uma dúvida ou quer ser parceiro da VETAS? Fale conosco.',
      contactCta: 'Fale conosco',
      advertiserLogin: 'Painel de anunciantes',
      errorTitle: 'Não foi possível carregar o início',
      errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
    },
    revistasAnteriores: {
      title: 'Edições Anteriores',
      description: 'Explore a coleção completa da Revista VETAS, com filtros por ano, número da edição e matérias.',
      filterYear: 'Ano',
      filterFrom: 'De N°',
      filterTo: 'Até N°',
      filterSearch: 'Buscar matéria',
      filterButton: 'Filtrar',
      clearFilters: 'Limpar filtros',
      leerEdicion: 'Ler edição',
      emptyTitle: 'Nenhuma revista encontrada',
      emptyText: 'Tente mudar os filtros de busca.',
      errorTitle: 'Não foi possível carregar as edições anteriores',
      errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
    },
    reader: {
      title: (id) => `Revista VETAS N°${id}`,
      page: 'Página',
      of: 'de',
      prev: 'Página anterior',
      next: 'Próxima página',
      pages: 'Páginas',
      contents: 'Nesta edição',
      zoomIn: 'Aproximar',
      zoomOut: 'Afastar',
      fullscreen: 'Tela cheia',
      exitFullscreen: 'Sair da tela cheia',
      share: 'Copiar link desta página',
      copied: 'Link copiado',
      links: 'Destacar links',
      pdf: 'Baixar PDF',
      close: 'Fechar',
      goTo: 'Ir para a página',
      visit: (name) => `Visitar ${name}`,
      visitGeneric: 'Abrir link',
      index: 'Índice',
      notFoundTitle: 'Não encontramos essa edição',
      notFoundText: 'A edição pode não existir ou o link pode estar incompleto.',
      errorTitle: 'Não conseguimos carregar a revista',
      errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
      allIssues: 'Ver todas as edições',
      noscript: 'É necessário JavaScript para ler a revista com o passador de páginas. Enquanto isso, você pode ver as páginas uma a uma:',
      slider: 'Deslize para mudar de página',
    },
    fairsTitle: 'Feiras internacionais da madeira e do móvel',
    fairsDescription:
      'Calendário de feiras e eventos internacionais da indústria da madeira e do móvel: datas, países e sites oficiais.',
    fairsSearch: 'Pesquisar por nome ou país…',
    fairsSearchButton: 'Pesquisar',
    fairsClear: 'Limpar',
    fairsAll: 'Ver todas as feiras',
    fairsCount: (n) => (n === 1 ? '1 feira' : `${n} feiras`),
    fairsWebsite: 'Site',
    fairsCountry: 'País',
    fairsEmpty: 'Nenhuma feira encontrada correspondente à sua pesquisa.',
    fairsEmptyHint: 'Tente outro nome ou país, ou veja o calendário completo.',
    newsTitle: 'Notícias da indústria da madeira e do móvel',
    newsDescription:
      'As últimas notícias dos setores florestal, de madeira e de móveis na América Latina, publicadas pela VETAS.',
    readMore: 'Ler notícia',
    latest: 'Mais notícias',
    page: 'Página',
    prev: 'Anterior',
    next: 'Próxima',
    source: 'Fonte',
    related: 'Continue lendo',
    prevArticle: 'Notícia anterior',
    nextArticle: 'Próxima notícia',
    gallery: 'Galeria de imagens',
    notFoundTitle: 'Não encontramos essa notícia',
    notFoundText: 'Ela pode ter sido despublicada ou o link pode estar incompleto.',
    backToNews: 'Ver todas as notícias',
    errorTitle: 'Não foi possível carregar as notícias',
    errorText: 'Estamos com um problema temporário. Tente novamente em alguns minutos.',
    footerRights: 'Todos os direitos reservados.',
    footerDesign: 'Design & Programação',
    footerAbout: 'Quem somos',
    footerPrivacy: 'Política de Privacidade',
    footerTerms: 'Termos de Uso',
    footerContact: 'Contato',
    officeLatam: 'América Latina',
    officeBrazil: 'Brasil',
    language: 'Idioma',
    skip: 'Ir para o conteúdo',
  },
};

/** Nombre del idioma (en su propio idioma) y código de bandera, como en el menú CGI */
export const LANG_META: Record<Lang, { name: string; flag: string }> = {
  es: { name: 'Español', flag: 'es' },
  en: { name: 'English', flag: 'us' },
  br: { name: 'Português', flag: 'br' },
};

/** Ruta base del lector de revistas en cada idioma (/revista ya es una carpeta con los archivos de las ediciones) */
export const MAGAZINE_BASE: Record<Lang, string> = {
  es: '/revista-digital',
  en: '/en/digital-magazine',
  br: '/br/revista-digital',
};

/** Ruta base de las páginas de empresas en cada idioma */
export const COMPANY_BASE: Record<Lang, string> = {
  es: '/empresas',
  en: '/en/companies',
  br: '/br/empresas',
};

/** Ruta base de la guía en cada idioma. No es "/guia": esa carpeta ya existe (alta de empresas) */
export const GUIA_BASE: Record<Lang, string> = {
  es: '/directorio',
  en: '/en/directory',
  br: '/br/diretorio',
};

/** Página del buscador de la guía, en cada idioma */
export const GUIA_BUSCAR_BASE: Record<Lang, string> = {
  es: '/directorio/buscar',
  en: '/en/directory/search',
  br: '/br/diretorio/pesquisar',
};

/** Página del buscador global del sitio (antes search.cgi), en cada idioma */
/**
 * Página de inicio. En español es la raíz ("/"); en inglés/portugués no había una URL limpia (el CGI
 * viejo solo usaba index.cgi?i=en/br) y "/en"/"/br" a secas ya sirven una página vieja en el servidor,
 * así que se usa un segmento propio como en el resto del sitio.
 */
export const HOME_BASE: Record<Lang, string> = {
  es: '/',
  en: '/en/home',
  br: '/br/inicio',
};

export const REVISTAS_ANTERIORES_BASE: Record<Lang, string> = {
  es: '/revistas-anteriores',
  en: '/en/previous-issues',
  br: '/br/edicoes-anteriores',
};

export const ABOUT_BASE: Record<Lang, string> = {
  es: '/quienes-somos',
  en: '/en/about-us',
  br: '/br/quem-somos',
};

export const MEDIAKIT_BASE: Record<Lang, string> = {
  es: '/media-kit',
  en: '/en/media-kit',
  br: '/br/media-kit',
};

export const VETAS_IA_BASE: Record<Lang, string> = {
  es: '/vetas-ia',
  en: '/en/vetas-ai',
  br: '/br/vetas-ia',
};

export const CONTACT_BASE: Record<Lang, string> = {
  es: '/contacto',
  en: '/en/contact',
  br: '/br/contato',
};

export const UNSUBSCRIBE_BASE: Record<Lang, string> = {
  es: '/baja',
  en: '/en/unsubscribe',
  br: '/br/cancelar',
};

export const SEARCH_BASE: Record<Lang, string> = {
  es: '/buscar',
  en: '/en/search',
  br: '/br/pesquisar',
};

/** Ruta base de las ferias en cada idioma */
export const FAIRS_BASE: Record<Lang, string> = {
  es: '/ferias',
  en: '/en/fairs',
  br: '/br/feiras',
};

/** Ruta base de las noticias en cada idioma */
export const NEWS_BASE: Record<Lang, string> = {
  es: '/noticias',
  en: '/en/news',
  br: '/br/noticias',
};

export const legacyUrl = (path: string, lang: Lang) => `${LEGACY}/${path}${path.includes('?') ? '&' : '?'}i=${lang}`;

export const formatDate = (iso: string | null, lang: Lang): string => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(STRINGS[lang].locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
};

type Precision = 'dia' | 'mes' | 'anio';

/** Nunca lanza: una fecha rara en la base no debe tirar toda la página. */
const toDate = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

const fmt = (lang: Lang, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(STRINGS[lang].locale, { ...opts, timeZone: 'UTC' });

/**
 * Fechas de una feria, localizadas: "7–10 de octubre de 2026", "28 sep – 2 oct 2026".
 * Si el inicio es incompleto se muestra solo lo que se sabe: "2027" o "abril de 2027".
 */
export const formatRange = (inicio: string, fin: string, lang: Lang, precision: Precision = 'dia'): string => {
  const a = toDate(inicio);
  if (!a) return '';
  const b = toDate(fin);
  const full = fmt(lang, { day: 'numeric', month: 'long', year: 'numeric' });

  if (precision !== 'dia') {
    const start = precision === 'anio' ? fmt(lang, { year: 'numeric' }).format(a) : fmt(lang, { month: 'long', year: 'numeric' }).format(a);
    return b && fin > inicio ? `${start} – ${full.format(b)}` : start;
  }
  if (!b || inicio === fin) return full.format(a);
  try {
    return full.formatRange(a, b);
  } catch {
    return `${full.format(a)} – ${full.format(b)}`;
  }
};

export const monthYear = (iso: string, lang: Lang): string => {
  const d = toDate(iso);
  return d ? fmt(lang, { month: 'long', year: 'numeric' }).format(d) : '';
};

export const yearOf = (iso: string, lang: Lang): string => {
  const d = toDate(iso);
  return d ? fmt(lang, { year: 'numeric' }).format(d) : '';
};

export const dayAndMonth = (iso: string, lang: Lang): { day: string; month: string } => {
  const d = toDate(iso);
  if (!d) return { day: '', month: '' };
  return {
    day: fmt(lang, { day: 'numeric' }).format(d),
    month: fmt(lang, { month: 'short' }).format(d).replace('.', ''),
  };
};
