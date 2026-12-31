import { indexJson } from '../../lib/client-index';

export const GET = () =>
  new Response(indexJson, { headers: { 'Content-Type': 'application/json' } });
