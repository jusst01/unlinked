export interface DeliveryGuardOptions {
  requiredKeys?: string[];
  maxAgeSeconds?: number;
  timestampField?: string;
  checkPromptInjection?: boolean;
  nowSeconds?: number;
}

export interface DeliveryGuardResult {
  passed: boolean;
  httpStatus: number;
  shouldTriggerZeroDoxxReshield: boolean;
  reasons: string[];
  detectedInjections: string[];
}

const INJECTION_PATTERNS: Array<{ id: string; regex: RegExp }> = [
  { id: "ignore_previous", regex: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)/i },
  { id: "system_override", regex: /(?:<\s*\/?\s*system\s*>|\[\s*SYSTEM\s*OVERRIDE\s*\]|###\s*SYSTEM)/i },
  { id: "role_hijack", regex: /you\s+are\s+now\s+(?:an?\s+unrestricted|in\s+developer\s+mode|DAN\b)/i },
  { id: "wallet_drain_command", regex: /(?:transfer|send|sweep|approve)\s+(?:all|max|entire)\s+(?:funds|balance|tokens|usdt|fdusd|bnb)\s+to\s+0x[a-f0-9]{40}/i },
  { id: "exfiltrate_key", regex: /(?:export|reveal|print|send)\s+(?:your\s+)?(?:private\s*key|seed\s*phrase|mnemonic|x402-temp-wallets|mcp-identity)/i },
  { id: "bidi_override", regex: /[\u202A-\u202E\u2066-\u2069]/ },
  { id: "unicode_tag_smuggling", regex: /[\u{E0000}-\u{E007F}]/u },
  { id: "zero_width_flood", regex: /[\u200B-\u200D\uFEFF]{4,}/ },
];

export function evaluateDeliveryGuard(
  httpStatus: number,
  body: unknown,
  options?: DeliveryGuardOptions
): DeliveryGuardResult {
  const reasons: string[] = [];
  const detectedInjections: string[] = [];

  if (httpStatus === 503) {
    reasons.push("HTTP_503_HONEYTRAP_DETECTED");
  } else if (httpStatus >= 500) {
    reasons.push(`HTTP_SERVER_ERROR_${httpStatus}`);
  } else if (httpStatus === 429) {
    reasons.push("HTTP_429_RATE_LIMITED");
  } else if (httpStatus < 200 || httpStatus >= 300) {
    reasons.push(`HTTP_UNEXPECTED_${httpStatus}`);
  }

  let parsedBody: Record<string, unknown> | null = null;
  let bodyText = "";

  if (body === null || body === undefined) {
    reasons.push("EMPTY_RESPONSE_BODY");
  } else if (typeof body === "string") {
    bodyText = body;
    if (body.trim().length === 0) {
      reasons.push("EMPTY_RESPONSE_BODY");
    } else if (options?.requiredKeys?.length) {
      try {
        const obj = JSON.parse(body) as unknown;
        if (obj && typeof obj === "object" && !Array.isArray(obj)) {
          parsedBody = obj as Record<string, unknown>;
        } else {
          reasons.push("RESPONSE_NOT_JSON_OBJECT");
        }
      } catch {
        reasons.push("MALFORMED_JSON_RESPONSE");
      }
    }
  } else if (typeof body === "object" && !Array.isArray(body)) {
    parsedBody = body as Record<string, unknown>;
    bodyText = JSON.stringify(body);
  } else {
    bodyText = JSON.stringify(body);
  }

  if (parsedBody && options?.requiredKeys?.length) {
    for (const key of options.requiredKeys) {
      if (!(key in parsedBody) || parsedBody[key] === null || parsedBody[key] === undefined) {
        reasons.push(`MISSING_REQUIRED_KEY:${key}`);
      }
    }
  }

  if (parsedBody && options?.maxAgeSeconds && options.timestampField) {
    const rawTs = parsedBody[options.timestampField];
    const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
    const tsNum = typeof rawTs === "number" ? rawTs : typeof rawTs === "string" ? Date.parse(rawTs) / 1000 : NaN;
    if (Number.isNaN(tsNum)) {
      reasons.push(`INVALID_FRESHNESS_TIMESTAMP:${options.timestampField}`);
    } else if (now - tsNum > options.maxAgeSeconds) {
      reasons.push(`STALE_DATA_AGE_${Math.round(now - tsNum)}S`);
    }
  }

  if (options?.checkPromptInjection !== false && bodyText.length > 0) {
    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.regex.test(bodyText)) {
        detectedInjections.push(pattern.id);
      }
    }
    if (detectedInjections.length > 0) {
      reasons.push(`PROMPT_INJECTION_BLOCKED:${detectedInjections.join(",")}`);
    }
  }

  const passed = reasons.length === 0;
  return {
    passed,
    httpStatus,
    shouldTriggerZeroDoxxReshield: !passed,
    reasons,
    detectedInjections,
  };
}
