import { basename, isAbsolute, resolve } from "node:path";
import { VaultError } from "./errors.js";
import { ignoreMatcher } from "./ignore.js";

/** The plugin settings as OpenClaw hands them over, before they are checked. */
export type PluginConfig = {
    vaultPath?: string;
    vaultName?: string;
    include?: string[];
    exclude?: string[];
    ignore?: string[];
    maxNoteBytes?: number;
};

/** Checked settings with defaults filled in. */
export type Settings = {
    vaultPath: string;
    vaultName: string;
    include: string[];
    exclude: string[];
    ignored: (path: string) => boolean;
    maxNoteBytes: number;
};

export const VAULT_ENV_VAR = "OBSIDIAN_VAULT_PATH";
export const DEFAULT_MAX_NOTE_BYTES = 200_000;

function folders(value: unknown, name: string): string[] {
    if (value === undefined) {
        return [];
    }
    if (!Array.isArray(value)) {
        throw new VaultError(`The ${name} setting must be a list of folders.`);
    }
    return value.map((item) => {
        const folder = typeof item === "string" ? item.trim().replace(/^\/+|\/+$/g, "") : "";
        if (!folder || folder.split("/").some((part) => part === ".." || part === ".")) {
            throw new VaultError(
                `The ${name} setting has an entry that is not a folder in the vault.`,
            );
        }
        return folder;
    });
}

/**
 * Check the plugin config and fill in defaults.
 *
 * @param config - The raw plugin config, or undefined when nothing is set.
 * @param env - The environment to read. Defaults to the process environment.
 * @returns Checked settings.
 * @throws VaultError when no vault is named or a setting is malformed.
 * @example
 * parseSettings({ vaultPath: "/notes/My Vault" }).vaultName; // "My Vault"
 */
export function parseSettings(
    config: PluginConfig | undefined,
    env: Record<string, string | undefined> = process.env,
): Settings {
    const path = (config?.vaultPath ?? env[VAULT_ENV_VAR] ?? "").trim();
    if (!path) {
        throw new VaultError(
            `No vault is set. Set vaultPath in the plugin config, or ${VAULT_ENV_VAR} in the Gateway environment.`,
        );
    }
    if (!isAbsolute(path)) {
        throw new VaultError("The vaultPath setting must be a full path.");
    }
    const maxNoteBytes = config?.maxNoteBytes ?? DEFAULT_MAX_NOTE_BYTES;
    if (!Number.isInteger(maxNoteBytes) || maxNoteBytes < 1000 || maxNoteBytes > 1_000_000) {
        throw new VaultError(
            "The maxNoteBytes setting must be a whole number from 1000 to 1000000.",
        );
    }
    const vaultPath = resolve(path);
    return {
        vaultPath,
        vaultName: config?.vaultName?.trim() || basename(vaultPath),
        include: folders(config?.include, "include"),
        exclude: folders(config?.exclude, "exclude"),
        ignored: ignoreMatcher(config?.ignore),
        maxNoteBytes,
    };
}
