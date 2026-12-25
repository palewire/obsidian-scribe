# Changelog

All notable changes are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.1]

### Fixed

- Likely secrets in tags and links are now removed too. In 0.1.0 only the note text was redacted, so a secret written as a tag or a `[[link]]` was still returned.

## [0.1.0]

First release.

### Added

- Three read-only tools: `obsidian_scribe_check`, `obsidian_scribe_list` and `obsidian_scribe_note`.
- An optional `ignore` setting: file patterns that are never read.
- A bundled skill that learns from a vault into OpenClaw Knowledge, once or on a schedule, following the built-in scribes.
