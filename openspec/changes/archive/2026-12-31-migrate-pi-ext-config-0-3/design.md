# Design

## Context

See `proposal.md` for motivation and the spec deltas for required behavior.
`src/config/resolve.ts` currently reads global config with
`includeProject: false`, then performs a combined project/global read for
trusted projects. It previously identified the project result by assuming two
total candidates. That assumption is invalid with four candidates per tier.

`src/config-js.ts` independently constructs the trusted JavaScript path.
`resolveVimOptions` owns defaults, global JSON, trusted JS, and project JSON
resolution, including presets, field validation, JS transactions, project
exact-mapping precedence, and final leader resolution.

## Goals / Non-Goals

**Goals:**

- Adopt the shared library's location and JSONC parsing contract without
  hardcoding candidate counts.
- Select one readable file per tier while preserving pi-vim's cross-tier
  resolution exactly.
- Keep prompt state untouched: registers, marks, dot-repeat, search highlights,
  visual state, Ex messages, cursor placement, and Pi delegation are unchanged.
- Keep README as a quickstart, with canonical behavior in `docs/settings.md`
  and release-specific migration steps in `CHANGELOG.md`.

**Non-Goals:**

- No new option family, so `src/types.ts`, `VimEditor.cloneOptions`, and live
  editor option-propagation tests do not need changes.
- No custom JSON parser, cross-tier library merge, legacy fallback, or
  project-local JavaScript support.
- No new task-named spec capability; deltas remain with the existing owners of
  the affected requirements.

## Decisions

### D1. Select first match per tier and classify sources by path

`src/config/resolve.ts` uses explicit `strategy: "first-match"` for both reads.
The global read excludes the project tier. For a trusted project, the combined
read may select a project source or fall through to a global source. Pi-vim
builds a set from the global read's `candidates` and accepts the combined
`config` as project config only when its source is outside that set. Diagnostics
from both reads are de-duplicated.

*Alternatives considered:* replacing the old literal `2` with `8` would remain
brittle and outside-git lookups would still differ. Taking `sources[0]`
unconditionally would misclassify global fallback as project config. Custom
path construction would duplicate the shared library's location rules.

### D2. Keep cross-tier merging in pi-vim

The raw global and project objects continue through the existing
`resolveVimOptions(global, project, js)` path. The shared library locates and
parses each selected file but does not merge the global and project tiers.

*Alternatives considered:* `shallow-merge` and `deep-merge` cannot express
per-tier presets, trusted JS between JSON tiers, or project exact-mapping
precedence. They would also merge filename variants within a tier, contrary to
the chosen first-readable policy.

### D3. Derive trusted JS from the shared config directory

`defaultJsConfigPath` joins the agent directory, `CONFIG_DIR_NAME`,
`VIM_EXTENSION_ID`, and `JS_CONFIG_FILE_NAME`. The agent directory still
defaults to Pi's `getAgentDir()`. No old-path existence check or fallback is
added.

*Alternatives considered:* keeping the old JS path would split the config
layout; retaining it as a fallback would violate the requested clean break.
Hand-writing `extension-config` instead of using the exported constant would
allow the two packages to drift.

### D4. Prove behavior at the existing seams

`test/config.test.ts` gives every candidate a distinct setting so lower-priority
files cannot pass by being merged. It covers all four variants in both tiers,
JSONC comments and trailing commas, malformed-file fallthrough in each tier,
and old JSON/JS paths. Existing trust, git-root, layering, and JS tests remain
in force.

Spec deltas modify only the capabilities that own the affected requirements.
ADR-0012 supersedes ADR-0009's obsolete paths and amends ADR-0008; creating a
new migration-named capability would not provide a durable behavior boundary.

*Alternatives considered:* testing only the selected `leader` value would not
detect accidental merging. Moving runtime JS loading into
`vim-trusted-javascript-configuration` would conflict with that capability's
declaration/example scope; its existing runtime owner is
`vim-keymap-configuration`.

## Risks / Trade-offs

- **[The combined read can fall through to global config] →** classify sources
  by excluding the global candidate set, and test missing and malformed project
  configs.
- **[Two reads can report the same global diagnostic twice] →** de-duplicate
  diagnostics and retain the reported-once regression test.
- **[Lower-priority variants could be merged accidentally] →** use explicit
  first-match calls and distinct per-candidate settings in tests.
- **[Old files become silently inactive] →** put exact manual migration steps
  in `CHANGELOG.md`, linked from README, and canonical paths in
  `docs/settings.md`.
- **[Automated tests do not prove Pi integration] →** leave the manual Pi smoke
  task unchecked and pause PR creation until it is performed.

## Migration Plan

1. In the agent directory, move `extensions/pi-vim/config.json` and
   `extensions/pi-vim/config.js` to `extension-config/pi-vim/`.
2. In each trusted repository, move `.pi/extensions/pi-vim/config.json` to
   `.pi/extension-config/pi-vim/config.json`.
3. Keep only the intended highest-priority readable candidate in each tier;
   lower-priority variants are not merged. `.jsonc` is preferred when using
   comments or trailing commas, although both extensions accept JSONC.
4. Restart Pi, or use `/vim reload` after changing trusted JS config.

Rollback requires reverting the change and restoring the previous config paths;
the new version does not read the old locations.

## Open Questions

None.
