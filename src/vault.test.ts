import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redact } from "./redact.js";
import { parseSettings, type PluginConfig } from "./settings.js";
import { splitFrontmatter, Vault } from "./vault.js";

const LONG = "This is a made-up note with enough words to count.";
let root: string;
let outside: string;

async function put(path: string, text: string, day: string) {
    const full = join(root, path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, text);
    const time = new Date(`${day}T12:00:00Z`);
    await utimes(full, time, time);
}

const vault = (extra: PluginConfig = {}) =>
    new Vault(parseSettings({ vaultPath: root, vaultName: "Test", ...extra }, {}));

beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "vault-"));
    outside = await mkdtemp(join(tmpdir(), "outside-"));
    await put(
        "Work/Plan.md",
        `---\ntags: [alpha, "beta"]\n---\n${LONG} [[Other Note|x]] #gamma`,
        "2026-02-01",
    );
    await put("Work/Keys.md", `${LONG}\npassword: hunter2hunter2`, "2026-02-02");
    await put("Home/Private.md", `---\nscribe: false\n---\n${LONG}`, "2026-02-03");
    await put("Home/Stub.md", "too short", "2026-02-04");
    await put("Home/Big.md", "x".repeat(2000), "2026-02-05");
    await put(".obsidian/hidden.md", LONG, "2026-02-06");
    await put("Work/Plan.sync-conflict-20260101-AAAA.md", LONG, "2026-02-06");
    await put("Work/notes.txt", LONG, "2026-02-06");
    await writeFile(join(outside, "secret.md"), LONG);
    await symlink(join(outside, "secret.md"), join(root, "Work", "link.md"));
    await symlink(outside, join(root, "linked-folder"));
});

afterAll(async () => {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
});

describe("check and list", () => {
    it("counts only real notes in scope and reports conflict copies", async () => {
        const result = await vault().check();
        expect(result).toMatchObject({ vault: "Test", notes: 5, conflicts: 1 });
        expect(result.vaultKey).toMatch(/^[0-9a-f]{16}$/);
    });

    it("lists oldest first and pages with a cursor", async () => {
        const first = await vault().list({ limit: 2 });
        expect(first.notes.map((n) => n.path)).toEqual(["Work/Plan.md", "Work/Keys.md"]);
        expect(first).toMatchObject({ matching: 5, moreResults: true });
        const second = await vault().list({ limit: 10, after: first.nextAfter });
        expect(second.notes.map((n) => n.title)).toEqual(["Private", "Stub", "Big"]);
        expect(second.moreResults).toBe(false);
        expect(second.nextAfter).toBeUndefined();
    });

    it("filters by date and folders", async () => {
        expect((await vault().list({ since: "2026-02-04" })).returned).toBe(2);
        expect((await vault({ include: ["Work"] }).list()).returned).toBe(2);
        expect((await vault({ exclude: ["/Home/"] }).list()).returned).toBe(2);
    });

    it.each([{ limit: 0 }, { limit: 201 }, { since: "yesterday" }, { since: "2026-99-99" }])(
        "rejects %o",
        async (input) => {
            await expect(vault().list(input)).rejects.toThrow();
        },
    );

    it("says when the vault cannot be read", async () => {
        const missing = new Vault(parseSettings({ vaultPath: join(root, "nope") }, {}));
        await expect(missing.check()).rejects.toThrow("could not be read");
    });
});

