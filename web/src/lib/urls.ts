import { GUIA_BASE, NEWS_BASE, type Lang } from './i18n';

export const slugify = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');

export const noticiaUrl = (lang: Lang, id: number, titulo: string) => {
  const slug = slugify(titulo);
  return `${NEWS_BASE[lang]}/${id}${slug ? `-${slug}` : ''}`;
};

export const guiaCategoriaUrl = (lang: Lang, id: number, nombre: string) => {
  const slug = slugify(nombre);
  return `${GUIA_BASE[lang]}/${id}${slug ? `-${slug}` : ''}`;
};

/** "6150-titulo-de-la-nota" -> 6150 */
export const parseId = (param: string | undefined): number | null => {
  const m = /^(\d{1,9})(?:-|$)/.exec(param ?? '');
  return m ? parseInt(m[1], 10) : null;
};

export const stripHtml = (html: string): string =>
  html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export const truncate = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
