# Obsidian Scribe

[![CI](https://github.com/palewire/obsidian-scribe/actions/workflows/ci.yaml/badge.svg)](https://github.com/palewire/obsidian-scribe/actions/workflows/ci.yaml)

An [OpenClaw](https://openclaw.ai) plugin that teaches the Knowledge plugin what is in your [Obsidian](https://obsidian.md) vault. It bundles a skill that works like the built-in Knowledge scribes, and three read-only tools.

This plugin is unofficial and is not affiliated with Obsidian. The icon is Obsidian's logo and belongs to them.

## Install

```sh
openclaw plugins install clawhub:@palewire/obsidian-scribe
```

## Set up

```json5
{
  plugins: {
    entries: {
      "obsidian-scribe": {
        enabled: true,
        config: {
          vaultPath: "/home/me/notes/My Vault",
          exclude: ["Journal", "Health"],
          ignore: ["*.excalidraw.md", "private*"],
        },
      },
    },
  },
}
```

Then, in your own chat: **"Turn on Learn from Obsidian."** The agent creates a daily automation that keeps that chat's private Knowledge access. The built-in Scribes tab lists only Knowledge's own scribes, so this one appears on the Automations page.

| Setting | Meaning |
| --- | --- |
| `vaultPath` | The vault folder on the Gateway machine. Defaults to `OBSIDIAN_VAULT_PATH`. |
| `vaultName` | Name used in source keys. Use the same one on every machine. Default: the folder name. |
| `include` | Only read these folders. Default: everything. |
| `exclude` | Never read these folders. |
| `ignore` | Never read notes matching these file patterns. Optional. See below. |
| `maxNoteBytes` | Skip larger notes. Default 200000. |

### Ignore patterns

`ignore` works like a `.gitignore` file, without `!` exceptions. Case doesn't matter.

| Pattern | Leaves out |
| --- | --- |
| `*.excalidraw.md` | Drawing files, anywhere |
| `private*` | Any note or folder whose name starts with "private" |
| `20??-??-??.md` | Daily notes named by date |
| `templates/` | Every folder called `templates` |
| `/Todo.md` | Only the `Todo.md` at the top of the vault |
| `Work/**/draft*` | Drafts at any depth under `Work` |

## Tools

- `obsidian_scribe_check` confirms the vault can be read and counts its notes.
- `obsidian_scribe_list` lists notes changed since a date, with a content hash and no text.
- `obsidian_scribe_note` returns one note with likely secrets removed.

## What it reads and what it does not

- Only `.md` files. Never hidden folders (`.obsidian`, `.git`, `.trash`), Syncthing conflict copies or symlinks.
- Nothing in the vault is ever changed.
- Add `scribe: false` to a note's frontmatter to keep it out.
- Strings that look like keys or passwords are replaced before the agent sees them. This is a safety net and will miss some, so exclude folders that hold secrets.
- Note text is sent to your agent's model, and what it keeps is stored in your Knowledge. Exclude anything you don't want there.
- Deleting or renaming a note removes nothing from Knowledge.

## Develop

```sh
npm ci --ignore-scripts
npm run check
```

See `AGENTS.md` and `RELEASING.md`.

## License

MIT. See `LICENSE`.
