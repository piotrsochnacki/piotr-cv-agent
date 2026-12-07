// Single source of truth mirrored from data/profile.json (synced with Piotr Sochnacki's CV)
export const CANDIDATE_PROFILE = {
  schema_version: '1.0',
  candidate: {
    name: 'Piotr Sochnacki',
    headline: 'AI Automation Engineer',
    location: 'Kraków, Poland (remote-first, PL / EU)',
    languages: [
      { language: 'Polish', level: 'Native' },
      { language: 'English', level: 'C1 (Fluent; 11 years living and studying in London)' },
    ],
    links: {
      portfolio: 'https://piotrsochnacki.pl',
      studio: 'https://trylume.pl',
      github: 'https://github.com/piotrsochnacki',
      linkedin: 'https://www.linkedin.com/in/piotrsochnacki',
    },
    summary:
      'AI Automation Engineer combining over 8 years of enterprise operations (Aon, MM Shared Services, Euroclear Bank, Teleperformance) and 11 years living in London with AI-native product building. Bridges business needs and working software: turns operational bottlenecks into clean web apps, automations, and AI workflows using Antigravity and Claude Code paired with strict runtime validation, security guardrails, and clear UX.',
  },
  ai_coding_workflow: {
    daily_tools: ['Antigravity', 'Claude Code', 'Git / GitHub'],
    approach:
      'Works as an AI-native builder: uses Antigravity and Claude Code for rapid prototyping and implementation, while owning requirements discovery, architecture, security boundaries, edge-case testing, runtime JSON validation, and deployment end-to-end. Prioritizes deterministic application guardrails (input gates, schema validation, output checks, failover) over fragile prompt chains.',
  },
  experience: [
    {
      period: 'Jul 2025 – Present',
      role: 'AI Automation Engineer / Founder',
      company: 'TryLume – Digital Automation Project (trylume.pl)',
      highlights: [
        'Designed and deployed a live Edge AI assistant on Cloudflare Pages Functions (strict JSON state machine, 0 ms prompt-injection/XSS input gate, PII/GDPR scrubber, deterministic price gate, DeepSeek-to-Gemini failover, contact-gated async lead scoring via Resend).',
        'Built working AI prototypes and demos covering multi-agent contract/SLA risk triage (TryLume Scope), LLM prompt/model comparison (TryLume Eval), MarTech REST API pipelines (TryLume Ads), and multimodal Voice-to-Action workflows (TryLume Voice).',
        'Built and deployed live production websites (trylume.pl, katarzynatait.pl) and works directly 1:1 with stakeholders from requirements gathering to deployment.',
      ],
      stack: [
        'Antigravity',
        'Claude Code',
        'Cloudflare Workers / Pages / KV',
        'Netlify',
        'Git / GitHub',
        'HTML / CSS / JavaScript',
        'TypeScript',
        'Python',
        'REST APIs',
        'Make.com',
        'n8n',
        'Resend',
        'DeepSeek API',
        'Gemini API',
        'Vertex AI',
        'Docker',
        'Google Cloud Run',
      ],
    },
    {
      period: 'May 2023 – Jun 2025',
      role: 'Strategic Operations Associate',
      company: 'Aon',
      highlights: [
        'Managed stakeholder lifecycles, requirements gathering, briefing documentation, and strategic action-item follow-ups.',
        'Maintained data integrity in high-pressure environments, managing sensitive business data under GDPR rules and NDAs with full compliance.',
        'Analyzed business workflows and processed complex financial reports for leadership and teams with high accuracy.',
      ],
      stack: [
        'Stakeholder Engagement',
        'Requirements Gathering',
        'Data Governance (GDPR & NDA)',
        'Operational Analysis',
      ],
    },
    {
      period: 'Apr 2021 – Apr 2023',
      role: 'Supply Chain & Process Analyst',
      company: 'MM Shared Services',
      highlights: [
        'Analyzed global supply chain workflows and mapped complex logistical operations within a high-volume framework.',
        'Improved time-critical processes and data accuracy by leveraging SAP for supply chain analysis.',
        'Collaborated with international teams to translate business needs into corporate service standards.',
      ],
      stack: ['SAP', 'Supply Chain Analysis', 'Process Mapping', 'Stakeholder Requirements'],
    },
    {
      period: 'Sep 2019 – Mar 2021',
      role: 'Operations & Data Analyst',
      company: 'Euroclear Bank',
      highlights: [
        'Executed high-priority financial data reconciliations and workflows using data processing tools to maintain strict accuracy.',
        'Documented and analyzed strictly regulated workflows aligned with international data standards.',
        'Liaised with global stakeholders to translate operational needs into technical requirements for system reliability.',
      ],
      stack: [
        'Financial Data Reconciliation',
        'Process Documentation',
        'Regulatory Compliance',
        'Ops-to-Tech Liaison',
      ],
    },
    {
      period: 'Nov 2017 – Aug 2019',
      role: 'Operations & Systems Specialist',
      company: 'Teleperformance',
      highlights: [
        'Managed complex logistics data and real-time transaction processing using Sabre GDS and internal systems.',
        'Analyzed and resolved high-pressure operational scenarios while adhering to global security protocols and top-tier KPIs.',
      ],
      stack: ['Sabre GDS', 'Real-Time Transactions', 'Operational Analysis', 'Security Protocols'],
    },
  ],
  projects: [
    {
      name: 'TryLume Edge AI Concierge (trylume.pl)',
      url: 'https://trylume.pl',
      type: 'Live production website & Edge AI assistant',
      description:
        'Production website and deterministic state-machine AI assistant running on Cloudflare Pages Functions with 0 ms input gate, Polish PESEL/IBAN/card PII scrubber, deterministic price gate, self-healing JSON retry, DeepSeek-to-Gemini failover, and contact-gated async lead scoring via Resend.',
      stack: ['Cloudflare Pages Functions', 'HTML / CSS / JavaScript', 'DeepSeek API', 'Gemini API', 'Resend'],
    },
    {
      name: 'katarzynatait.pl',
      url: 'https://katarzynatait.pl',
      type: 'Live production bilingual website',
      description:
        'Fast, lightweight bilingual website built without WordPress and deployed on Cloudflare Workers/Pages.',
      stack: ['HTML / CSS / JavaScript', 'Cloudflare Workers / Pages'],
    },
    {
      name: 'TryLume Voice (Field Voice-to-Action)',
      url: 'https://trylume.pl/project.html?id=voice',
      type: 'Production client deployment (HVAC / installation industry — client name anonymized for third-party privacy)',
      description:
        'Dockerized Gemini multimodal AI app deployed on Google Cloud Run (Audio, Vision, JSON Schema) paired with n8n / Make Voice-to-Action workflows for a client in the HVAC / installation industry. Turns field voice notes and site photos into structured supplier orders, CRM/inventory updates, and PDFs.',
      stack: ['Docker', 'Google Cloud Run', 'Gemini Multimodal (Audio, Vision, JSON Schema)', 'n8n', 'Make.com', 'REST APIs'],
    },
    {
      name: 'TryLume Scope (Multi-Agent Risk Triage Demo)',
      url: 'https://trylume.pl/project.html?id=scope',
      type: 'Working prototype / showcase demo',
      description:
        'Multi-agent project and SLA feasibility prototype pairing parallel LLM analysis roles with deterministic checks and structured GO/NO-GO reporting.',
      stack: ['REST APIs', 'HTML / CSS / JavaScript', 'DeepSeek API', 'Gemini API'],
    },
    {
      name: 'TryLume Eval (LLM Prompt & Cost Comparison Demo)',
      url: 'https://trylume.pl/project.html?id=eval',
      type: 'Working prototype / showcase demo',
      description:
        'Pre-launch testing prototype for comparing prompt and model variants side-by-side on test cases, checking numeric consistency and estimating token costs.',
      stack: ['REST APIs', 'HTML / CSS / JavaScript', 'Prompt Engineering'],
    },
    {
      name: 'TryLume Ads (MarTech & REST API Demo)',
      url: 'https://trylume.pl/project.html?id=ads',
      type: 'Working prototype / showcase demo',
      description:
        'Automated multi-channel campaign generator prototype integrating REST APIs and Resend webhooks with dry-run JSON validation and safe PAUSED draft payloads.',
      stack: ['REST APIs', 'Resend', 'HTML / CSS / JavaScript'],
    },
  ],
  skills: {
    ai_and_automation: [
      'AI-native building with coding agents (Antigravity, Claude Code)',
      'Prompt engineering & structured output design (JSON Schema, state machines, grounding)',
      'Application-level AI security & guardrails (prompt-injection defense, PII scrubbing, rate/cost limits, failover)',
      'Workflow automation & API integrations (Make.com, n8n, REST APIs, webhooks, Resend, DeepSeek API, Gemini API)',
    ],
    engineering_and_infra: [
      'Cloudflare Workers / Pages / KV, Netlify, Git / GitHub (daily production web & edge core)',
      'HTML, CSS, JavaScript, TypeScript, Python (AI-assisted web apps, serverless functions, and prototypes)',
      'REST APIs, webhooks, Resend, and prototype/focused deployments with Docker, Google Cloud Run, Vertex AI, and SQL (as listed in CV)',
    ],
    business_and_client: [
      'Direct client discovery, scoping, and stakeholder communication (PL & EN)',
      'Translating messy business processes (finance, logistics, operations) into clean software',
      'Visual & UX sensibility, rapid prototyping (1–5 days)',
    ],
  },
  education: [
    {
      period: '2010 – 2011',
      program: 'Business & Marketing',
      institution: 'Lewisham College, London',
    },
    {
      period: '2008 – 2010',
      program: 'Uniformed Public Services',
      institution: 'Croydon College, London',
    },
  ],
  limitations_and_boundaries: [
    'Not a traditional senior backend developer writing complex systems purely by hand without tooling — works as an AI-native builder focused on architecture, business logic, API integrations, rapid prototyping, testing, and delivery using Antigravity and Claude Code.',
    'No prior commercial employment inside a software house or large enterprise engineering team yet — background combines over 8 years in enterprise finance/operations (Aon, MM Shared Services, Euroclear Bank, Teleperformance) with live websites, an HVAC client deployment, and AI prototypes.',
    'While Piotr has used Docker, Google Cloud Run, Python, TypeScript, and SQL in focused prototypes and AI-assisted builds (consistent with his CV), large-scale Kubernetes clusters, heavy enterprise DevOps/SRE, native mobile apps (Swift/Kotlin), and Rust are outside his current core focus.',
  ],
  this_recruitment_agent: {
    url: 'https://cv.piotrsochnacki.pl',
    architecture:
      'Cloudflare Pages + Cloudflare Pages Functions (serverless edge) + Cloudflare KV for rate limiting and evaluation budget tracking. KV was chosen as a pragmatic zero-cost edge trade-off for this recruitment scope; because KV is eventually consistent without atomic INCR, Piotr would use Cloudflare Durable Objects or Upstash Redis for strict atomic limits under high parallel concurrency in client production systems.',
    security_and_limits:
      'Server-side Bearer token auth (SHA-256 hash + timing-safe comparison + expiration), 15 req/min rate limit (HTTP 429 + Retry-After), 120-request evaluation budget per token, max 1,000 chars per message (HTTP 413), maxOutputTokens 700, structural Assistant Pre-fill stripping, 0 ms prompt-injection Input Gate, PII Scrubber (PESEL/IBAN/cards/keys), and Output Guard.',
    models_and_cost:
      'Google Gemini multi-model failover chain (gemini-3.5-flash-lite primary with transient 503 retry -> gemini-3.6-flash stable -> gemini-3.8-flash, plus optional cross-provider DeepSeek failover). Returns HTTP 503 + Retry-After if all upstreams fail. The 120-request + 700-token cap keeps total evaluation spend minimal.',
  },
  recruitment_preferences: {
    work_mode: 'Remote (Poland / EU), open to direct client calls and meetings',
    contract: 'B2B (open to setting up JDG / flexible invoicing — details to be discussed)',
    work_style:
      'Prefers pragmatic, high-ownership product and client-facing delivery with fast feedback loops over slow corporate bureaucracy.',
    communication_note:
      'For specific salary expectations, exact start date, or formal contract details (such as existing studio projects like trylume.pl), please discuss directly with Piotr during the interview.',
  },
};
