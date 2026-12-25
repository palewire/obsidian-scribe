# Turn Learn from Obsidian on, change it or turn it off

Do this from the owner's own chat. A scheduled scribe keeps the private Knowledge access, workspace and model of the chat that set it up. A job made any other way may run with no Knowledge access and fail every time.

The built-in Scribes tab lists only Knowledge's own scribes, so this one appears on the Automations page.

## Ask for, with these defaults

- Start from: the last 7 days, the last 30 days (default), today, or all notes.
- Schedule: daily at 5:00 AM in the owner's time zone.
- Folders to leave out (`exclude`), and optionally file patterns to leave out (`ignore`, such as `journal*`). Suggest leaving out anything private, such as journals, health or money notes.

Folders, patterns and the vault path are plugin settings (`plugins.entries.obsidian-scribe.config`), not part of the run message. Changing config needs the owner's say-so. Use the same `vaultName` on every machine that reads the same vault.

## Steps

1. `knowledge_status`: private scope and writes enabled, or stop.
2. `obsidian_scribe_check`, and tell the owner the note count.
3. Check for an existing automation with declaration key `obsidian-scribe:ongoing`. Change it instead of adding a second.
4. Create an automation: name `Scribe · Learn from Obsidian`, that declaration key, `sessionTarget: "current"`, no delivery, a 30-minute timeout, and this message with the blanks filled in:

```text
Scheduled run of the Knowledge scribe "Learn from Obsidian". Don't ask questions: nobody is watching this turn.

Settings:
- Start date: <YYYY-MM-DD or all>
- Each run: ingest up to 8 notes, examine up to 60.
- Time zone: <IANA zone>

Read the obsidian-scribe skill and follow references/scribe-run.md exactly.
```

5. Offer to run it now, and read the run's reply. A job is not proven until one run has saved a checkpoint and ended with a `Scribe status:` line. The status column alone is not proof.

For a one-time run, do the run in this chat with the same settings and don't schedule anything.

## Turn off

Remove or disable the automation. Saved knowledge and the checkpoint stay.
