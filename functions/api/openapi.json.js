import { corsHeaders, jsonResponse } from '../_lib/security.js';

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestGet({ request }) {
  const origin = new URL(request.url).origin;
  const prodUrl = 'https://cv.piotrsochnacki.pl';
  const servers =
    origin === prodUrl
      ? [{ url: prodUrl, description: 'Production' }]
      : [
          { url: prodUrl, description: 'Production' },
          { url: origin, description: 'Current deployment' },
        ];
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Piotr Sochnacki — Recruitment AI Agent API',
      version: '1.0.0',
      description:
        'Authenticated REST API for querying verified recruitment information about Piotr Sochnacki (experience, live websites, AI prototypes, stack, and honest boundaries). Built on Cloudflare Pages Functions with server-side Bearer SHA-256 auth, KV rate/budget limits, prompt-injection filtering, and Gemini failover.',
    },
    servers,
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Scoped evaluation token provided separately for recruitment review.',
        },
      },
      schemas: {
        SingleMessageRequest: {
          type: 'object',
          required: ['message'],
          properties: {
            message: {
              type: 'string',
              minLength: 1,
              maxLength: 1000,
              description: 'Single recruitment question in Polish or English.',
            },
            lang: {
              type: 'string',
              enum: ['pl', 'en'],
              description: 'Optional preferred response language.',
            },
          },
          example: {
            message: 'Jakie są mocne strony i ograniczenia Piotra na stanowisko Forward Deployed Engineer?',
            lang: 'pl',
          },
        },
        MultiTurnMessage: {
          type: 'object',
          required: ['role', 'content'],
          properties: {
            role: {
              type: 'string',
              enum: ['user', 'assistant'],
              description: 'Only "user" and "assistant" roles are accepted; external "system" roles are ignored.',
            },
            content: {
              type: 'string',
              minLength: 1,
              maxLength: 1000,
            },
          },
        },
        MultiTurnRequest: {
          type: 'object',
          required: ['messages'],
          properties: {
            messages: {
              type: 'array',
              minItems: 1,
              maxItems: 8,
              items: { $ref: '#/components/schemas/MultiTurnMessage' },
              description: 'Conversation history (trimmed to last 8 messages and 4,000 combined chars).',
            },
            lang: {
              type: 'string',
              enum: ['pl', 'en'],
            },
          },
        },
        ChatResponse: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            grounded: { type: 'boolean' },
            confidence: { type: 'number' },
            suggestedFollowups: {
              type: 'array',
              items: { type: 'string' },
            },
            meta: {
              type: 'object',
              properties: {
                provider: { type: 'string' },
                model: { type: 'string' },
                failoverUsed: { type: 'boolean' },
                latencyMs: { type: 'integer' },
                remainingRequests: { type: 'integer' },
                totalLimit: { type: 'integer' },
                guardrails: {
                  type: 'object',
                  properties: {
                    inputGatePassed: { type: 'boolean' },
                    piiScrubbed: { type: 'boolean' },
                    outputGuardPassed: { type: 'boolean' },
                  },
                },
              },
            },
          },
        },
        HealthResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'ok' },
            service: { type: 'string', example: 'piotr-sochnacki-cv-agent' },
          },
        },
        StatusResponse: {
          type: 'object',
          properties: {
            authenticated: { type: 'boolean' },
            expiresAt: { type: 'string', nullable: true },
            usedRequests: { type: 'integer' },
            remainingRequests: { type: 'integer' },
            totalLimit: { type: 'integer' },
            rpmLimit: { type: 'integer' },
            remainingPerMinute: { type: 'integer' },
            storage: { type: 'string' },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' },
            retryable: { type: 'boolean' },
          },
        },
      },
    },
    paths: {
      '/health': {
        get: {
          summary: 'Public health check',
          security: [],
          responses: {
            200: {
              description: 'Service is healthy',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/HealthResponse' },
                },
              },
            },
          },
        },
      },
      '/api/openapi.json': {
        get: {
          summary: 'Public OpenAPI 3.1 specification',
          security: [],
          responses: {
            200: {
              description: 'OpenAPI JSON document',
            },
          },
        },
      },
      '/api/status': {
        get: {
          summary: 'Verify Bearer token and inspect remaining request budget (does not consume quota)',
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: 'Token is valid and quota info returned',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/StatusResponse' },
                },
              },
            },
            401: {
              description: 'Missing, invalid, or expired Bearer token',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            405: {
              description: 'Method not allowed',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
          },
        },
      },
      '/api/chat': {
        post: {
          summary: 'Ask Piotr Sochnacki’s recruitment AI agent',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  oneOf: [
                    { $ref: '#/components/schemas/SingleMessageRequest' },
                    { $ref: '#/components/schemas/MultiTurnRequest' },
                  ],
                },
              },
            },
          },
          responses: {
            200: {
              description: 'Grounded response from candidate agent',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ChatResponse' },
                },
              },
            },
            400: {
              description: 'Invalid JSON or malformed payload',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            401: {
              description: 'Missing, invalid, or expired Bearer token',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            405: {
              description: 'Method not allowed',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            413: {
              description: 'Message or payload exceeds size limit',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            429: {
              description: 'Per-minute rate limit or total evaluation budget exceeded',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            503: {
              description: 'Upstream AI providers temporarily unavailable (includes Retry-After header)',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
          },
        },
      },
    },
  };

  return jsonResponse(spec, 200, {
    ...corsHeaders(request),
    'Cache-Control': 'public, max-age=300',
  });
}
