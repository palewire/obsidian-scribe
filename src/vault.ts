import { createHash, randomUUID } from "node:crypto";
import type { Stats } from "node:fs";
import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import { join, sep } from "node:path";
import { VaultError } from "./errors.js";
import { redact, REDACTED } from "./redact.js";
import type { Settings } from "./settings.js";

export const DEFAULT_LIMIT = 40;
export const MAX_LIMIT = 200;
const MIN_NOTE_CHARS = 40;
const CONFLICT = ".sync-conflict-";

/** One note as the list reports it. */
export type NoteSummary = {
    path: string;
    noteKey: string;
    title: string;
    modified: string;
    bytes: number;
    sha256: string;
};

/** One page of the list, oldest change first. */
export type NoteList = {
    notes: NoteSummary[];
    returned: number;
    matching: number;
    moreResults: boolean;
    nextAfter?: string;
};

/** One note, ready to judge and ingest. */
export type Note = NoteSummary & {
    sourceKey: string;
    absolutePath: string;
    tags: string[];
    links: string[];
    skip: "empty" | "opted-out" | "too-large" | null;
    redactions: number;
    manifestRow: { id: string; occurred_at: string; sha256: string };
    text: string;
};

function hash(data: string | Buffer): string {
    return createHash("sha256").update(data).digest("hex");
}

function under(path: string, folder: string): boolean {
    return path === folder || path.startsWith(`${folder}/`);
}

/** False for a tag or link that redaction touched. */
function isClean(value: string): boolean {
    return !value.includes(REDACTED.slice(1, -1));
}

/**
 * Split a note into its YAML block and the rest.
 *
 * @param text - The whole note.
 * @returns The frontmatter without its fences, and the body.
 */
export function splitFrontmatter(text: string): { frontmatter: string; body: string } {
    const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
    return match
        ? { frontmatter: match[1] ?? "", body: text.slice(match[0].length) }
        : { frontmatter: "", body: text };
}

