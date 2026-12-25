import { describe, expect, it } from "vitest";
import { ignoreMatcher } from "./ignore.js";

describe("ignoreMatcher", () => {
    it.each([
        ["*.excalidraw.md", "A/B/draw.excalidraw.md", true],
        ["*.excalidraw.md", "A/draw.md", false],
        ["journal*", "Home/Journal 2026.md", true],
        ["digests", "Work/digests/a.md", true],
        ["digests/", "Work/digests/a.md", true],
        ["digests/", "Work/digests", false],
        ["Work/*.md", "Work/a.md", true],
        ["Work/*.md", "Work/sub/a.md", false],
        ["Work/**", "Work/sub/a.md", true],
        ["Work/**/a.md", "Work/a.md", true],
        ["Work/**/a.md", "Work/x/y/a.md", true],
        ["/Todo.md", "Todo.md", true],
        ["/Todo.md", "Home/Todo.md", false],
        ["20??-??-??.md", "Daily/2026-01-31.md", true],
        ["a+(b).md", "a+(b).md", true],
        ["a.md", "axmd", false],
    ])("%s against %s is %s", (pattern, path, expected) => {
        expect(ignoreMatcher([pattern])(path)).toBe(expected);
    });

    it("ignores nothing when unset or empty", () => {
        expect(ignoreMatcher(undefined)("a.md")).toBe(false);
        expect(ignoreMatcher([])("a.md")).toBe(false);
    });

    it.each(["x", [""], ["/"], ["!keep.md"], [7], ["a".repeat(201)], Array(101).fill("a")])(
        "rejects %o",
        (patterns) => {
            expect(() => ignoreMatcher(patterns)).toThrow();
        },
    );
});
