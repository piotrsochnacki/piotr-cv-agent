import { corsHeaders, jsonResponse } from '../_lib/security.js';

export async function onRequest({ request }) {
  return jsonResponse(
    { error: 'Not found', code: 'not_found' },
    404,
    { ...corsHeaders(request), 'X-Request-Id': crypto.randomUUID() }
  );
}
