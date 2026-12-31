/** All public pages. Below the limit of 50,000 addresses for one file. */
import type { APIContext } from 'astro';
import { centres, clients, years } from '../lib/data';
import { clientPath, letterPages } from '../lib/client-index';
import { link } from '../lib/paths';

export const GET = ({ site }: APIContext) => {
  const paths = [
    ...[
      '/',
      '/kalkulator/',
      '/minimalna-satnica/',
      '/narucitelji/',
      '/top-narucitelji/',
      '/centri/',
      '/godine/',
      '/problematika/',
      '/podaci/',
      '/o-projektu/',
    ].map(link),
    ...centres.map((c) => link(`/centri/${c.slug}/`)),
    ...years.map((y) => link(`/godine/${y}/`)),
    ...letterPages.map((p) => link(p.path)),
    ...clients.map((c) => clientPath(c.slug)),
  ];
  const urls = paths.map((path) => `<url><loc>${new URL(path, site).href}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
