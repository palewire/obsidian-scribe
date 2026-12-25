# Learn from Obsidian: one run

Nobody is watching. Don't ask questions. End with a status line.

The run message gives the **start date** (or `all`), how many notes to **ingest** (default 8) and **examine** (default 60), and the owner's **time zone**.

## 0. Access and tools

1. `knowledge_status`. Go on only when the scope is private and writes are enabled. A never-written store reports `unprovisioned` and is created by the first write. Otherwise stop: `Scribe status: failed — this session has no private Knowledge access; turn the scribe on again from the owner's own chat`.
2. `obsidian_scribe_check`. On failure stop: `Scribe status: failed — <error>`. Note `vaultKey`, and report `conflicts` if it is not zero.
3. Find the `knowledge-source-ingest` folder: `openclaw skills info knowledge-source-ingest --json`, field `baseDir`. It can take 10 seconds or more, so wait for it. Never guess the path.

## 1. Checkpoint

Use `knowledge_scribe_checkpoint` with `scribe: "obsidian"` and the time zone on every call. Never keep progress in a Knowledge page or a vault file.

- `meta/<vaultKey>`: `{start, vault, listedThrough}`. `start` is fixed on the first run.
- `<noteKey>`: `{sha256, outcome, path, tries}`. `outcome` is `ingested`, `unchanged`, `skipped (<reason>)` or `failed (<reason>)`.

Entries don't expire. `record` replaces a whole entry, so carry fields forward.

## 2. List

`obsidian_scribe_list` with `since`:

- first run: the start date, or nothing for `all`;
- later runs: three days before `listedThrough`, and never before `start` unless it is `all`. The overlap catches notes that another machine synced late.

Follow `nextAfter` until `moreResults` is false. Read the checkpoint entries for those `noteKey`s in batches of at most 100.

A note is **settled** when its entry has the same `sha256` and the outcome is `ingested`, `unchanged`, `skipped`, or `failed` with `tries` 3 or more. Skip settled notes without fetching them.

## 3. Fetch and judge

Oldest change first, until the ingest or examine number is reached.

1. `obsidian_scribe_note`. If `skip` is set, record `skipped (<skip>)` and go on.
2. Decide whether it holds something worth remembering: a decision, a commitment, a preference, a plan, or news about a person, project, company or place. If you have `decision_evaluate`, ask it; otherwise judge. Task lists with nothing but open items, templates, clippings of other people's writing and scratch text are routine. Record `skipped (routine)`.

## 4. Ingest one note at a time

1. Search Knowledge first. Much of a vault may already be there from another import. Reconcile with what exists; don't save a second copy of a fact.
2. Source identity: one canonical `source` page per vault (`source_role: canonical`, `provider: obsidian`, `source_key: obsidian:<vault>`). The note's key is the tool's `sourceKey`.
3. Retain the original. `knowledge_attach_file` reads only inside the workspace, so work in a folder made with `mktemp -d .knowledge-obsidian.XXXXXX` there, and remove it when the run ends however it ends. With `redactions` 0, copy `absolutePath` in and check its SHA-256 matches. Otherwise write the returned text without the marker lines and label it a redacted copy.
4. Write the `manifestRow` as one JSON line. Run `<baseDir>/scripts/source-manifest.mjs snapshot --provider obsidian --source-key <sourceKey> --completeness complete` with coverage from the start of the note's modified day to now, then `source-manifest.mjs plan` against earlier snapshots of this key.
5. Route the content through `knowledge-ingest`, with `knowledge-entities` for people, projects and companies. Follow `publish.md`: State rewritten in place, dated claims, stable citations. The file's modified time says when the note was saved, not when events happened.
6. Publish the snapshot page `Obsidian snapshot · <title> · <date>`, read it back, then record the checkpoint entry. Never record before that check passes.

A failure on one note records `failed (<reason>)` with `tries` raised by one, and the run goes on. Three failed notes in a row stop the run.

A note that was deleted or renamed does not remove anything from Knowledge.

## 5. Finish

Set `listedThrough` to the `modified` time of the last note examined, or to now if every listed note was dealt with. It must not pass a note that failed and has fewer than 3 `tries`: use that note's `modified` time instead, so the next run lists it again. Then end with one line:

`Scribe status: on — <examined> examined, <ingested> ingested, <skipped> skipped, <failed> failed, <left> left`

For a one-time run use `done` in place of `on`. Use `needs attention` when notes were waiting, none were ingested and something in the run stopped them. When nothing changed at all, reply exactly `NO_REPLY`. On a failure you can't get past, the first line is `AUTOMATION_FAILED` followed by the reason. Give counts only, never note titles or content.
