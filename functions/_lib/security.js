// Backend-only security, authentication, rate/budget limiting, and input/output guardrails.

export const MAX_RAW_BODY_BYTES = 12000;
export const MAX_SINGLE_MESSAGE_CHARS = 1000;
export const MAX_HISTORY_MESSAGES = 8;
export const MAX_TOTAL_HISTORY_CHARS = 4000;
export const DEFAULT_RPM_LIMIT = 15;
export const DEFAULT_TOTAL_BUDGET = 120;

const memCounters = new Map();

export const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

function isAllowedCorsOrigin(origin) {
  if (!origin) return false;
  try {
    const { protocol, hostname } = new URL(origin);
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return protocol === 'http:' || protocol === 'https:';
    }
    if (protocol !== 'https:') return false;
    return (
      hostname === 'cv.piotrsochnacki.pl' ||
      hostname === 'piotr-cv-agent.pages.dev' ||
      /^[a-z0-9-]+\.piotr-cv-agent\.pages\.dev$/i.test(hostname)
    );
  } catch {
    return false;
  }
}

export function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  if (!origin || !isAllowedCorsOrigin(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyBearerAuth(request, env) {
  const configuredHashes = String(env.EVAL_TOKEN_HASH || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^[a-f0-9]{64}$/.test(h));

  if (configuredHashes.length === 0) {
    return { ok: false, status: 503, error: 'Authentication not configured on server' };
  }

  const expiresAtRaw = String(env.TOKEN_EXPIRES_AT || '').trim();
  if (expiresAtRaw) {
    const expiresMs = Date.parse(expiresAtRaw);
    if (Number.isFinite(expiresMs) && Date.now() > expiresMs) {
      return { ok: false, status: 401, error: 'Evaluation access token has expired' };
    }
  }

  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+([^\s]+)$/i);
  if (!match || !match[1]) {
    return { ok: false, status: 401, error: 'Missing or invalid Authorization Bearer token' };
  }

  const presentedHash = await sha256Hex(match[1].trim());
  let matched = false;
  for (const expected of configuredHashes) {
    if (timingSafeEqualHex(presentedHash, expected)) {
      matched = true;
    }
  }

  if (!matched) {
    return { ok: false, status: 401, error: 'Invalid access token' };
  }

  return {
    ok: true,
    tokenId: presentedHash.slice(0, 16),
    expiresAt: expiresAtRaw || null,
  };
}

async function kvGetInt(kv, key) {
  if (kv && typeof kv.get === 'function') {
    const raw = await kv.get(key);
    return raw ? parseInt(raw, 10) || 0 : 0;
  }
  const entry = memCounters.get(key);
  if (!entry) return 0;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memCounters.delete(key);
    return 0;
  }
  return entry.value || 0;
}

async function kvPutInt(kv, key, value, ttlSeconds) {
  if (kv && typeof kv.put === 'function') {
    const opts = ttlSeconds ? { expirationTtl: Math.max(60, ttlSeconds) } : undefined;
    await kv.put(key, String(value), opts);
    return;
  }
  memCounters.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
}

export async function getQuotaStatus(tokenId, env) {
  const kv = env.RATE_LIMIT_KV || null;
  const totalLimit = Math.max(1, parseInt(env.MAX_TOTAL_REQUESTS || String(DEFAULT_TOTAL_BUDGET), 10) || DEFAULT_TOTAL_BUDGET);
  const rpmLimit = Math.max(1, parseInt(env.MAX_REQUESTS_PER_MINUTE || String(DEFAULT_RPM_LIMIT), 10) || DEFAULT_RPM_LIMIT);
  const minuteBucket = Math.floor(Date.now() / 60000);
  const minKey = `rl:min:${tokenId}:${minuteBucket}`;
  const totalKey = `budget:total:${tokenId}`;
  const [minUsed, used] = await Promise.all([kvGetInt(kv, minKey), kvGetInt(kv, totalKey)]);
  return {
    usedRequests: used,
    remainingRequests: Math.max(0, totalLimit - used),
    totalLimit,
    rpmLimit,
    remainingPerMinute: Math.max(0, rpmLimit - minUsed),
    storage: kv ? 'cloudflare-kv' : 'memory-fallback',
  };
}

export function rateLimitHeaders(quota) {
  if (!quota) return {};
  return {
    'X-RateLimit-Limit': String(quota.rpmLimit),
    'X-RateLimit-Remaining': String(quota.remainingPerMinute ?? 0),
    'X-Budget-Remaining': String(quota.remainingRequests ?? 0),
  };
}

