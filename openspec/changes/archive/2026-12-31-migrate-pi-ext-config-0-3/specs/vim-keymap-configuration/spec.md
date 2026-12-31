# Spec Delta

## MODIFIED Requirements

### Requirement: Trusted global JS keymap builder adds descriptor bindings

The Vim editor SHALL load a trusted global JS config file from
`<agent-dir>/extension-config/pi-vim/config.js`, where `<agent-dir>` is Pi's
agent directory (honoring `PI_CODING_AGENT_DIR`), after the global JSON config
and before the project JSON config. There is no project-level JS config.

#### Scenario: JS builder uses action descriptors instead of internal action strings

- **WHEN** the JS config default export calls
    `vim.keymap.set("n", "zq", vim.action.operator.uppercase())`
- **THEN** the resolved keymap binds `zq` to the uppercase operator in normal
    mode
- **AND** raw string RHS values such as `"operator.uppercase"` are treated
    only as key replay text, not internal action IDs

#### Scenario: JS config read from the extension-config directory

- **WHEN** `<agent-dir>/extension-config/pi-vim/config.js` exists
- **THEN** the editor loads it as the trusted JS config
- **AND** files at `~/.pi/agent/pi-vim.config.js`,
    `<agent-dir>/extensions/pi-vim/config.js`, or project-local config paths
    are not loaded

#### Scenario: Project JSON remains authoritative

- **WHEN** JS config maps `zq` and project JSON binds `zq` to a command
- **THEN** the project binding owns `zq` in the scopes it claims

#### Scenario: JS string rhs replays key inputs

- **WHEN** the JS config default export calls
    `vim.keymap.set("n", "zz", "llll")`
- **THEN** pressing `zz` in normal mode replays `l`, `l`, `l`, `l` through the
    existing macro replay path

#### Scenario: JS insert built-ins bind only insert mode

- **WHEN** JS config calls
    `vim.keymap.set("i", "<A-w>", vim.prompt.deleteWordBackward())`
- **THEN** insert mode treats `alt+w` as the configured delete-word-backward
    action
- **AND** using that insert builtin in normal or visual mode is rejected with
    a warning

#### Scenario: JS config is trusted global code only

- **WHEN** Pi loads settings for a project
- **THEN** pi-vim does not load project-local executable JS config
- **AND** unsupported JS default exports fail with warnings instead of
    crashing startup
