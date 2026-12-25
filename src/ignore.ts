import { VaultError } from "./errors.js";

const MAX_PATTERNS = 100;
const MAX_LENGTH = 200;

function toRegExp(glob: string): RegExp {
    let source = "";
    for (let index = 0; index < glob.length; index += 1) {
        const char = glob[index] as string;
        if (char === "*" && glob[index + 1] === "*") {
            // "**/" also matches no folder at all.
            const folder = glob[index + 2] === "/";
            source += folder ? "(?:.*/)?" : ".*";
            index += folder ? 2 : 1;
        } else if (char === "*") {
            source += "[^/]*";
        } else if (char === "?") {
            source += "[^/]";
        } else {
            source += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
        }
    }
    return new RegExp(`^${source}$`, "i");
}

/**
 * Build a test for the owner's ignore patterns.
 *
 * A pattern with no slash matches a file or folder name anywhere. A pattern
 * with a slash is matched from the top of the vault. `*` and `?` stay inside
 * one name, `**` crosses folders, a trailing slash means folders only, and
 * matching ignores case. A matched folder ignores everything inside it.
 *
 * @param patterns - The `ignore` setting, or undefined.
 * @returns A function that says whether a note's path in the vault is ignored.
 * @throws VaultError when a pattern is empty, too long or a `!` exception.
 * @example
 * ignoreMatcher(["*.excalidraw.md"])("Drawings/a.excalidraw.md"); // true
 */
export function ignoreMatcher(patterns: unknown): (path: string) => boolean {
    if (patterns === undefined) {
        return () => false;
    }
    if (!Array.isArray(patterns) || patterns.length > MAX_PATTERNS) {
        throw new VaultError(
            `The ignore setting must be a list of up to ${MAX_PATTERNS} patterns.`,
        );
    }
    const rules = patterns.map((item) => {
        const text = typeof item === "string" ? item.trim() : "";
        const foldersOnly = text.endsWith("/");
        const body = text.replace(/^\/+|\/+$/g, "");
        if (!body || text.length > MAX_LENGTH || text.startsWith("!")) {
            throw new VaultError(
                "The ignore setting has a pattern that is empty, too long or starts with !.",
            );
        }
        return {
            regex: toRegExp(body),
            anchored: text.startsWith("/") || body.includes("/"),
            foldersOnly,
        };
    });
    return (path) => {
        const parts = path.split("/");
        return rules.some((rule) =>
            parts.some((part, index) => {
                if (rule.foldersOnly && index === parts.length - 1) {
                    return false;
                }
                return rule.regex.test(rule.anchored ? parts.slice(0, index + 1).join("/") : part);
            }),
        );
    };
}
