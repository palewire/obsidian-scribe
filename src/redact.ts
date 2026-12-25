const PATTERNS: RegExp[] = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    /\bsk-[A-Za-z0-9_-]{20,}/g,
    /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
    /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
    /\bAKIA[0-9A-Z]{16}\b/g,
    /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
    /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/g,
    /\b(?:api[_-]?key|token|secret|password|passwd)\b\s*[:=]\s*["']?[^\s"']{8,}["']?/gi,
];

export const REDACTED = "[REDACTED]";

/**
 * Replace things that look like live secrets. This is a safety net, not a guarantee.
 *
 * @param text - Note text.
 * @returns The text with matches replaced, and how many were replaced.
 * @example
 * redact("password: hunter2hunter2").count; // 1
 */
export function redact(text: string): { text: string; count: number } {
    let count = 0;
    let out = text;
    for (const pattern of PATTERNS) {
        out = out.replace(pattern, () => {
            count += 1;
            return REDACTED;
        });
    }
    return { text: out, count };
}
