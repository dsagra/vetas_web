/**
 * Saneado del cuerpo HTML de las noticias que se editan desde el panel del admin general (editor con
 * formato). El sitio lo renderiza tal cual (`set:html` en NewsArticleView.astro), así que se filtra acá:
 * se deja el formato (incluido el de las notas viejas: tablas, imágenes, videos, estilos) y se descarta
 * todo lo que pueda ejecutar código (<script>, atributos on*, URLs javascript:).
 */
export const sanearHtmlNoticia = async (html: string): Promise<string> => {
  const sanitize = (await import('sanitize-html')).default;
  return sanitize(html, {
    allowedTags: [
      'p', 'br', 'div', 'span', 'font', 'center', 'hr',
      'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'sub', 'sup', 'small', 'big',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code',
      'ul', 'ol', 'li', 'a', 'img', 'figure', 'figcaption', 'iframe', 'video', 'source',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    ],
    allowedAttributes: {
      '*': ['style', 'class', 'align', 'title'],
      a: ['href', 'target', 'rel', 'name'],
      img: ['src', 'alt', 'width', 'height', 'border', 'loading'],
      iframe: ['src', 'width', 'height', 'frameborder', 'allow', 'allowfullscreen'],
      video: ['src', 'controls', 'width', 'height', 'poster'],
      source: ['src', 'type'],
      font: ['color', 'face', 'size'],
      table: ['width', 'border', 'cellpadding', 'cellspacing', 'bgcolor'],
      td: ['width', 'colspan', 'rowspan', 'valign', 'bgcolor'],
      th: ['width', 'colspan', 'rowspan', 'valign', 'bgcolor'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
    // Se conservan los estilos en línea tal cual vienen (no ejecutan código en navegadores actuales).
    parseStyleAttributes: false,
  });
};

/** true si el HTML no tiene nada visible (el editor vacío deja cosas como "<p><br></p>"). */
export const htmlVacio = (html: string): boolean =>
  !/<(img|iframe|video|table|hr)\b/i.test(html) && !html.replace(/<[^>]*>|&nbsp;| /g, '').trim();
