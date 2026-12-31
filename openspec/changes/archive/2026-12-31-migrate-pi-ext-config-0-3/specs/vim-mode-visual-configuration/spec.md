# Spec Delta

## MODIFIED Requirements

### Requirement: Settings are read from pi-vim config files

The Vim editor SHALL read the first readable global candidate under
`<agent-dir>/extension-config/` and project candidate under
`<repo-root>/.pi/extension-config/` for trusted projects. Each tier SHALL
prioritize `pi-vim/config.jsonc`, `pi-vim/config.json`, `pi-vim.jsonc`, then
`pi-vim.json`; both extensions accept JSONC. Files hold top-level options
objects. Pi `settings.json` and old `extensions/pi-vim/` JSON files SHALL NOT be
read.

#### Scenario: Namespaced settings loaded

- **WHEN** Pi starts a session and
    `<agent-dir>/extension-config/pi-vim/config.jsonc` contains JSONC with
    `{ "startMode": "normal" }` plus keys that are not pi-vim options
- **THEN** new Vim editor instances start in normal mode, and the extension
    reads only supported fields and ignores the others

#### Scenario: Agent directory override honored

- **WHEN** `PI_CODING_AGENT_DIR` points at a custom agent directory that holds
    `extension-config/pi-vim/config.json`
- **THEN** the extension reads the global config from that directory, not
    from `~/.pi/agent`

#### Scenario: Trusted project config loaded

- **WHEN** the session `cwd` is inside a git repository, Pi trusts the project,
    and `<repo-root>/.pi/extension-config/pi-vim/config.json` exists
- **THEN** the extension applies that file as the project config

#### Scenario: Untrusted project config ignored

- **WHEN** Pi does not trust the project
- **THEN** the extension ignores the project config file and applies only the
    global config and the trusted JS config

#### Scenario: No repository means no project config

- **WHEN** the session `cwd` is not inside a git repository
- **THEN** the extension reads no project config, even if
    `<cwd>/.pi/extension-config/pi-vim/config.json` exists

#### Scenario: Pi settings files are ignored

- **WHEN** Pi's global or project `settings.json` contains a `piVim` key
- **THEN** the extension ignores it, reports no warning about it, and does not
    modify the file

#### Scenario: Old JSON locations are ignored

- **WHEN** only global or project JSON files under `extensions/pi-vim/` exist
- **THEN** the extension ignores them without a fallback or migration warning

#### Scenario: First readable candidate wins independently per tier

- **WHEN** multiple nested or flat JSON/JSONC candidates exist in the global or
    project tier
- **THEN** only the highest-priority readable candidate in each tier contributes
    settings, lower-priority files in that tier are not merged, and a malformed
    higher-priority candidate falls through with a warning

#### Scenario: Project settings override global settings

- **WHEN** global config and project config both define supported fields
- **THEN** project config overrides global config field by field without
    discarding unrelated global fields

#### Scenario: Settings file unavailable or invalid

- **WHEN** a config file is absent, unreadable, or contains invalid JSON/JSONC
    or a non-object value
- **THEN** the extension skips that file, records a warning for an existing
    file it could not use, uses the remaining candidates, layers, or defaults,
    and keeps the prompt editor usable

#### Scenario: Invalid nested setting falls back

- **WHEN** a nested field such as `cursor`, `keymap`, or `ui`
    contains an unsupported value
- **THEN** the invalid field falls back to its default or lower-precedence
    value, a warning is recorded, and sibling settings remain usable