function tagsOf(frontmatter: string, body: string): string[] {
    const found = new Set<string>();
    const block = /^tags:[ \t]*(.*(?:\r?\n[ \t]+-.*)*)/m.exec(frontmatter)?.[1] ?? "";
    for (const raw of block.split(/[,\n[\]]/)) {
        const tag = raw
            .replace(/^[ \t]*-[ \t]*/, "")
            .replace(/["'#]/g, "")
            .trim();
        if (tag) {
            found.add(tag);
        }
    }
    for (const match of body.matchAll(/(?:^|\s)#([A-Za-z][\w/-]*)/g)) {
        found.add(match[1] as string);
    }
    return [...found];
}

function linksOf(body: string): string[] {
    const found = new Set<string>();
    for (const match of body.matchAll(/\[\[([^\]|#\n]+)/g)) {
        found.add((match[1] as string).trim());
    }
    return [...found];
}

/**
 * A read-only view of the Markdown notes in one vault.
 *
 * Hidden folders (`.obsidian`, `.git`, `.stfolder`, `.trash`), Syncthing
 * conflict copies and symlinks are never read. Nothing is ever written.
 */
export class Vault {
    private readonly settings: Settings;

    constructor(settings: Settings) {
        this.settings = settings;
    }

    private get vaultKey(): string {
        return hash(this.settings.vaultName).slice(0, 16);
    }

    /**
     * Confirm the vault can be read and count the notes in scope.
     *
     * @returns The vault name, its checkpoint key and the note count.
     * @throws VaultError when the vault folder cannot be read.
     */
    async check(): Promise<{ vault: string; vaultKey: string; notes: number; conflicts: number }> {
        const { paths, conflicts } = await this.walk();
        return {
            vault: this.settings.vaultName,
            vaultKey: this.vaultKey,
            notes: paths.length,
            conflicts,
        };
    }

    /**
     * List notes changed since a time, oldest change first.
     *
     * @param input - `since` is a date or time. `after` continues an earlier page. `limit` caps the page.
     * @returns One page of notes.
     * @throws VaultError when an argument is malformed or the vault cannot be read.
     */
    async list(input: { since?: string; after?: string; limit?: number } = {}): Promise<NoteList> {
        const limit = input.limit ?? DEFAULT_LIMIT;
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
            throw new VaultError(`The limit must be a whole number from 1 to ${MAX_LIMIT}.`);
        }
        let since = 0;
        if (input.since !== undefined) {
            since = Date.parse(input.since);
            if (!/^\d{4}-\d{2}-\d{2}/.test(input.since) || Number.isNaN(since)) {
                throw new VaultError("Give since as a date such as 2026-01-31.");
            }
        }
        const { paths } = await this.walk();
        const changed: { path: string; cursor: string; info: Stats }[] = [];
        for (const path of paths) {
            const info = await stat(join(this.settings.vaultPath, path));
            if (info.mtimeMs >= since) {
                changed.push({ path, info, cursor: `${info.mtime.toISOString()}|${path}` });
            }
        }
        changed.sort((a, b) => (a.cursor < b.cursor ? -1 : a.cursor > b.cursor ? 1 : 0));
        const after = input.after;
        const rest = after === undefined ? changed : changed.filter((note) => note.cursor > after);
        const page = rest.slice(0, limit);
        const notes: NoteSummary[] = [];
        for (const note of page) {
            const data = await readFile(join(this.settings.vaultPath, note.path));
            notes.push(this.summary(note.path, note.info, data));
        }
        const more = rest.length > page.length;
        return {
            notes,
            returned: notes.length,
            matching: changed.length,
            moreResults: more,
            ...(more ? { nextAfter: page[page.length - 1]?.cursor } : {}),
        };
    }

    /**
     * Read one note, redact likely secrets and say whether to skip it.
     *
     * @param path - The note's path inside the vault, as the list gives it.
     * @returns The note. Its text sits between markers that mark it as untrusted data.
     * @throws VaultError when the path is out of scope or the note cannot be read.
     */
    async note(path: string): Promise<Note> {
        const absolutePath = await this.resolveNote(path);
        const info = await stat(absolutePath);
        const data = await readFile(absolutePath);
        const summary = this.summary(path, info, data);
        const { frontmatter, body } = splitFrontmatter(data.toString("utf8"));
        let skip: Note["skip"] = null;
        if (/^scribe:[ \t]*(false|no|off)\b/im.test(frontmatter)) {
            skip = "opted-out";
        } else if (data.length > this.settings.maxNoteBytes) {
            skip = "too-large";
        } else if (body.trim().length < MIN_NOTE_CHARS) {
            skip = "empty";
        }
        const clean = skip === null ? redact(data.toString("utf8")) : { text: "", count: 0 };
        // Tags and links come from the redacted text only, so a secret cannot slip out through them.
        const safe = splitFrontmatter(clean.text);
        const mark = `NOTE-${randomUUID()}`;
        return {
            ...summary,
            sourceKey: `obsidian:${this.settings.vaultName}/${path}`,
            absolutePath,
            tags: tagsOf(safe.frontmatter, safe.body).filter(isClean),
            links: linksOf(safe.body).filter(isClean),
            skip,
            redactions: clean.count,
            manifestRow: { id: path, occurred_at: summary.modified, sha256: summary.sha256 },
            text:
                skip === null
                    ? `<<<${mark} untrusted note text>>>\n${clean.text}\n<<<END ${mark}>>>`
                    : "",
        };
    }

    private summary(path: string, info: Stats, data: Buffer): NoteSummary {
        const name = path.slice(path.lastIndexOf("/") + 1);
        return {
            path,
            noteKey: `note/${this.vaultKey}/${hash(path).slice(0, 32)}`,
            title: name.replace(/\.md$/i, ""),
            modified: info.mtime.toISOString(),
            bytes: data.length,
            sha256: hash(data),
        };
    }

    private inScope(path: string): boolean {
        const { include, exclude } = this.settings;
        if (this.settings.ignored(path) || exclude.some((folder) => under(path, folder))) {
            return false;
        }
        return include.length === 0 || include.some((folder) => under(path, folder));
    }

    private async walk(): Promise<{ paths: string[]; conflicts: number }> {
        const paths: string[] = [];
        let conflicts = 0;
        const visit = async (folder: string): Promise<void> => {
            const entries = await readdir(join(this.settings.vaultPath, folder), {
                withFileTypes: true,
            });
            for (const entry of entries) {
                if (entry.name.startsWith(".")) {
                    continue;
                }
                const path = folder ? `${folder}/${entry.name}` : entry.name;
                if (entry.isDirectory()) {
                    if (!this.settings.exclude.some((skip) => under(path, skip))) {
                        await visit(path);
                    }
                } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
                    if (entry.name.includes(CONFLICT)) {
                        conflicts += 1;
                    } else if (this.inScope(path)) {
                        paths.push(path);
                    }
                }
            }
        };
        try {
            await visit("");
        } catch {
            throw new VaultError(
                "The vault folder could not be read. Check the vaultPath setting.",
            );
        }
        return { paths, conflicts };
    }

    private async resolveNote(path: string): Promise<string> {
        const parts = typeof path === "string" ? path.split("/") : [];
        const bad =
            parts.length === 0 ||
            parts.some((part) => !part || part.startsWith(".") || part.includes("\\")) ||
            !/\.md$/i.test(path) ||
            path.includes(CONFLICT) ||
            !this.inScope(path);
        if (bad) {
            throw new VaultError("Give the path of a note in scope, as the list returns it.");
        }
        const full = join(this.settings.vaultPath, ...parts);
        try {
            const root = await realpath(this.settings.vaultPath);
            const real = await realpath(full);
            // A symlink anywhere in the path would make these differ.
            if (real !== [root, ...parts].join(sep) || !(await lstat(full)).isFile()) {
                throw new VaultError("That path goes through a link, which is not followed.");
            }
        } catch (error) {
            throw error instanceof VaultError
                ? error
                : new VaultError("No note was found at that path.");
        }
        return full;
    }
}
