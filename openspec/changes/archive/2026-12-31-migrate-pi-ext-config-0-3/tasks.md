# Tasks

## 1. Dependency

- [x] 1.1 Update `@graelo/pi-ext-config` to `^0.3.0` with npm and regenerate
  `package-lock.json`; verify `npm ls @graelo/pi-ext-config --depth=0` resolves
  version 0.3.0 and `npm run check` passes.

## 2. Config loader and trusted JS path

- [x] 2.1 Replace the hardcoded candidate-count check in
  `src/config/resolve.ts` with explicit first-match loading and project-source
  classification by excluding global candidate paths. Verify all candidate
  variants, non-merging, malformed fallthrough in both tiers, trust boundaries,
  and diagnostic de-duplication in `test/config.test.ts`.
- [x] 2.2 Move `defaultJsConfigPath` in `src/config-js.ts` to the shared
  `extension-config/` directory without an old-path fallback. Verify default
  and `PI_CODING_AGENT_DIR` paths in `test/config-js.test.ts`, plus old JSON/JS
  clean-break coverage in `test/config.test.ts`.
- [x] 2.3 Update the settings summary in `src/runtime-help.ts`; verify the
  runtime-help and documentation anchors with `test/docs-drift.test.ts`.

## 3. Documentation and durable decisions

- [x] 3.1 Update `docs/settings.md`, `docs/config.md`, `docs/features.md`,
  `README.md`, `CHANGELOG.md`, and the bug-report template with the new paths,
  JSONC behavior, candidate priority, and manual migration. Keep detailed
  release steps in CHANGELOG and canonical behavior in settings docs; verify
  with `npm run lint` and `test/docs-drift.test.ts`.
- [x] 3.2 Add ADR-0012 with `adrs`, superseding ADR-0009 and amending ADR-0008;
  verify with `adrs doctor`.
- [x] 3.3 Update the existing requirements in
  `vim-mode-visual-configuration`, `vim-keymap-configuration`, and
  `pi-vim-documentation`, without introducing a task-named capability; verify
  with `openspec validate --specs --strict`.

## 4. Integration validation

- [x] 4.1 Run `npm test`, `npm run check`, `npm run lint`,
  `npm run check:config-reference`, `openspec validate --specs --strict`,
  strict validation for this change, `adrs doctor`, and `git diff --check`;
  verify every command passes.
- [x] 4.2 Smoke-test in Pi using a temporary `PI_CODING_AGENT_DIR` and a
  temporary trusted git repository, loading this checkout with
  `pi -e /path/to/pi-vim/src/index.ts`:
  - start with global `extension-config/pi-vim/config.jsonc` containing a
    comment, trailing comma, and `"startMode": "normal"`, and verify normal
    startup mode;
  - add global `extension-config/pi-vim/config.js` setting
    `vim.cursor.normal = "bar"`, reload, and verify the normal-mode bar cursor;
  - add project `.pi/extension-config/pi-vim/config.json` setting
    `cursor.normal` to `"underline"`, reload, and verify the project override.

    Confirm there are no unexpected warnings. Do not touch
    `~/.pi/agent/settings.json` or the user's real config files. PR creation
    stays paused until this task is complete.

## Workflow follow-up

- Commit the implementation and OpenSpec artifacts with a conventional commit
  after the artifacts are validated.
- Open the PR only after task 4.2 is complete and the PR draft is approved.
- Archive with `/opsx-archive` after review and validation are complete.
