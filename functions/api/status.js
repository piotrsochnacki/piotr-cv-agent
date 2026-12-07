import { corsHeaders, getQuotaStatus, jsonResponse, rateLimitHeaders, verifyBearerAuth } from '../_lib/security.js';

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestGet({ request, env }) {
  const requestId = crypto.randomUUID();
  const baseHeaders = { ...corsHeaders(request), 'X-Request-Id': requestId };
  try {
    const auth = await verifyBearerAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ error: auth.error, code: 'unauthorized' }, auth.status, baseHeaders);
    }

    const quota = await getQuotaStatus(auth.tokenId, env);
    return jsonResponse(
      {
        authenticated: true,
        expiresAt: auth.expiresAt,
        ...quota,
      },
      200,
      { ...baseHeaders, ...rateLimitHeaders(quota) }
    );
  } catch (err) {
    console.error('[cv-agent /api/status] Error:', String(err?.message || err));
    return jsonResponse({ error: 'Internal server error', code: 'internal_error' }, 500, baseHeaders);
  }
}

export async function onRequest({ request }) {
  return jsonResponse(
    { error: 'Method not allowed. Use GET /api/status.', code: 'method_not_allowed' },
    405,
    { ...corsHeaders(request), Allow: 'GET, OPTIONS', 'X-Request-Id': crypto.randomUUID() }
  );
}
