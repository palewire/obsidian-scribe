import { getToolPluginMetadata } from "openclaw/plugin-sdk/tool-plugin";
import { describe, expect, it } from "vitest";
import entry from "./index.js";

describe("obsidian-scribe", () => {
    it("declares its three read-only tools", () => {
        const names = getToolPluginMetadata(entry)?.tools.map((tool) => tool.name);
        expect(names).toEqual([
            "obsidian_scribe_check",
            "obsidian_scribe_list",
            "obsidian_scribe_note",
        ]);
    });
});
