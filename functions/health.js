import { corsHeaders, jsonResponse } from './_lib/security.js';

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestGet({ request }) {
  return jsonResponse(
    {
      status: 'ok',
      service: 'piotr-sochnacki-cv-agent',
    },
    200,
    corsHeaders(request)
  );
}
