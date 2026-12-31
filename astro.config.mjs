import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// Fully static through M3; the database is read at build time only. No server adapter.
export default defineConfig({
  site: 'https://markobozac.com',
  base: '/studentski-rad',
  output: 'static',
  trailingSlash: 'ignore',
  // Pages follow the source layout: about 33,000 clients are one file each, without a folder each.
  build: { format: 'preserve' },
  integrations: [preact()],
});