describe("note", () => {
    it("returns marked text, tags, links and a manifest row", async () => {
        const note = await vault().note("Work/Plan.md");
        expect(note.sourceKey).toBe("obsidian:Test/Work/Plan.md");
        expect(note.tags).toEqual(["alpha", "beta", "gamma"]);
        expect(note.links).toEqual(["Other Note"]);
        expect(note.skip).toBeNull();
        expect(note.text).toContain("untrusted note text");
        expect(note.manifestRow).toEqual({
            id: note.path,
            occurred_at: note.modified,
            sha256: note.sha256,
        });
    });

    it("redacts likely secrets", async () => {
        const note = await vault().note("Work/Keys.md");
        expect(note.redactions).toBe(1);
        expect(note.text).not.toContain("hunter2");
    });

    it.each([
        ["Home/Private.md", "opted-out"],
        ["Home/Stub.md", "empty"],
        ["Home/Big.md", "too-large"],
    ])("skips %s as %s and returns no text", async (path, reason) => {
        const note = await vault({ maxNoteBytes: 1500 }).note(path);
        expect(note.skip).toBe(reason);
        expect(note.text).toBe("");
    });

    it.each([
        "../secret.md",
        "/etc/passwd.md",
        ".obsidian/hidden.md",
        "Work/notes.txt",
        "Work/Plan.sync-conflict-20260101-AAAA.md",
        "Work//Plan.md",
        "Work\\Plan.md",
        "",
        "Work/missing.md",
    ])("refuses %s", async (path) => {
        await expect(vault().note(path)).rejects.toThrow();
    });

    it("refuses links and excluded folders", async () => {
        await expect(vault().note("Work/link.md")).rejects.toThrow("link");
        await expect(vault().note("linked-folder/secret.md")).rejects.toThrow("link");
        await expect(vault({ exclude: ["Work"] }).note("Work/Plan.md")).rejects.toThrow("in scope");
        await expect(vault().note(5 as unknown as string)).rejects.toThrow("in scope");
    });
});

describe("secrets outside the body text", () => {
    it("keeps them out of tags, links and everything else returned", async () => {
        const key = `sk-${"a".repeat(30)}`;
        const token = `ghp_${"b".repeat(30)}`;
        await put(
            "Odd/Leak.md",
            `---\ntags: [${key}, fine]\n---\n${LONG} [[${token}]] [[Real Note]] #${key}`,
            "2026-02-07",
        );
        const note = await vault().note("Odd/Leak.md");
        expect(JSON.stringify(note)).not.toContain(key);
        expect(JSON.stringify(note)).not.toContain(token);
        expect(note.tags).toEqual(["fine"]);
        expect(note.links).toEqual(["Real Note"]);
        await put("Odd/Huge.md", `[[${token}]] ${"x".repeat(2000)}`, "2026-02-07");
        const skipped = await vault({ maxNoteBytes: 1000 }).note("Odd/Huge.md");
        expect(JSON.stringify(skipped)).not.toContain(token);
        await rm(join(root, "Odd"), { recursive: true });
    });
});

describe("ignore patterns", () => {
    it("leaves matching notes out of the list and refuses to fetch them", async () => {
        const limited = vault({ ignore: ["*key*", "Home/"] });
        expect((await limited.list()).notes.map((n) => n.path)).toEqual(["Work/Plan.md"]);
        expect((await limited.check()).notes).toBe(1);
        await expect(limited.note("Work/Keys.md")).rejects.toThrow("in scope");
    });
});

describe("settings", () => {
    it("reads the environment and names the folder", () => {
        const settings = parseSettings(undefined, { OBSIDIAN_VAULT_PATH: "/notes/My Vault/" });
        expect(settings).toMatchObject({ vaultName: "My Vault", maxNoteBytes: 200_000 });
    });

    it.each<PluginConfig>([
        {},
        { vaultPath: "relative" },
        { vaultPath: "/v", maxNoteBytes: 5 },
        { vaultPath: "/v", include: "x" as unknown as string[] },
        { vaultPath: "/v", exclude: ["a/../b"] },
        { vaultPath: "/v", exclude: [3 as unknown as string] },
    ])("rejects %o", (config) => {
        expect(() => parseSettings(config, {})).toThrow();
    });
});

describe("helpers", () => {
    it("leaves a note without frontmatter alone", () => {
        expect(splitFrontmatter("hello")).toEqual({ frontmatter: "", body: "hello" });
    });

    it.each([
        `sk-${"a".repeat(30)}`,
        `ghp_${"a".repeat(30)}`,
        `AKIA${"A".repeat(16)}`,
        `Bearer ${"a".repeat(30)}`,
        ["BEGIN", "END"].map((edge) => `-----${edge} ${"PRIVATE"} KEY-----`).join("\nabc\n"),
    ])("redacts a made-up secret shaped like %s", (text) => {
        expect(redact(text).count).toBe(1);
    });
});