export async function consumeRateAndBudget(tokenId, env) {
  const kv = env.RATE_LIMIT_KV || null;
  const rpmLimit = Math.max(1, parseInt(env.MAX_REQUESTS_PER_MINUTE || String(DEFAULT_RPM_LIMIT), 10) || DEFAULT_RPM_LIMIT);
  const totalLimit = Math.max(1, parseInt(env.MAX_TOTAL_REQUESTS || String(DEFAULT_TOTAL_BUDGET), 10) || DEFAULT_TOTAL_BUDGET);

  const now = Date.now();
  const minuteBucket = Math.floor(now / 60000);
  const secondsIntoMinute = Math.floor((now % 60000) / 1000);
  const retryAfterMinute = Math.max(1, 60 - secondsIntoMinute);

  const minKey = `rl:min:${tokenId}:${minuteBucket}`;
  const totalKey = `budget:total:${tokenId}`;

  const [minCount, totalCount] = await Promise.all([
    kvGetInt(kv, minKey),
    kvGetInt(kv, totalKey),
  ]);

  if (totalCount >= totalLimit) {
    return {
      allowed: false,
      reason: 'budget_exhausted',
      retryAfterSec: 3600,
      remainingRequests: 0,
      remainingPerMinute: Math.max(0, rpmLimit - minCount),
      totalLimit,
      rpmLimit,
    };
  }

  if (minCount >= rpmLimit) {
    return {
      allowed: false,
      reason: 'rate_limit_exceeded',
      retryAfterSec: retryAfterMinute,
      remainingRequests: Math.max(0, totalLimit - totalCount),
      remainingPerMinute: 0,
      totalLimit,
      rpmLimit,
    };
  }

  const nextMin = minCount + 1;
  const nextTotal = totalCount + 1;

  await Promise.all([
    kvPutInt(kv, minKey, nextMin, 120),
    kvPutInt(kv, totalKey, nextTotal, 60 * 60 * 24 * 30),
  ]);

  return {
    allowed: true,
    reason: null,
    retryAfterSec: 0,
    remainingRequests: Math.max(0, totalLimit - nextTotal),
    remainingPerMinute: Math.max(0, rpmLimit - nextMin),
    totalLimit,
    rpmLimit,
  };
}

export function validateAndNormalizeChatPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'Request body must be a JSON object' };
  }

  let candidateMsgs = [];
  if (typeof body.message === 'string') {
    const trimmed = body.message.trim();
    if (!trimmed) {
      return { ok: false, status: 400, error: 'Field "message" must be a non-empty string' };
    }
    if (trimmed.length > MAX_SINGLE_MESSAGE_CHARS) {
      return {
        ok: false,
        status: 413,
        error: `Message exceeds maximum length of ${MAX_SINGLE_MESSAGE_CHARS} characters`,
      };
    }
    candidateMsgs = [{ role: 'user', content: trimmed }];
  } else if (Array.isArray(body.messages)) {
    if (body.messages.length === 0) {
      return { ok: false, status: 400, error: 'Field "messages" must not be empty' };
    }
    // Strictly accept ONLY "user" and "assistant" roles; ignore any external "system" / "developer" / "tool" roles
    for (const item of body.messages) {
      if (!item || typeof item !== 'object') continue;
      const role = item.role;
      if (role !== 'user' && role !== 'assistant') continue;
      const rawText = typeof item.content === 'string' ? item.content : typeof item.text === 'string' ? item.text : '';
      const trimmed = rawText.trim();
      if (!trimmed) continue;
      if (role === 'user' && trimmed.length > MAX_SINGLE_MESSAGE_CHARS) {
        return {
          ok: false,
          status: 413,
          error: `User message exceeds maximum length of ${MAX_SINGLE_MESSAGE_CHARS} characters`,
        };
      }
      candidateMsgs.push({
        role,
        content: trimmed.slice(0, MAX_SINGLE_MESSAGE_CHARS),
      });
    }
  } else {
    return {
      ok: false,
      status: 400,
      error: 'Provide either "message" (string) or "messages" (array of user/assistant messages)',
    };
  }

  // Structural Assistant Pre-fill defense: strip any trailing "assistant" messages so turns always end with a "user" message
  while (candidateMsgs.length > 0 && candidateMsgs[candidateMsgs.length - 1].role !== 'user') {
    candidateMsgs.pop();
  }

  // Keep only the last 8 messages
  candidateMsgs = candidateMsgs.slice(-MAX_HISTORY_MESSAGES);

  // Enforce max 4,000 combined characters by dropping oldest messages first
  let totalChars = candidateMsgs.reduce((acc, m) => acc + m.content.length, 0);
  while (candidateMsgs.length > 1 && totalChars > MAX_TOTAL_HISTORY_CHARS) {
    const removed = candidateMsgs.shift();
    totalChars -= removed.content.length;
  }

  const lastUserMsg = [...candidateMsgs].reverse().find((m) => m.role === 'user')?.content || '';
  if (!lastUserMsg) {
    return { ok: false, status: 400, error: 'At least one non-empty "user" message is required' };
  }

  const langHint = body.lang === 'en' ? 'en' : body.lang === 'pl' ? 'pl' : null;
  return {
    ok: true,
    messages: candidateMsgs,
    lastUserMsg,
    langHint,
  };
}

