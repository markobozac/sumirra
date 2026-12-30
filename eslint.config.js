import js from '@eslint/js';
import ts from 'typescript-eslint';
import astro from 'eslint-plugin-astro';

export default ts.config(
  { ignores: ['dist/', '.astro/', 'test-results/', 'playwright-report/', 'SC Izvje*/'] },
  js.configs.recommended,
  ts.configs.recommended,
  astro.configs.recommended,
);
