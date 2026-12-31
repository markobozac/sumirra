/** Internal link under the folder the site is served from (`base` in astro.config.mjs). */
export const link = (path: string): string => import.meta.env.BASE_URL.replace(/\/$/, '') + path;
