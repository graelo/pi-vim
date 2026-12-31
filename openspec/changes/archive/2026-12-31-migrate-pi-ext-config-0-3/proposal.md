# Proposal

## Why

`@graelo/pi-ext-config` 0.3.0 moves shared extension configuration to
`extension-config/`, adds JSONC and flat filename variants, and expands each
tier from one candidate to four. Pi-vim must adopt that contract and remove its
hardcoded two-candidate assumption while preserving its custom configuration
layering.

## What Changes

- **BREAKING** Upgrade `@graelo/pi-ext-config` from `^0.2.0` to `^0.3.0`.
- **BREAKING** Read global JSON/JSONC config from
  `<agent-dir>/extension-config/` and trusted project config from
  `<repo-root>/.pi/extension-config/` instead of `extensions/`.
- Support nested and flat `.jsonc`/`.json` candidates in priority order. Use
  only the first readable candidate in each tier, without merging
  lower-priority files, and fall through with a warning when a candidate is
  unreadable or malformed. Both filename extensions accept JSONC syntax.
- **BREAKING** Move trusted global JavaScript to
  `<agent-dir>/extension-config/pi-vim/config.js`.
- **BREAKING** Ignore old JSON and JS files under `extensions/pi-vim/` without
  a fallback or migration warning; users move them manually.
- Preserve defaults → global JSON → trusted JS → project JSON resolution,
  including field validation, presets, JS transactions, and project mapping
  precedence.
- Update regression tests, user documentation, runtime help, and the ADR that
  records the config-layout decision.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `vim-mode-visual-configuration`: the existing “Settings are read from pi-vim
  config files” requirement changes to the `extension-config/` locations,
  four-candidate priority, first-readable-per-tier behavior, and JSONC parsing.
- `vim-keymap-configuration`: the existing trusted global JS loader
  requirement changes to the new `extension-config/` JavaScript path and clean
  break from the old path.
- `pi-vim-documentation`: the settings-documentation requirement covers the
  new locations, candidate priority, JSONC parsing, and JSON/JSONC examples.

## Impact

- **Code:** `src/config/resolve.ts` removes the candidate-count assumption and
  identifies project sources by excluding global candidate paths;
  `src/config-js.ts` derives the trusted JS path from the shared config
  directory constant; `src/runtime-help.ts` names the new config location.
- **Tests:** `test/config.test.ts`, `test/config-js.test.ts`, and
  `test/config-files.ts` cover every candidate variant, non-merging,
  malformed-file fallthrough in both tiers, trust and repository boundaries,
  and clean breaks for old JSON/JS paths.
- **Docs and decisions:** `README.md`, `CHANGELOG.md`, `docs/settings.md`,
  `docs/config.md`, `docs/features.md`, the issue template, durable specs, and
  ADR-0012, which supersedes ADR-0009.
- **Dependencies:** updates the existing runtime dependency
  `@graelo/pi-ext-config` to `^0.3.0` and adds its `jsonc-parser` transitive
  runtime dependency through the lockfile. No new direct runtime dependency or
  peer dependency is introduced.
- **Compatibility:** breaking for existing config files. Old locations become
  silently inactive, so migration instructions must be explicit.

### Non-goals

- No automatic migration, legacy fallback, or old-path warning.
- No merging of multiple filename variants within one tier.
- No project-local executable JavaScript config.
- No option-name, default, validation, keymap, or Vim-parity changes.
