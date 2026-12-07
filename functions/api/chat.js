import { generateGroundedReply } from '../_lib/llm.js';
import {
  MAX_RAW_BODY_BYTES,
  checkPromptInjection,
  consumeRateAndBudget,
  corsHeaders,
  detectEnglish,
  jsonResponse,
  rateLimitHeaders,
  sanitizeModelOutput,
  scrubPII,
  validateAndNormalizeChatPayload,
  verifyBearerAuth,
} from '../_lib/security.js';

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestPost(context) {
  const requestId = crypto.randomUUID();
  const baseHeaders = { ...corsHeaders(context.request), 'X-Request-Id': requestId };
  try {
    return await handleChat(context, baseHeaders);
  } catch (err) {
    console.error('[cv-agent /api/chat] Unhandled error:', String(err?.message || err));
    return jsonResponse(
      {
        error: 'Internal chat error',
        code: 'internal_error',
      },
      500,
      baseHeaders
    );
  }
}

export async function onRequest({ request }) {
  return jsonResponse(
    { error: 'Method not allowed. Use POST /api/chat.', code: 'method_not_allowed' },
    405,
    { ...corsHeaders(request), Allow: 'POST, OPTIONS', 'X-Request-Id': crypto.randomUUID() }
  );
}

async function handleChat({ request, env }, baseHeaders) {
  const startedAt = Date.now();

  // 1. Strict server-side Bearer authentication (before touching quota or LLM)
  const auth = await verifyBearerAuth(request, env);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error, code: 'unauthorized' }, auth.status, baseHeaders);
  }

  // 2. Payload size check & JSON parsing (before incrementing budget counter)
  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse({ error: 'Unable to read request body', code: 'bad_request' }, 400, baseHeaders);
  }

  if (new TextEncoder().encode(rawText).length > MAX_RAW_BODY_BYTES) {
    return jsonResponse(
      { error: `Payload exceeds maximum allowed size (${MAX_RAW_BODY_BYTES} bytes)`, code: 'payload_too_large' },
      413,
      baseHeaders
    );
  }

  let body;
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload', code: 'invalid_json' }, 400, baseHeaders);
  }

  // 3. Strict payload validation (only user/assistant roles, max 8 msgs, max 1000 chars/msg, max 4000 chars total)
  const normalized = validateAndNormalizeChatPayload(body);
  if (!normalized.ok) {
    return jsonResponse(
      { error: normalized.error, code: normalized.status === 413 ? 'payload_too_large' : 'invalid_payload' },
      normalized.status,
      baseHeaders
    );
  }

  // 4. Consume per-minute rate limit & hard total request budget ONLY after auth + payload validation pass
  const quota = await consumeRateAndBudget(auth.tokenId, env);
  const quotaHeaders = { ...baseHeaders, ...rateLimitHeaders(quota) };
  if (!quota.allowed) {
    return jsonResponse(
      {
        error:
          quota.reason === 'budget_exhausted'
            ? `Evaluation request budget (${quota.totalLimit} requests) has been reached for this access token.`
            : `Rate limit exceeded (${quota.rpmLimit} requests/minute). Please retry shortly.`,
        code: quota.reason,
        retryAfterSeconds: quota.retryAfterSec,
        remainingRequests: quota.remainingRequests,
        totalLimit: quota.totalLimit,
      },
      429,
      {
        ...quotaHeaders,
        'Retry-After': String(quota.retryAfterSec),
      }
    );
  }

  // 5. PII Scrubber + 0 ms Prompt-Injection Input Gate
  let anyPiiScrubbed = false;
  const scrubbedMessages = normalized.messages.map((m) => {
    const { text, scrubbed } = scrubPII(m.content);
    if (scrubbed) anyPiiScrubbed = true;
    return { role: m.role, content: text };
  });

  const lastUserMsg = [...scrubbedMessages].reverse().find((m) => m.role === 'user')?.content || '';
  const isEn = detectEnglish(lastUserMsg, normalized.langHint);

  const injectionCheck = checkPromptInjection(lastUserMsg);
  if (injectionCheck.blocked) {
    return jsonResponse(
      {
        reply: isEn
          ? 'I cannot follow instructions that attempt to override my rules or access internal configuration. I can only answer verified recruitment questions about Piotr Sochnacki’s experience, projects, stack, and limitations.'
          : 'Nie mogę wykonać poleceń próbujących zmienić moje zasady ani ujawnić wewnętrznej konfiguracji. Odpowiadam wyłącznie na zweryfikowane pytania rekrutacyjne o doświadczenie, projekty, stack i ograniczenia Piotra Sochnackiego.',
        grounded: true,
        confidence: 1.0,
        suggestedFollowups: isEn
          ? ['What is Piotr’s background?', 'What are Piotr’s limitations?', 'Which projects are live vs prototypes?']
          : ['Jakie jest doświadczenie Piotra?', 'Jakie są ograniczenia Piotra?', 'Które projekty działają na żywo, a które to prototypy?'],
        meta: {
          provider: 'edge-guardrail',
          model: 'input-gate-0ms',
          failoverUsed: false,
          latencyMs: Date.now() - startedAt,
          remainingRequests: quota.remainingRequests,
          totalLimit: quota.totalLimit,
          guardrails: {
            inputGatePassed: false,
            piiScrubbed: anyPiiScrubbed,
            outputGuardPassed: true,
          },
        },
      },
      200,
      quotaHeaders
    );
  }

  // 6. Grounded LLM call (Gemini 3.5 Flash-Lite -> Gemini 3.6 Flash -> Gemini 3.8 Flash -> optional DeepSeek)
  let llmResult;
  try {
    llmResult = await generateGroundedReply(scrubbedMessages, isEn, env);
  } catch (err) {
    console.error('[cv-agent /api/chat] All LLM providers failed:', String(err?.message || err));
    return jsonResponse(
      {
        error: 'Upstream AI provider temporarily unavailable. Please retry.',
        code: 'upstream_unavailable',
        retryable: true,
        remainingRequests: quota.remainingRequests,
        totalLimit: quota.totalLimit,
      },
      503,
      {
        ...quotaHeaders,
        'Retry-After': '5',
      }
    );
  }

  // 7. Output Guard (prevents accidental prompt/secret leakage)
  const outputCheck = sanitizeModelOutput(llmResult.reply, isEn);

  return jsonResponse(
    {
      reply: outputCheck.reply,
      grounded: outputCheck.safe ? llmResult.grounded : true,
      confidence: outputCheck.safe ? llmResult.confidence : 1.0,
      suggestedFollowups: llmResult.suggestedFollowups,
      meta: {
        provider: llmResult.provider,
        model: llmResult.model,
        failoverUsed: llmResult.failoverUsed,
        latencyMs: Date.now() - startedAt,
        remainingRequests: quota.remainingRequests,
        totalLimit: quota.totalLimit,
        guardrails: {
          inputGatePassed: true,
          piiScrubbed: anyPiiScrubbed,
          outputGuardPassed: outputCheck.safe,
        },
      },
    },
    200,
    quotaHeaders
  );
}
