# Spec Delta

## MODIFIED Requirements

### Requirement: Settings reference covers every pi-vim option

The project SHALL provide `docs/settings.md` as a complete reference for the
options read from pi-vim's JSON/JSONC config files.

#### Scenario: User checks a setting

- **WHEN** a user opens `docs/settings.md`
- **THEN** the document lists every supported option key, nested key,
    default value, accepted value shape, behavior, and relevant validation or
    fallback behavior

#### Scenario: User configures pi-vim

- **WHEN** a user reads `docs/settings.md`
- **THEN** the document explains the global and project `extension-config`
    locations and candidate priority, JSONC parsing, the project trust
    requirement, the trusted JS config location, merge precedence, warning
    behavior, protected key handling, Vim-style key notation, and practical
    JSON/JSONC examples
