import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// Fully static through M3; the database is read at build time only. No server adapter.
export default defineConfig({
  output: 'static',
  trailingSlash: 'ignore',
  integrations: [preact()],
});
