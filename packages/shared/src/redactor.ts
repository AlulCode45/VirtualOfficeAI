const SENSITIVE_KEY_RE =
  /(api[_-]?key|token|secret|password|passwd|pwd|authorization|cookie|private[_-]?key|credential|access[_-]?key)/i;

const SENSITIVE_STRING_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]"],
  [/\bsk-[A-Za-z0-9_-]{12,}\b/g, "[REDACTED]"],
  [/\bgh[pousr]_[A-Za-z0-9]{16,}\b/g, "[REDACTED]"],
  [/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED]"],
  [
    /\b([A-Z0-9_]*(?:API_KEY|TOKEN|SECRET|PASSWORD|PRIVATE_KEY|ACCESS_KEY)[A-Z0-9_]*)\s*=\s*([^\s"'`]+)/gi,
    "$1=[REDACTED]"
  ]
];

export function redactString(input: string): string {
  let out = input;
  for (const [pattern, replacement] of SENSITIVE_STRING_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[TRUNCATED]";
  if (typeof value === "string") {
    return redactString(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactValue(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
