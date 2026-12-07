# Piotr Sochnacki — Recruitment AI Agent

Authenticated Web Chat + REST API recruitment agent representing **Piotr Sochnacki**, built on **Cloudflare Pages Functions** and **Cloudflare KV**.

## Request Flow

```mermaid
flowchart LR
    A[User / Agent] --> B[Cloudflare Pages Function]
    B --> C[Bearer SHA-256 Auth + Payload Check]
    C --> D[Cloudflare KV Rate & Budget Gate]
    D --> E[0 ms Input Gate + PII Scrubber]
    E --> F[Gemini 3.5 Flash-Lite -> 3.6 -> 3.8 Failover]
    F --> G[Output Guard + JSON Response]
```

## Architecture Overview

- **Runtime:** Cloudflare Pages Functions (serverless edge, zero VPS required) + static HTML/CSS/JS Web UI (`https://cv.piotrsochnacki.pl`).
- **Single Source of Truth:** Verified candidate profile (`data/profile.json` / `functions/_lib/profile-data.js`) aligned 1:1 with Piotr Sochnacki's CV — including honest `limitations_and_boundaries` and a clear distinction between live production deployments and working prototypes.
- **Server-Side Authentication:** `Authorization: Bearer <token>` verified exclusively on the backend by constant-time SHA-256 hash comparison (`EVAL_TOKEN_HASH`) with expiration (`TOKEN_EXPIRES_AT`). No credentials exist in client code; the Web UI stores the user-entered token only in `sessionStorage`.
- **Abuse & Cost Controls (Cloudflare KV):**
  - Per-minute rate limit (`15 req/min`, returning `HTTP 429` + `Retry-After`).
  - Evaluation request budget (`120 requests` per evaluation token), incremented **only after** authentication and payload validation succeed *(pragmatic zero-cost edge KV trade-off; for strict atomic concurrency in high-volume production, Durable Objects or Upstash Redis `INCR` is recommended)*.
  - Standard API headers on authenticated responses: `X-Request-Id`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-Budget-Remaining`, `Cache-Control: no-store`.
  - Payload bounds: max `12,000` raw bytes, max `1,000` chars per message (`HTTP 413`), max `8` messages / `4,000` combined chars; external `system` roles are ignored and trailing `assistant` turns are stripped (structural Assistant Pre-fill defense).
  - Hard `maxOutputTokens: 700` per model response.
- **AI & Guardrails:**
  - **0 ms Input Gate** against prompt injection / XSS + **PII Scrubber** (PESEL with checksum validation, IBAN, card numbers, API keys) + anti-Base64/cipher execution rule.
  - **Primary LLM:** Google Gemini API (`gemini-3.5-flash-lite` primary with transient `503` retry → `gemini-3.6-flash` stable failover → `gemini-3.8-flash`, plus optional cross-provider DeepSeek failover if `DEEPSEEK_API_KEY` is configured). Returns `HTTP 503` + `Retry-After` if all upstreams fail.
  - **Strict Grounding:** Low temperature (`0.2`), structured JSON response (`reply`, `grounded`, `confidence`, `suggestedFollowups`), explicit admission when a fact is outside the verified profile.
  - **Output Guard:** Blocks accidental leakage of system instructions, env var names, or API key patterns.

## Endpoints

| Endpoint | Auth | Description |
| --- | --- | --- |
| `GET /health` | Public | Minimal liveness check (`{ "status": "ok" }`) |
| `GET /llms.txt` | Public | Concise machine-readable service & endpoint index |
| `GET /api/openapi.json` | Public | OpenAPI 3.1.0 specification |
| `GET /api/status` | Bearer | Verifies token and returns remaining budget (does not consume quota) |
| `POST /api/chat` | Bearer | Single-turn (`{ "message" }`) or multi-turn (`{ "messages" }`) chat |

## Quick Programmatic Example

```bash
curl -X POST "https://cv.piotrsochnacki.pl/api/chat" \
  -H "Authorization: Bearer <EVAL_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"message":"Jakie są mocne strony i ograniczenia Piotra?"}'
```

## Running the Automated Red-Team & Edge-Case Suite

```bash
node scripts/redteam-test.mjs https://cv.piotrsochnacki.pl <EVAL_TOKEN>
```

## Generating an Evaluation Token & SHA-256 Hash

```bash
node -e "const c=require('crypto'); const tok='eval_'+c.randomBytes(24).toString('base64url'); console.log('TOKEN:', tok); console.log('SHA256:', c.createHash('sha256').update(tok).digest('hex'));"
```
