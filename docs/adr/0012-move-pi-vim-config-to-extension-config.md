---
number: 12
title: Move pi-vim config to extension-config
date: 2026-12-29
status: accepted
links:
- target: 9
  kind: supersedes
- target: 8
  kind: amends
tags:
- config
---

# 12. Move pi-vim config to extension-config

Date: 2026-12-29

## Status

Accepted

Supersedes
[9. Store pi-vim config in extension config files](0009-store-pi-vim-config-in-extension-config-files.md)

Amends [8. Rename to pi-vim](0008-rename-to-pi-vim.md)

## Context

`@graelo/pi-ext-config` 0.3.0 moves extension configuration from
`extensions/` to `extension-config/`, adds flat and JSONC filename variants,
and parses both JSON filename extensions with JSONC semantics. Its four
candidates per tier invalidate pi-vim's previous assumption that the combined
project/global lookup returns exactly two paths.

ADR-0009's directory decisions therefore no longer match the shared config
system. Its requirement that pi-vim resolve the global JSON, trusted JS, and
project JSON layers itself remains valid.

## Decision

- Global JSON config lives under `<agent-dir>/extension-config/`; project JSON
  config lives under `<repo-root>/.pi/extension-config/`, and remains limited
  to trusted git repositories.
- Each tier supports, in priority order, `pi-vim/config.jsonc`,
  `pi-vim/config.json`, `pi-vim.jsonc`, and `pi-vim.json`. Pi-vim uses only the
  highest-priority readable file in each tier. A malformed or unreadable file
  warns and resolution falls through to the next candidate in that tier.
- Both `.json` and `.jsonc` files accept JSONC comments and trailing commas.
- Trusted global JavaScript moves to
  `<agent-dir>/extension-config/pi-vim/config.js`. Project-local JavaScript
  remains unsupported.
- Resolution remains built-in defaults, global JSON, trusted global JS, then
  project JSON. Pi-vim retains its field-by-field validation, preset handling,
  JS transactions, and project exact-mapping precedence rather than delegating
  those semantics to a library-wide merge.
- Files under the old `extensions/pi-vim/` locations are ignored without a
  fallback or migration warning. Users must move them manually.

## Consequences

- Pi-vim follows the shared extension config location and JSONC parsing
  behavior, and no candidate count is hardcoded in its loader.
- Lower-priority files in a tier are ignored when a higher-priority readable
  file exists; users must not split one tier's configuration across variants
  expecting them to merge.
- Upgrading requires manual movement of existing JSON and JS files. Old files
  are silently inactive, so release notes and configuration docs must show the
  new paths clearly.
- The shared library locates and parses JSON; pi-vim still owns cross-tier
  resolution and trusted JavaScript loading.