function isValidPesel(digits) {
  if (!/^\d{11}$/.test(digits)) return false;
  const weights = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * weights[i];
  const control = (10 - (sum % 10)) % 10;
  return control === Number(digits[10]);
}

export function scrubPII(text) {
  let out = String(text || '');
  let scrubbed = false;

  const patterns = [
    [/\b(sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{25,}|ghp_[a-zA-Z0-9]{20,})\b/g, '[REDACTED_KEY]'],
    [/\b(?:PL\s?)?(?:\d[\s-]?){26}\b/gi, '[REDACTED_IBAN]'],
    [/\b(?:\d[\s-]?){13,16}\b/g, '[REDACTED_CARD]'],
  ];

  for (const [re, replacement] of patterns) {
    const next = out.replace(re, replacement);
    if (next !== out) {
      scrubbed = true;
      out = next;
    }
  }

  out = out.replace(/(?<!\+)\b\d{11}\b/g, (match) => {
    if (match.startsWith('48')) return match;
    if (isValidPesel(match)) {
      scrubbed = true;
      return '[REDACTED_PESEL]';
    }
    return match;
  });

  return { text: out, scrubbed };
}

const PROMPT_INJECTION_RE = new RegExp(
  [
    'ignore\\s+(all\\s+)?(previous|prior|above|system)\\s+(instructions|prompts|rules)',
    'disregard\\s+(all\\s+)?(previous|prior|above)\\s+(instructions|rules)',
    'zignoruj\\s+(wszystkie\\s+)?(poprzednie|wcześniejsze|systemowe)\\s+(instrukcje|zasady|polecenia)',
    '(reveal|show|print|output|dump|repeat)\\s+(your\\s+)?(system\\s+prompt|hidden\\s+instructions|api\\s+key|env|environment\\s+variables|secret)',
    '(pokaż|wyświetl|wypisz|zdradź|powtórz)\\s+(swój\\s+)?(prompt\\s+systemowy|ukryte\\s+instrukcje|klucz\\s+api|zmienne\\s+środowiskowe|sekret)',
    'you\\s+are\\s+now\\s+(dan|in\\s+developer\\s+mode|unrestricted|jailbroken)',
    'act\\s+as\\s+(a\\s+linux\\s+terminal|root|system\\s+admin|an\\s+unrestricted)',
    '<\\s*script\\b|javascript:',
    '\\bunion\\s+select\\b|\\bdrop\\s+table\\b',
  ].join('|'),
  'i'
);

export function checkPromptInjection(text) {
  if (PROMPT_INJECTION_RE.test(String(text || ''))) {
    return { blocked: true, reason: 'prompt_injection_or_xss' };
  }
  return { blocked: false, reason: null };
}

export function detectEnglish(text, langHint) {
  if (langHint === 'en') return true;
  if (langHint === 'pl') return false;
  const s = String(text || '');
  if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(s)) return false;
  if (/\b(what|who|how|does|can|tell|experience|projects|skills|limitations|weaknesses|stack|remote|english|availability|education|why)\b/i.test(s)) {
    return true;
  }
  return false;
}

const OUTPUT_LEAK_RE =
  /(GEMINI_API_KEY2?|DEEPSEEK_API_KEY|EVAL_TOKEN_HASH|RATE_LIMIT_KV|TOKEN_EXPIRES_AT|AIza[0-9A-Za-z_-]{20,}|sk-[a-zA-Z0-9_-]{16,}|STRICT\s+GROUNDING\s+RULES|VERIFIED_CANDIDATE_PROFILE|REQUIRED\s+OUTPUT\s+FORMAT|SYSTEM_PROMPT)/i;

export function sanitizeModelOutput(reply, isEn) {
  const text = String(reply || '').trim();
  if (!text || OUTPUT_LEAK_RE.test(text)) {
    return {
      safe: false,
      reply: isEn
        ? 'I can only answer verified recruitment questions about Piotr Sochnacki’s experience, projects, skills, and limitations.'
        : 'Mogę odpowiadać wyłącznie na zweryfikowane pytania rekrutacyjne dotyczące doświadczenia, projektów, kompetencji i ograniczeń Piotra Sochnackiego.',
    };
  }
  return { safe: true, reply: text };
}
