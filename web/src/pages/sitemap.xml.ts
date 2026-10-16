import type { APIRoute } from 'astro';
import { getSitemapXml } from '../lib/sitemap';

export const GET: APIRoute = async () => {
  try {
    return new Response(await getSitemapXml(), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=1800' },
    });
  } catch (err) {
    console.error('sitemap.xml falló:', err);
    return new Response('Sitemap no disponible por el momento', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '300', 'Cache-Control': 'no-store' },
    });
  }
};
