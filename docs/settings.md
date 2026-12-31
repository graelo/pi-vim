# pi-vim settings reference

pi-vim reads its options from JSON/JSONC files in shared `extension-config`
tiers, plus an optional trusted global JS config. This document lists every
supported setting, default, accepted value, and effect.

Source of truth:

- Defaults and validation: `src/config/` (re-exported by `src/config.ts`)
- Types: `src/types.ts`
- Runtime use: `src/lifecycle.ts`, `src/vim-editor.ts`, `src/modal/*`,
    `src/render.ts`

## Settings files and precedence

pi-vim loads settings from:

1. Global JSON/JSONC config under `<agent-dir>/extension-config/`
2. Trusted global JS config: `<agent-dir>/extension-config/pi-vim/config.js`
3. Project JSON/JSONC config under `<repo-root>/.pi/extension-config/` in a
    trusted git repository

`<agent-dir>` is Pi's agent directory: `~/.pi/agent` unless
`PI_CODING_AGENT_DIR` points elsewhere. `<repo-root>` is the git repository that
contains the session's working directory. Outside a git repository there is no
project config. pi-vim reads the project config only when Pi trusts the
project. pi-vim never reads or writes Pi's own `settings.json` files.

Each JSON tier checks these candidates in priority order, where `<tier>` is the
global or project directory above:

1. `<tier>/pi-vim/config.jsonc`
2. `<tier>/pi-vim/config.json`
3. `<tier>/pi-vim.jsonc`
4. `<tier>/pi-vim.json`

Only the highest-priority readable file in each tier is used; files within a
tier do not merge. An existing file that is unreadable, invalid JSON/JSONC, or
not a JSON object is skipped with a warning naming the file, and lookup falls
through to the next candidate. Both filename extensions accept `//` and `/* */`
comments and trailing commas. Each file holds the options object directly, with
no wrapper key.

Files under the old `extensions/pi-vim/` locations are ignored without a
fallback or warning. Move global JSON and JS files to
`<agent-dir>/extension-config/pi-vim/`, and project JSON files to
`<repo-root>/.pi/extension-config/pi-vim/`.

Global JS config applies after global config and before project config.
Project config applies last. Objects merge field by field. Arrays replace that
specific setting when valid. Invalid fields are ignored while valid sibling
fields still apply. JS `vim.keymap.set(...)` calls add keybindings to inherited
global config instead of replacing preset or JSON bindings for the same
built-in action; project JSON can still clear an action with an explicit empty
array. Leader mappings use one final effective leader after all three layers
resolve.

Example:

```jsonc
{
  // Project and global files use the same option shape.
  "startMode": "normal",
  "cursor": {
    "insert": "bar",
    "normal": "block"
  }
}
```

Warnings are non-fatal. When settings or JS config produce new warnings, pi
shows a notification with the warning count. Run `:vimdoctor` in normal mode to
see the retained warning count and first actionable warning for the live editor.
Run `:help settings` for compact runtime reminders, but this file remains the
complete settings reference.

Common warning causes:

- Invalid JSON/JSONC in a config file, or a config file that is not a JSON
    object.
- Unsupported startup mode or cursor style.
- Invalid leader value or `<leader>` mapping without an effective leader.
- Unknown keymap action name.
- Protected Pi shortcut used in keymap.
- Unsupported operator motion.
- Duplicate or shadowed key bindings.
- Invalid UI/search/macro/mark/feedback field type.
- Invalid `ui.workbench.reservedRows` value outside `0` through `5`.
- Legacy `vimOptions` present.
- Invalid global JS config import, export shape, mode, key string, or mapping
    target.

## Global JS config

Canonical setup, generated API reference, checked workflows, reload behavior,
and safety contract live in [`docs/config.md`](config.md#basic-setup).

`<agent-dir>/extension-config/pi-vim/config.js` is trusted local code executed
with full Pi process privileges. It is not sandboxed. Project-local executable
JS config is intentionally unsupported.

Use `vim.keymap.set(mode, keys, target, options?)`. `target` is an opaque
`vim.action.*` descriptor, a compatible `vim.prompt.*` built-in, a literal key
replay string, or `null` to unmap those exact keys in selected scopes. `keys`
uses JSON key syntax; string targets are replayed keys, never internal action
IDs.

```js
/** @type {import("../../npm/node_modules/@graelo/pi-vim/config").VimConfig} */
export default (vim) => {
  vim.g.mapleader = " ";
  vim.keymap.set("i", "<A-w>", vim.prompt.deleteWordBackward());
  vim.keymap.set("n", "<leader>u", vim.action.operator.uppercase(), { desc: "Uppercase" });
  vim.keymap.set("n", "H", vim.action.motion.wordForward(), { desc: "Next word" });
  vim.keymap.set("n", "zz", "llll");
  vim.keymap.set("n", "zq", null);
};
```

Modes: `"i"`/`"insert"`, `"n"`/`"normal"`, `"v"`/`"x"`/`"visual"` for all visual
modes, exact `"visualLine"` or `"visualBlock"`, and
`"o"`/`"operatorPending"`/`"operator-pending"` while an operator awaits its
target. Arrays of modes are accepted. Each descriptor declares allowed scopes;
unsupported scope combinations warn and do not install that mapping.

`vim.action` exposes finite operator, motion, command, macro, mark, insert, and
text-object descriptor factories. `vim.prompt.*` remains the compatible alias
for insert built-ins: `openLineBelow`,
`openLineAbove`, `deleteWordBackward`, `deleteWordForward`,
`deleteLineBackward`, `deleteLineForward`, `moveWordBackward`,
`moveWordForward`, `moveLineStart`, and `moveLineEnd`.

Literal replay strings work only in normal or visual scopes, are bounded, and do
not recursively expand mappings. `null` removes only the exact selected-scope
mapping. `options` accepts only `allowProtected: true` and diagnostic
`desc: string`; an override does not guarantee that Pi or terminal delivers that
key. Same-scope exact mappings are source-ordered; same-scope executable prefix
overlaps warn and are rejected because keymaps have no timeout.

Set `vim.g.mapleader` to one printable character or `null`. Assignment affects
every retained `<leader>` mapping after project config applies, regardless of
assignment order inside the JS file. Invalid assignments warn and preserve the
last valid value.

JS config boundaries: no raw object export, no string target that names internal
action IDs such as `"operator.uppercase"`, no recursive mapping expansion
beyond normal macro replay limits, no TypeScript config, no project-local JS, no
file watchers, no plugin discovery, and no arbitrary custom action execution.
String targets are replayed through the macro path, so Ex-command remaps such as
`":vimdoctor<CR>"` work within the normal replay-step limit. `<leader>` is
expanded only in mapping keys, never in replay target strings.

Run `/vim reload` after editing JS config. Use `:vimdoctor`, `:keymap`, and
`:mapcheck <key>` to inspect results. Imported helpers follow native ESM
caching; see
[`docs/config.md#exports-async-config-and-imported-presets`](config.md#exports-async-config-and-imported-presets).

## Key sequence syntax

Keymap entries are arrays of key sequence strings.

Examples:

```json
{
  "keymap": {
    "motions": {
      "bufferStart": ["gg"]
    },
    "commands": {
      "incrementNumber": ["<C-a>", "ctrl+a"]
    }
  }
}
```

Rules:

- Printable keys can be written directly: `"h"`, `"G"`, `"gg"`, `"$"`.
- Vim-style angle notation is supported:
  - `<C-v>` / `<Ctrl-v>` / `<Control-v>` -> `ctrl+v`
  - `<A-x>` / `<M-x>` / `<Alt-x>` / `<Meta-x>` -> `alt+x`
  - `<S-tab>` / `<Shift-tab>` -> `shift+tab`
  - `<D-x>` / `<Cmd-x>` / `<Super-x>` -> `super+x`
- Prefer lowercase normalized names such as `ctrl+a` for raw modifier strings.
- Write Shift+letter as the uppercase letter: `"X"`, not `"<S-x>"` or
    `"shift+x"`. Shift+letter input always resolves to the uppercase letter,
    so a `shift+<letter>` binding warns and is ignored.
- A mapping may begin with case-insensitive `<leader>` when `leader`
    is configured. `<leader><leader>` is valid; a lone `<leader>` or
    `g<leader>x` is rejected.
- An empty array clears that action's bindings, including defaults and
    bindings inherited from lower layers such as global JS config. A list whose
    keys are all rejected warns and keeps the inherited bindings.
- `keymap.escape` defaults to `[]` and replaces the inherited escape
    alias list when set.
- Escape aliases are key aliases such as `<D-j>` or `<C-j>`, not raw text
    chords such as `jk` or `jj`.

Protected Pi shortcuts cannot be mapped:

| Key                                      | Preserved behavior                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| `enter`, `return`                        | Submit prompt / execute pending workbench.                                          |
| `escape`, `esc`                          | Cancel or mode transition.                                                          |
| `tab`, `shift+tab`                       | Autocomplete navigation.                                                            |
| `shift+enter`                            | Pi newline/submit variant.                                                          |
| `ctrl+c`, `ctrl+g`                       | Interrupt/cancel and reset Vim state.                                               |
| `ctrl+d`                                 | Vim half-page down in normal/visual modes; Pi EOF/delete remains insert-mode owned. |
| `ctrl+u`                                 | Vim half-page up in normal/visual modes; insert mode remains Pi-owned.              |
| `ctrl+l`                                 | Pi terminal clear/redraw shortcut.                                                  |
| `ctrl+p`, `shift+ctrl+p`, `ctrl+shift+p` | Pi command/model palette shortcuts.                                                 |
| `ctrl+t`                                 | Pi external editor/tool shortcut.                                                   |

Protected or unsupported keys are ignored with a warning that names the
protected key and reason. Use `:mapcheck <key>` at runtime for current ownership
and binding details. `ctrl+a`, `ctrl+x`, `ctrl+r`, `ctrl+d`, `ctrl+u`, `/`, and
`?` are explicitly owned by pi-vim in normal mode for numeric adjustment,
redo, half-page scroll, and prompt search; insert mode still delegates them to
Pi.

Protected keys can be overridden by listing them in
`keymap.allowProtectedOverrides` within the same settings layer. See
the allow-list section below.

## Top-level settings

| Path                   | Default     | Accepted values                             | Effect                                                                                                                                                             |
| ---------------------- | ----------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `preset`     | absent      | `"minimal"`, `"prompt-safe"`, `"vim-heavy"` | Applies a curated baseline before explicit fields in the same settings object. Invalid values warn and are ignored.                                                |
| `leader`     | absent      | one printable character or `null`           | Replaces leading `<leader>` tokens after all settings layers resolve. `null` clears an inherited leader.                                                           |
| `startMode`  | `"insert"`  | `"insert"`, `"normal"`                      | Mode used for new editor instances and Vim reset paths that explicitly reset transient modal state. Visual modes are invalid because they need a selection anchor. |
| `clipboard`  | `"none"`    | `"none"`, `"unnamed"`, `"unnamedplus"`      | Like Vim's `'clipboard'`: `"unnamed"` sends unprefixed yank/delete/change and normal-mode paste through `"*`, `"unnamedplus"` through `"+`. See [Clipboard](#clipboard). |
| `vimOptions` | unsupported | none                                        | Legacy alias object. Ignored with warning: use `ui`.                                                                                                     |

### Presets

Presets are field-level baselines. Resolution order is defaults, global preset,
global explicit fields, project preset, project explicit fields.

- `minimal`: quieter status, fewer inspectability extras, macro/mark features
    disabled by default.
- `prompt-safe`: conservative default-style baseline for Pi prompt editing.
- `vim-heavy`: starts in normal mode, keeps visual block unbound so Pi paste
    shortcuts remain owned by Pi, and shows more status items.

Example explicit override:

```json
{
  "preset": "vim-heavy",
  "startMode": "insert",
  "keymap": { "commands": { "visualBlock": ["B"] } }
}
```

Here `vim-heavy` supplies its baseline, then `startMode` and `visualBlock`
override those fields.

### Clipboard

By default, unprefixed yank, delete, and change write only the prompt-local
unnamed register, and the host clipboard is used only with an explicit `"+` or
`"*` prefix. Set `clipboard` to make the host clipboard the default, like
`:set clipboard=unnamedplus` in Vim:

```json
{
  "clipboard": "unnamedplus"
}
```

- `"unnamed"` uses the `"*` register and `"unnamedplus"` the `"+` register.
    Both reach the same host clipboard; the value only picks which clipboard
    mirror holds the text.
- Unprefixed and `""`-prefixed yank, delete, and change also write that
    clipboard mirror and copy to the host clipboard.
- Unprefixed and `""`-prefixed normal-mode `p`/`P` read the host clipboard,
    like `"+p`. Text the prompt copied itself keeps its linewise or charwise
    type; other host text pastes charwise. If the host clipboard cannot be
    read, paste falls back to the clipboard mirror, then the unnamed register.
- Named (`"a`), black-hole (`"_`), and explicit clipboard (`"+`, `"*`)
    prefixes keep their usual behavior.
- Ex `:yank` and `:delete` without a register operand also copy. Visual-line
    `p` and Ex `:put` still read the unnamed register, and insert-mode deletes
    still write no register.

### Leader key

Leader is optional and has no default. Global JSON, trusted JS, and project JSON
resolve in that order; the final value expands every retained mapping key
beginning with `<leader>`. Omit the field to inherit, or use `null` to clear an
inherited leader.

```json
{
  "leader": " ",
  "keymap": {
    "commands": {
      "redo": ["<leader>r"],
      "showKeybindings": ["<leader>k"]
    }
  }
}
```

Rules:

- Value must be exactly one printable character, including space, comma, or
    backslash. Empty, multi-character, control, and non-string values warn and
    are ignored.
- `<leader>` is case-insensitive but must start mapping key. A lone `<leader>`
    warns and is ignored; repeated leading tokens such as `<leader><leader>` are
    valid.
- Missing or cleared leader drops affected mappings with warnings while valid
    sibling mappings remain.
- Any retained normal/visual leader mapping reserves selected prefix across
    normal and all visual modes. Existing grammar on that prefix becomes
    unavailable, including counts for digit leaders, named-register entry for
    `"`, macro/mark keys, and direct visual `u`/`U` transforms.
- Leader setting alone changes no key behavior. Insert escape and multi-key
    text-object bindings retain existing validation and do not
    activate normal/visual prefix reservation.
- Runtime keybinding views show expanded physical keys, not `<leader>` source
    notation.
- No timeout fallback, recursive expansion, runtime `:map`, target
    substitution, Vimscript, or Neovim Lua support.

## Cursor settings

Allowed cursor styles: `"block"`, `"bar"`, `"underline"`.

| Path                           | Default   | Effect                                                                                          |
| ------------------------------ | --------- | ----------------------------------------------------------------------------------------------- |
| `cursor.insert`      | `"bar"`   | Cursor style in insert mode. `bar` also enables Pi TUI hardware cursor visibility while active. |
| `cursor.normal`      | `"block"` | Cursor style in normal mode.                                                                    |
| `cursor.visual`      | `"block"` | Cursor style in visual character mode.                                                          |
| `cursor.visualLine`  | `"block"` | Cursor style in visual line mode.                                                               |
| `cursor.visualBlock` | `"block"` | Cursor style in visual block mode.                                                              |

Invalid cursor styles fall back per mode, so one bad value does not discard the
rest of `cursor`.

Terminal cursor support is best effort. pi-vim writes DECSCUSR cursor-shape
hints, but terminals can ignore them.

## Keymap settings

`keymap` maps key sequences to supported semantic actions. It does not
add arbitrary Vim grammar.

### Escape aliases

| Path                      | Default | Effect                                                                                                                       |
| ------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `keymap.escape` | `[]`    | Optional key aliases for leaving insert mode, visual modes, and pending Ex commands, for example `["<D-j>"]` or `["<C-j>"]`. |

Configured escape aliases act like physical `Esc` while insert mode is active
and Pi autocomplete is closed, while visual/visual-line/visual-block mode is
active, or while a `:` Ex command-line is pending. Example:

```json
{
  "keymap": {
    "escape": ["<D-j>", "<C-j>"]
  }
}
```

Rules:

- Valid modified-key aliases such as `"<D-j>"`, `"<C-j>"`, or `"<A-j>"` leave
    insert mode, cancel visual mode, or cancel a pending Ex command without
    inserting text.
- Raw printable text chords such as `"jk"`, `"jj"`, and `"j"` are rejected so
    normal typing stays normal.
- Plain Ctrl-J often arrives from terminals as `enter`; it only works as
    `ctrl+j` when the terminal/input layer sends distinct enhanced keyboard
    input.
- When autocomplete is open, aliases delegate to Pi and do not close
    autocomplete or enter normal mode.
- Protected shortcuts such as `enter`, `tab`, `ctrl+c`, and `escape` are
    rejected.
- These are not Vim mappings: no runtime `:map`, recursive mappings, insert
    abbreviations, `.vimrc`, Vimscript, or `timeoutlen`.

### Insert mode newline, edit, and movement bindings

| Path                                         | Default | Effect                                                                                                                    |
| -------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `keymap.insert.openLineBelow`      | `[]`    | Insert a blank line below the current line and stay in insert mode. Accepts only modified or protected single-key chords. |
| `keymap.insert.openLineAbove`      | `[]`    | Insert a blank line above the current line and stay in insert mode. Accepts only modified or protected single-key chords. |
| `keymap.insert.deleteWordBackward` | `[]`    | Delete backward to the previous small-word start in insert mode.                                                          |
| `keymap.insert.deleteWordForward`  | `[]`    | Delete forward to the next small-word start in insert mode.                                                               |
| `keymap.insert.deleteLineBackward` | `[]`    | Delete backward to current line start without joining the previous line.                                                  |
| `keymap.insert.deleteLineForward`  | `[]`    | Delete forward to current line end. At EOL, delete exactly one newline without trimming spaces.                           |
| `keymap.insert.moveWordBackward`   | `[]`    | Move backward to the previous small-word start in insert mode.                                                            |
| `keymap.insert.moveWordForward`    | `[]`    | Move forward to the next small-word start in insert mode.                                                                 |
| `keymap.insert.moveLineStart`      | `[]`    | Move to current line start in insert mode.                                                                                |
| `keymap.insert.moveLineEnd`        | `[]`    | Move to current line end in insert mode.                                                                                  |

Example:

```json
{
  "keymap": {
    "insert": {
      "openLineBelow": ["ctrl+j"],
      "openLineAbove": ["super+k"],
      "deleteWordBackward": ["ctrl+w"],
      "deleteLineBackward": ["ctrl+u"],
      "deleteLineForward": ["ctrl+k"],
      "moveWordBackward": ["alt+b"],
      "moveWordForward": ["alt+f"],
      "moveLineStart": ["ctrl+a"],
      "moveLineEnd": ["ctrl+e"]
    }
  }
}
```

Rules:

- Only modified or protected single-key chords are accepted. Raw printable
    text such as `"j"` or `"oo"` is rejected so normal typing stays normal.
- Protected keys such as `"enter"` require same-layer
    `keymap.allowProtectedOverrides` before they are accepted.
- Insert bindings only work in insert mode when Pi autocomplete is inactive.
    Normal and visual modes use the existing `openLineBelow` / `openLineAbove`
    commands under `keymap.commands`.
- Insert delete bindings do not write Vim registers, marks, visual state,
    macro slots, or dot-repeat state.
- Insert movement bindings preserve prompt text, search highlights, and
    registers.
- Insert word movement and deletion reuse pi-vim lowercase small-word
    semantics: keyword runs include Unicode alphabetic characters (such as
    `création`), decimal digits, and `_`; punctuation runs and whitespace remain
    separate groups.
- `keymap.insert` owns only physical insert edits and movement.
- Autocomplete-active input keeps Pi ownership and does not run insert bindings.
- These are opt-in: with no `keymap.insert` config, every
    insert-mode key delegates to Pi default behavior.

### Operators

| Path                                    | Default  | Effect                                                                                               |
| --------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `keymap.operators.delete`     | `["d"]`  | Prefix for delete operator. Doubled operator deletes line when same operator sequence repeats.       |
| `keymap.operators.change`     | `["c"]`  | Prefix for change operator. Deletes range/line and enters insert.                                    |
| `keymap.operators.yank`       | `["y"]`  | Prefix for yank operator. Updates registers without changing text.                                   |
| `keymap.operators.lowercase`  | `["gu"]` | Prefix for lowercase operator. Supports finite motions, text objects, and doubled line form.         |
| `keymap.operators.uppercase`  | `["gU"]` | Prefix for uppercase operator. Supports finite motions, text objects, and doubled line form.         |
| `keymap.operators.toggleCase` | `["g~"]` | Prefix for range toggle-case operator. Supports finite motions, text objects, and doubled line form. |
| `keymap.operators.surround` | `["ys"]` | Normal-mode surround operator: target, then a surround character. Line form `yss`. Supports motions, text objects, and `f`/`t`/`F`/`T` targets. |
| `keymap.operators.indent`     | `[">"]`  | Line-only shift operator. Doubled operator indents addressed line(s) by two spaces.                  |
| `keymap.operators.dedent`     | `["<"]`  | Line-only shift operator. Doubled operator dedents addressed line(s).                                |

`lowercase`, `uppercase`, and `toggleCase` do not write registers and do not
enter insert mode. Their line forms are `gugu`/`guu`, `gUgU`/`gUU`, and
`g~g~`/`g~~` by default: the operator sequence repeated, or followed by its own
last key. Mark,
prompt-search, and character-search targets are unsupported safe no-ops for case
operators.

`indent` and `dedent` are line-only operators. In normal mode, repeat the
operator sequence (`>>`, `<<`, or configured equivalents) and optional counts
(`3>>`). In visual modes, one operator key shifts all touched lines; a count
before the operator changes shift depth (`2>` indents selected lines by two
levels). Arbitrary `>{motion}`, `<{motion}`, text-object, prompt-search, and
mark-target shift ranges are unsupported safe no-ops.

### Motions

| Path                                          | Default          | Effect                                                                                                      |
| --------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `keymap.motions.left`               | `["h", "left"]`  | Move left. Arrow key `Left` alias included. Count repeats movement.                                         |
| `keymap.motions.down`               | `["j", "down"]`  | Move down. Arrow key `Down` alias included. Count repeats movement.                                         |
| `keymap.motions.up`                 | `["k", "up"]`    | Move up. Arrow key `Up` alias included. Count repeats movement.                                             |
| `keymap.motions.right`              | `["l", "right"]` | Move right. Arrow key `Right` alias included. Count repeats movement.                                       |
| `keymap.motions.wordForward`        | `["w"]`          | Move to next word.                                                                                          |
| `keymap.motions.wordBackward`       | `["b"]`          | Move to previous word.                                                                                      |
| `keymap.motions.wordEnd`            | `["e"]`          | Move to word end.                                                                                           |
| `keymap.motions.wordForwardBig`     | `["W"]`          | Move to next whitespace-delimited WORD.                                                                     |
| `keymap.motions.wordBackwardBig`    | `["B"]`          | Move to previous whitespace-delimited WORD.                                                                 |
| `keymap.motions.wordEndBig`         | `["E"]`          | Move to end of current or next whitespace-delimited WORD.                                                   |
| `keymap.motions.wordPreviousEnd`    | `["ge"]`         | Move to previous word end.                                                                                  |
| `keymap.motions.wordPreviousEndBig` | `["gE"]`         | Move to previous whitespace-delimited WORD end.                                                             |
| `keymap.motions.lineStart`          | `["0"]`          | Move to start of current line.                                                                              |
| `keymap.motions.lineEnd`            | `["$"]`          | Move to end of current line.                                                                                |
| `keymap.motions.firstNonBlank`      | `["^", "_"]`     | Move to first non-blank character on current line.                                                          |
| `keymap.motions.bufferStart`        | `["gg"]`         | Move to prompt start.                                                                                       |
| `keymap.motions.bufferEnd`          | `["G"]`          | Move to prompt end.                                                                                         |
| `keymap.motions.matchingPair`       | `["%"]`          | Jump to matching `()`, `[]`, or `{}` pair under/after cursor on current line.                               |
| `keymap.motions.halfPageDown`       | `["ctrl+d"]`     | Move down by half the visible prompt page; count multiplies the distance.                                   |
| `keymap.motions.halfPageUp`         | `["ctrl+u"]`     | Move up by half the visible prompt page; count multiplies the distance.                                     |
| `keymap.motions.paragraphBackward`  | `["{"]`          | Move to current paragraph start, or previous paragraph start when already there. Blank-line-separated runs. |
| `keymap.motions.paragraphForward`   | `["}"]`          | Move to next paragraph first column, or prompt end when none remain. Blank-line-separated runs.             |
| `keymap.motions.sentenceBackward` | `["("]` | Move to current sentence start, or previous sentence start when already there. |
| `keymap.motions.sentenceForward` | `[")"]` | Move to next sentence start, or prompt end when none remain. Blank lines also stop the motion. |

### Commands

| Path                                                | Default      | Effect                                                                                                                                                                   |
| --------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `keymap.commands.insertBefore`            | `["i"]`      | Enter insert mode at cursor.                                                                                                                                             |
| `keymap.commands.insertAfter`             | `["a"]`      | Move right, then enter insert.                                                                                                                                           |
| `keymap.commands.insertLineStart`         | `["I"]`      | Move to line start, then insert. In visual block mode, starts block insert before selected block.                                                                        |
| `keymap.commands.insertLineEnd`           | `["A"]`      | Move to line end, then insert. In visual block mode, starts block append after selected block.                                                                           |
| `keymap.commands.openLineBelow`           | `["o"]`      | Open blank line below and enter insert.                                                                                                                                  |
| `keymap.commands.openLineAbove`           | `["O"]`      | Open blank line above and enter insert.                                                                                                                                  |
| `keymap.commands.visualChar`              | `["v"]`      | Enter/switch visual character mode.                                                                                                                                      |
| `keymap.commands.visualLine`              | `["V"]`      | Enter/switch visual line mode.                                                                                                                                           |
| `keymap.commands.visualBlock`             | `[]`         | Bindings for visual block mode. Default `Ctrl-v` / `Alt-v` / `Ctrl-Alt-v` delegates to Pi image/clipboard paste; bind another key or explicitly allow the protected key. |
| `keymap.commands.deleteChar`              | `["x"]`      | Delete character under cursor. In visual modes, deletes selection.                                                                                                       |
| `keymap.commands.deleteToLineEnd`         | `["D"]`      | Delete from cursor through line end.                                                                                                                                     |
| `keymap.commands.changeToLineEnd`         | `["C"]`      | Delete from cursor through line end and enter insert.                                                                                                                    |
| `keymap.commands.yankLine`                | `["Y"]`      | Yank current line into linewise register.                                                                                                                                |
| `keymap.commands.joinLine`                | `["J"]`      | Join current line with next line.                                                                                                                                        |
| `keymap.commands.pasteAfter`              | `["p"]`      | Paste register after cursor or below current line. In visual line mode, replaces selected lines.                                                                         |
| `keymap.commands.pasteBefore`             | `["P"]`      | Paste register before cursor or above current line.                                                                                                                      |
| `keymap.commands.incrementNumber`         | `["ctrl+a"]` | Increment signed integer under or after cursor. Count changes delta.                                                                                                     |
| `keymap.commands.decrementNumber`         | `["ctrl+x"]` | Decrement signed integer under or after cursor. Count changes delta.                                                                                                     |
| `keymap.commands.toggleCase`              | `["~"]`      | Toggle case under cursor or visual selection. Count toggles current-line span. Visual `u` / `U` lower/uppercase selections.                                              |
| `keymap.commands.replaceChar`             | `["r"]`      | Wait for one printable char, replace character(s) or visual selection.                                                                                                   |
| `keymap.commands.substituteChar`          | `["s"]`      | Delete character(s), then enter insert.                                                                                                                                  |
| `keymap.commands.substituteLine`          | `["S"]`      | Change line(s), then enter insert.                                                                                                                                       |
| `keymap.commands.findCharForward`         | `["f"]`      | Wait for char and find it forward on current line. Also works after delete/change/yank as `f{char}` target.                                                              |
| `keymap.commands.findCharBackward`        | `["F"]`      | Wait for char and find it backward on current line. Also works after delete/change/yank as `F{char}` target.                                                             |
| `keymap.commands.tillCharForward`         | `["t"]`      | Wait for char and move before it on current line. Also works after delete/change/yank as `t{char}` target.                                                               |
| `keymap.commands.tillCharBackward`        | `["T"]`      | Wait for char and move after it on current line. Also works after delete/change/yank as `T{char}` target.                                                                |
| `keymap.commands.repeatCharSearch`        | `[";"]`      | Repeat last character search same direction.                                                                                                                             |
| `keymap.commands.repeatCharSearchReverse` | `[","]`      | Repeat last character search opposite direction.                                                                                                                         |
| `keymap.commands.startSearch`             | `["/"]`      | Start prompt-local forward search. Also works after operator as search motion.                                                                                           |
| `keymap.commands.startSearchBackward`     | `["?"]`      | Start prompt-local backward search. Also works after operator as search motion.                                                                                          |
| `keymap.commands.repeatSearch`            | `["n"]`      | Repeat last prompt search direction.                                                                                                                                     |
| `keymap.commands.repeatSearchReverse`     | `["N"]`      | Repeat prompt search opposite direction.                                                                                                                                 |
| `keymap.commands.searchWordForward`       | `["*"]`      | Normal-mode only: search forward for the complete Unicode-aware keyword word under the cursor; reuses prompt search repeat state.                                        |
| `keymap.commands.searchWordBackward`      | `["#"]`      | Normal-mode only: search backward for the complete Unicode-aware keyword word under the cursor; reuses prompt search repeat state.                                       |
| `keymap.commands.startExCommand`          | `[":"]`      | Open Ex command-line row. Count in normal mode pre-fills a line range.                                                                                                   |
| `keymap.commands.repeatChange`            | `["."]`      | Repeat last supported completed normal-mode change.                                                                                                                      |
| `keymap.commands.reselectVisual`          | `["gv"]`     | Re-enter the last valid visual selection from normal mode.                                                                                                               |
| `keymap.commands.undo`                    | `["u"]`      | Delegate to Pi native undo.                                                                                                                                              |
| `keymap.commands.redo`                    | `["ctrl+r"]` | Redo the latest prompt text/cursor state undone by normal-mode undo.                                                                                                     |
| `keymap.commands.showKeybindings`         | `[]`         | Optional normal-mode shortcut that opens the same bounded read-only popup as `:keybindings`.                                                                             |
| `keymap.commands.deleteSurround`          | `["ds"]`     | Delete the nearest surrounding pair; reads a target character. A count selects an outer bracket pair.                                                                    |
| `keymap.commands.changeSurround`          | `["cs"]`     | Change the nearest surrounding pair; reads a target character, then a replacement character.                                                                             |
| `keymap.commands.surroundSelection`       | `["S"]`      | Visual modes only: surround the selection; reads a surround character. Normal-mode `S` stays `substituteLine`.                                                          |

`halfPageDown` and `halfPageUp` are prompt-local cursor motions in normal and
visual modes. Their default `ctrl+d` / `ctrl+u` keys are only allowed for these
motion actions; mapping those protected control keys to unrelated actions is
rejected with a warning. They are not supported operator motions, so adding them
to `keymap.operatorMotions` is ignored with a warning.

`findCharForward`, `findCharBackward`, `tillCharForward`, and `tillCharBackward`
are character-argument commands. Their configured semantic key sequences work as
normal-mode motions and after motion-capable `delete`, `change`, and `yank`
operators. For example, mapping `findCharForward` to `["gf"]` makes `dgf,`
delete through the next comma on the current line. Counts after the operator
target later/earlier matches (`d2gf,`), and counts before and after the operator
multiply for this finite character-search grammar. These command bindings do not
make shift operators (`>`/`<`) accept character-search targets.

`showKeybindings` has no default keybinding. Configure it like other semantic
normal-mode commands, for example
`{ "keymap": { "commands": { "showKeybindings": ["gk"] } } }`.
It follows normal keymap validation: protected Pi shortcuts such as `ctrl+p`,
`enter`, and `tab` are rejected; exact conflicts and prefix-shadow conflicts
with the finite grammar are rejected; valid sibling settings stay intact;
multi-key sequences use the same finite pending-prefix matcher as other
commands. Insert mode remains Pi-owned, so the same physical key sequence
delegates to Pi while inserting text unless pi-vim otherwise supports that
insert-mode input.

Use this command path for a shortcut to keybinding discovery.

### Macro keymap

| Path                             | Default | Effect                                                                             |
| -------------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `keymap.macros.record` | `["q"]` | Prefix to start/stop macro recording. `q{slot}` starts; `q` stops while recording. |
| `keymap.macros.play`   | `["@"]` | Prefix to play macro. `@{slot}` plays; `@@` repeats last played macro.             |

### Mark keymap

| Path                               | Default | Effect                                                                               |
| ---------------------------------- | ------- | ------------------------------------------------------------------------------------ |
| `keymap.marks.set`       | `["m"]` | Prefix to set local mark, e.g. `ma`.                                                 |
| `keymap.marks.jumpExact` | ``["`"]`` | Prefix for exact mark jump, e.g. `` `a ``. Works in normal/operator/visual contexts. |
| `keymap.marks.jumpLine`  | `["'"]` | Prefix for line mark jump, e.g. `'a`. Works in normal/operator/visual contexts.      |

### Text object keymap

Text object keys are only read after an operator and a text-object kind key.
Defaults preserve Vim-style `iw`, `aw`, plus prompt-native objects.

| Path                                                  | Default      | Effect                                                  |
| ----------------------------------------------------- | ------------ | ------------------------------------------------------- |
| `keymap.textObjects.kinds.inner`            | `["i"]`      | Kind key for inner text objects, e.g. `diw`, `cif`.     |
| `keymap.textObjects.kinds.around`           | `["a"]`      | Kind key for around text objects, e.g. `daw`, `yaf`.    |
| `keymap.textObjects.targets.word`           | `["w"]`      | Word text object target.                                |
| `keymap.textObjects.targets.bigWord`        | `["W"]`      | WORD (whitespace-delimited) text object target.         |
| `keymap.textObjects.targets.singleQuote`    | `["'"]`      | Single-quoted string target.                            |
| `keymap.textObjects.targets.doubleQuote`    | `["\""]`     | Double-quoted string target.                            |
| `keymap.textObjects.targets.backtick`       | `["`"]`      | Backtick-quoted string target.                          |
| `keymap.textObjects.targets.paren`          | `["(", ")"]` | Parenthesized target.                                   |
| `keymap.textObjects.targets.bracket`        | `["[", "]"]` | Bracketed target.                                       |
| `keymap.textObjects.targets.brace`          | `["{", "}"]` | Braced target.                                          |
| `keymap.textObjects.targets.codeFence`      | `["f"]`      | Markdown code fence target.                             |
| `keymap.textObjects.targets.headingSection` | `["h"]`      | Markdown heading section target.                        |
| `keymap.textObjects.targets.listItem`       | `["l"]`      | Markdown list item target.                              |
| `keymap.textObjects.targets.tag`            | `["t"]`      | XML-ish tag block target.                               |
| `keymap.textObjects.targets.errorBlock`     | `["e"]`      | Pasted error/stack-trace block target.                  |
| `keymap.textObjects.targets.paragraph`      | `["p"]`      | Blank-line paragraph target for `ip`/`ap` text objects. |
| `keymap.textObjects.targets.sentence` | `["s"]` | Sentence target for `is`/`as` text objects. |

Example:

```json
{
  "keymap": {
    "textObjects": {
      "kinds": { "inner": ["I"], "around": ["A"] },
      "targets": { "codeFence": ["F"], "tag": ["X"] }
    }
  }
}
```

### Operator motion allow-list

These settings decide which semantic motions are valid after each operator.
Accepted motion action names:

```text
left, down, up, right, wordForward, wordBackward, wordEnd, wordForwardBig, wordBackwardBig, wordEndBig, wordPreviousEnd, wordPreviousEndBig, lineStart, firstNonBlank, lineEnd, bufferStart, bufferEnd, matchingPair, paragraphBackward, paragraphForward, sentenceBackward, sentenceForward
```

| Path                                          | Default                                                          | Effect                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `keymap.operatorMotions.delete`     | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after delete operator. Remove entries to disable combinations. |
| `keymap.operatorMotions.change`     | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after change operator.                                         |
| `keymap.operatorMotions.yank`       | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after yank operator.                                           |
| `keymap.operatorMotions.lowercase`  | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after lowercase operator.                                      |
| `keymap.operatorMotions.uppercase`  | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after uppercase operator.                                      |
| `keymap.operatorMotions.toggleCase` | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after range toggle-case operator.                              |
| `keymap.operatorMotions.surround` | all supported motion actions (`left` through `sentenceForward`) | Motions allowed after the surround operator. |

WORD and previous-end actions can be customized and used in `operatorMotions`
like other finite motions. This example makes `dgw` and `dg-` valid delete
targets:

```json
{
  "keymap": {
    "motions": { "wordForwardBig": ["gw"], "wordPreviousEnd": ["g-"] },
    "operatorMotions": { "delete": ["wordForwardBig", "wordPreviousEnd"] }
  }
}
```

Character-search commands are configured under `keymap.commands`, not
`operatorMotions`; they are current-line operator targets for motion-capable
`delete`, `change`, `yank`, and `surround` (`f`/`t`/`F`/`T` only) when their
`findCharForward`, `findCharBackward`, `tillCharForward`, `tillCharBackward`,
`repeatCharSearch`, or `repeatCharSearchReverse` command bindings resolve. Case
operators intentionally do not accept character-search, prompt-search, or mark
targets. `operatorMotions` applies only to motion-capable `delete`, `change`,
`yank`, `lowercase`, `uppercase`, `toggleCase`, and `surround`;
`operatorMotions.indent` and `operatorMotions.dedent` are rejected with warnings
because shift operators are line-only.

Motion configuration boundaries: no subword/camelCase navigation, display-line
motions, recursive mappings, Vimscript, `.vimrc`, or full Vim/Neovim parity are
added by these settings.

### Protected key allow-list

| Path                                       | Default | Effect                                                                                           |
| ------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------ |
| `keymap.allowProtectedOverrides` | `[]`    | Opt-in array of protected key sequences to allow pi-vim to bind instead of delegating to Pi. |

Protected Pi shortcuts such as `ctrl+p`, `ctrl+v`, `alt+v`, `ctrl+alt+v`,
`ctrl+t`, and `tab` are rejected from all keymap groups by default. Adding a key
to this allow-list within the same settings layer authorizes that key in classic
keymap groups and escape aliases of the same layer.

Example:

```json
{
  "keymap": {
    "commands": {
      "showKeybindings": ["ctrl+p"]
    },
    "allowProtectedOverrides": ["ctrl+p"]
  }
}
```

Rules:

- The allow-list is scoped to its settings layer. Global allow-list entries do
    not authorize project-layer bindings without a project-layer allow-list. Add
    the same key to `allowProtectedOverrides` in the layer where it is bound.
- Entries are normalized the same way as keymap bindings: `"<C-p>"`,
    `"ctrl+p"`, and `"control+p"` are equivalent.
- Invalid or unparseable entries produce a warning without affecting valid
    siblings.
- Protected keys not listed remain rejected regardless of the keymap group.
- Overrides are not OS or terminal guarantees. pi-vim can only handle keys
    Pi delivers distinctly. For example, Ctrl+J often arrives as `enter` and
    cannot be distinguished from the Enter key in many terminal configurations.
- Insert mode still delegates protected shortcuts to Pi unless the key is
    configured as an escape alias.
- Binding `ctrl+v`, `alt+v`, or `ctrl+alt+v` to `commands.visualBlock` makes
    normal/visual mode own Vim visual block for that key; leave them unbound
    when normal-mode image paste should reach Pi.
- To roll back, remove the key from `allowProtectedOverrides`.

### Keymap validation

Example shift operator remap:

```json
{
  "keymap": {
    "operators": {
      "indent": ["]"],
      "dedent": ["["]
    }
  }
}
```

With this config, `]]` indents the current line in normal mode, `[[` dedents it,
and visual `]` / `[` shifts selected lines.

- Unknown action names warn and are ignored.
- Each classic keymap binding value must be an array of strings.
- `keymap.actions`, `keymap.actionPresets`, and top-level `promptTransforms`
    were removed in 1.0.0; they warn and are ignored.
- Protected shortcuts are ignored with warnings.
- Duplicate bindings inside a classic group warn.
- Duplicate bindings across the resolved classic keymap warn.
- A shorter classic binding shadowed by a longer binding prefix warns, e.g.
    `g` and `gg`.
- Exception: a binding may extend an operator with keys that are not a target
    of that operator, e.g. `ys` after `y`, `ds` after `d`, `cs` after `c`. Both
    stay usable, and an explicit binding of one does not remove the other. An
    extension whose next key is a motion, text-object kind, count,
    character-search, search, mark, or line-form key (such as `dw`) is not an
    extension and follows the rules above.
- Duplicate bindings only conflict within the same mode: visual `S`
    (`surroundSelection`) and normal `S` (`substituteLine`) coexist.

## Macro behavior settings

| Path                              | Default             | Accepted values                          | Effect                                                                                       |
| --------------------------------- | ------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `macros.enabled`        | `true`              | boolean                                  | Enables/disables macro recording and playback. When false, macro keymap controls do nothing. |
| `macros.slots`          | all lowercase `a-z` | array of lowercase single-letter strings | Allowed macro slots. Invalid slots warn; duplicates are deduplicated.                        |
| `macros.maxReplaySteps` | `1000`              | positive integer                         | Maximum input tokens replayed by one macro invocation. Prevents runaway replay.              |

Macros are in-memory only. They do not persist across sessions.

## Mark behavior settings

| Path                      | Default             | Accepted values                          | Effect                                                                     |
| ------------------------- | ------------------- | ---------------------------------------- | -------------------------------------------------------------------------- |
| `marks.enabled` | `true`              | boolean                                  | Enables/disables all mark set and jump controls.                           |
| `marks.slots`   | all lowercase `a-z` | array of lowercase single-letter strings | Allowed local mark slots. Invalid slots warn; duplicates are deduplicated. |

Marks are in-memory only. They do not persist across sessions.

## Search settings

These settings control search highlighting, not search motion semantics.

| Path                                | Default | Accepted values      | Effect                                                                                                |
| ----------------------------------- | ------- | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `search.highlight`        | `true`  | boolean              | Enables visible highlights after successful `/`, `n`, or `N`. Search movement still works when false. |
| `search.highlightCurrent` | `true`  | boolean              | Uses distinct style for current match.                                                                |
| `search.clearOnCancel`    | `true`  | boolean              | Clears visible highlights when pending `/` search is cancelled with `Esc`.                            |
| `search.clearOnInsert`    | `true`  | boolean              | Clears visible highlights when entering insert mode. Does not erase repeat-search state.              |
| `search.maxHighlights`    | `200`   | non-negative integer | Maximum non-current match ranges rendered. `0` disables non-current ranges.                           |

## EasyMotion settings

These settings control the visual appearance of EasyMotion character-search
labels.

| Path                              | Default    | Accepted values         | Effect                                                                                        |
| --------------------------------- | ---------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| `easymotion.labelColor` | `\x1b[31m` | ANSI escape code string | Color applied to EasyMotion label characters (e.g. `\x1b[31m` for red, `\x1b[32m` for green). |

Search is literal by default and prompt-local. `?` starts backward search, empty
`/` or `?` recalls the previous successful query, and `Up` / `Down` navigate
in-memory history while a search is pending. Prefix a pending query with `\r`
for bounded regex search. Vim highlight groups, offsets, and cross-prompt
history are not supported. `:noh` / `:nohlsearch` clear current prompt search
highlights without changing text or registers.

## Feedback settings

Optional feedback keeps default modal editing quiet while helping users
understand confusing no-ops.

| Path                      | Default | Accepted values     | Effect                                                                                                           |
| ------------------------- | ------- | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `feedback.noop` | `"off"` | `"off"`, `"status"` | `"status"` shows one transient info row for selected no-ops such as unmapped normal keys or protected shortcuts. |

Invalid feedback values warn and fall back to `"off"` without discarding valid
sibling settings.

Example:

```json
{
  "feedback": { "noop": "status" }
}
```

## Prompt-native structure settings

These settings enable/disable prompt-native structure text objects after
parsing. Disabled structures become safe no-ops; classic word/quote/bracket text
objects still work.

| Path                                                | Default | Effect                                 |
| --------------------------------------------------- | ------- | -------------------------------------- |
| `promptStructures.enabled`                | `true`  | Enables all prompt-native structures.  |
| `promptStructures.targets.codeFence`      | `true`  | Enables code fence text object target. |
| `promptStructures.targets.headingSection` | `true`  | Enables heading section target.        |
| `promptStructures.targets.listItem`       | `true`  | Enables list item target.              |
| `promptStructures.targets.tag`            | `true`  | Enables XML-ish tag target.            |
| `promptStructures.targets.errorBlock`     | `true`  | Enables pasted error block target.     |

## UI settings

`ui` is the only supported status/UI config surface. Vim/Neovim
aliases such as `showmode`, `showcmd`, and `ruler` are not supported.

### Status

| Path                           | Default                                                      | Accepted values                                                   | Effect                                                                |
| ------------------------------ | ------------------------------------------------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `ui.status.enabled`  | `true`                                                       | boolean                                                           | Enables/disables all status text in the editor border.                |
| `ui.status.position` | `"left"`                                                     | `"left"`, `"right"`                                               | Aligns the complete ordered status group at the selected border edge. |
| `ui.status.items`    | `["mode", "pendingOperator", "selection", "cursorPosition"]` | array of `mode`, `pendingOperator`, `selection`, `cursorPosition` | Ordered status items to render. Empty/invalid arrays do not override. |

Status item meanings:

| Item              | Shows                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `mode`            | Mode label when enabled. Active macro recording shows `REC {slot}` at the mode item's order position when present and prepended otherwise. |
| `pendingOperator` | Pending prefixes with an ellipsis, such as `d…`, `g…`, `/query…`, `m…`, or `:command…`.                                                    |
| `selection`       | Visual selection summary and preview when enabled.                                                                                         |
| `cursorPosition`  | Cursor position when `ui.cursorPosition.enabled` is true.                                                                                  |

`position` aligns the complete status sequence, so mode, pending state,
selection, cursor position, and macro recording always move together. The
aligned group is truncated as needed to preserve terminal width.

### Mode labels

| Path                                         | Default     | Accepted values  | Effect                                                     |
| -------------------------------------------- | ----------- | ---------------- | ---------------------------------------------------------- |
| `ui.mode.enabled`                  | `true`      | boolean          | Shows/hides mode label when `mode` status item is present. |
| `ui.mode.labels.insert`            | `"INSERT"`  | non-empty string | Full-width insert label.                                   |
| `ui.mode.labels.normal`            | `"NORMAL"`  | non-empty string | Full-width normal label.                                   |
| `ui.mode.labels.visual`            | `"VISUAL"`  | non-empty string | Full-width visual char label.                              |
| `ui.mode.labels.visualLine`        | `"V-LINE"`  | non-empty string | Full-width visual line label.                              |
| `ui.mode.labels.visualBlock`       | `"V-BLOCK"` | non-empty string | Full-width visual block label.                             |
| `ui.mode.narrowLabels.insert`      | `"I"`       | non-empty string | Narrow insert label.                                       |
| `ui.mode.narrowLabels.normal`      | `"N"`       | non-empty string | Narrow normal label.                                       |
| `ui.mode.narrowLabels.visual`      | `"V"`       | non-empty string | Narrow visual char label.                                  |
| `ui.mode.narrowLabels.visualLine`  | `"VL"`      | non-empty string | Narrow visual line label.                                  |
| `ui.mode.narrowLabels.visualBlock` | `"VB"`      | non-empty string | Narrow visual block label.                                 |

Narrow labels are used when the prompt width is too small for the full label.

### Mode label colors

| Path                 | Default | Accepted values                              | Effect                                                     |
| -------------------- | ------- | -------------------------------------------- | ---------------------------------------------------------- |
| `ui.mode.colors`     | `{}`    | object keyed by mode                         | Per-mode label colors. Absent modes render as plain text.  |
| `ui.mode.colors.<mode>.bg` | absent | palette index `0`–`255` or `"#rrggbb"` | Background of the mode label block.                        |
| `ui.mode.colors.<mode>.fg` | absent | palette index `0`–`255` or `"#rrggbb"` | Foreground of the mode label block.                        |

`<mode>` is `insert`, `normal`, `visual`, `visualLine`, or `visualBlock`. When
the current mode has a `bg` or `fg`, its label (full or narrow) renders as a
colored block with one space of padding on each side. `visualLine` and
`visualBlock` use the `visual` colors unless they have their own entry.

A palette index uses the terminal's 256-color palette, so indices `0`–`15`
follow your terminal theme. A hex string is drawn as 24-bit color regardless of
theme. Colors are off by default.

Global and project config merge per mode: a project entry for `insert` replaces
the global `insert` entry and keeps the global `normal` entry. Trusted JS
`vim.ui.mode.colors` replaces the whole record.

Invalid values warn and are ignored per field: an unknown mode, a non-object
entry, an unknown key inside an entry, or a color that is not an integer
`0`–`255` or a 6-digit `#rrggbb` string. Valid sibling colors still apply.

Example for a Solarized terminal palette (`2` green, `4` blue, `5` magenta,
`15` bright white):

```json
{
  "ui": {
    "mode": {
      "colors": {
        "normal": { "bg": 2, "fg": 15 },
        "insert": { "bg": 4, "fg": 15 },
        "visual": { "bg": 5, "fg": 15 }
      }
    }
  }
}
```

### Selection status

| Path                                     | Default | Accepted values      | Effect                                                                                               |
| ---------------------------------------- | ------- | -------------------- | ---------------------------------------------------------------------------------------------------- |
| `ui.selection.enabled`         | `true`  | boolean              | Shows/hides visual selection summary and preview in status. Does not affect inline visual highlight. |
| `ui.selection.previewMaxChars` | `16`    | non-negative integer | Max visible characters in status selection preview before truncation.                                |

### Cursor position status

| Path                                  | Default             | Accepted values                                | Effect                                                                                            |
| ------------------------------------- | ------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `ui.cursorPosition.enabled` | `true`              | boolean                                        | Enables cursor position status when `cursorPosition` item is present.                             |
| `ui.cursorPosition.base`    | `1`                 | `0` or `1`                                     | Display base for line and column. `1` matches common editor UI; `0` matches internal coordinates. |
| `ui.cursorPosition.format`  | `"{line}:{column}"` | string containing both `{line}` and `{column}` | Format template for cursor position. Both placeholders are required.                              |

Example cursor formats:

```json
{
  "format": "{line}:{column}"
}
```

```json
{
  "format": "L{line}:C{column}"
}
```

### Workbench row reservation

| Path                                  | Default | Accepted values         | Effect                                                                                                            |
| ------------------------------------- | ------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ui.workbench.reservedRows` | `0`     | integer from `0` to `5` | Reserves width-safe rows below the prompt for `/`, `?`, `:` input, Ex/search messages, and substitution results. |

Default `0` preserves the existing idle layout: no blank workbench row is
reserved until search, Ex input, success, or error feedback is active.
Active feedback still reserves one row. Setting `reservedRows` to `1` or more
keeps that many rows below the prompt even when idle; active feedback renders in
the first reserved row without subtracting extra height. Values below `0`, above
`5`, non-integers, and non-numbers warn and fall back to `0` while valid sibling
UI settings still apply.

Example stable two-row command area:

```json
{
  "ui": {
    "workbench": { "reservedRows": 2 }
  }
}
```

## Full default reference

This is the resolved default shape. Comments are not valid JSON; this block
omits comments so it can be copied.

```json
{
  "startMode": "insert",
  "clipboard": "none",
  "cursor": {
    "insert": "bar",
    "normal": "block",
    "visual": "block",
    "visualLine": "block",
    "visualBlock": "block"
  },
  "keymap": {
    "operators": {
      "delete": ["d"],
      "change": ["c"],
      "yank": ["y"]
    },
    "motions": {
      "left": ["h"],
      "down": ["j"],
      "up": ["k"],
      "right": ["l"],
      "wordForward": ["w"],
      "wordBackward": ["b"],
      "wordEnd": ["e"],
      "wordForwardBig": ["W"],
      "wordBackwardBig": ["B"],
      "wordEndBig": ["E"],
      "wordPreviousEnd": ["ge"],
      "wordPreviousEndBig": ["gE"],
      "lineStart": ["0"],
      "lineEnd": ["$"],
      "firstNonBlank": ["^", "_"],
      "bufferStart": ["gg"],
      "bufferEnd": ["G"],
      "matchingPair": ["%"]
    },
    "commands": {
      "insertBefore": ["i"],
      "insertAfter": ["a"],
      "insertLineStart": ["I"],
      "insertLineEnd": ["A"],
      "openLineBelow": ["o"],
      "openLineAbove": ["O"],
      "visualChar": ["v"],
      "visualLine": ["V"],
      "visualBlock": [],
      "deleteChar": ["x"],
      "deleteToLineEnd": ["D"],
      "changeToLineEnd": ["C"],
      "yankLine": ["Y"],
      "joinLine": ["J"],
      "pasteAfter": ["p"],
      "pasteBefore": ["P"],
      "incrementNumber": ["ctrl+a"],
      "decrementNumber": ["ctrl+x"],
      "toggleCase": ["~"],
      "replaceChar": ["r"],
      "substituteChar": ["s"],
      "substituteLine": ["S"],
      "findCharForward": ["f"],
      "findCharBackward": ["F"],
      "tillCharForward": ["t"],
      "tillCharBackward": ["T"],
      "repeatCharSearch": [";"],
      "repeatCharSearchReverse": [","],
      "startSearch": ["/"],
      "startSearchBackward": ["?"],
      "repeatSearch": ["n"],
      "repeatSearchReverse": ["N"],
      "searchWordForward": ["*"],
      "searchWordBackward": ["#"],
      "startExCommand": [":"],
      "repeatChange": ["."],
      "reselectVisual": ["gv"],
      "undo": ["u"],
      "redo": ["ctrl+r"],
      "deleteSurround": ["ds"],
      "changeSurround": ["cs"],
      "surroundSelection": ["S"]
    },
    "macros": {
      "record": ["q"],
      "play": ["@"]
    },
    "marks": {
      "set": ["m"],
      "jumpExact": ["`"],
      "jumpLine": ["'"]
    },
    "operatorMotions": {
      "delete": [
        "left",
        "down",
        "up",
        "right",
        "wordForward",
        "wordBackward",
        "wordEnd",
        "wordForwardBig",
        "wordBackwardBig",
        "wordEndBig",
        "wordPreviousEnd",
        "wordPreviousEndBig",
        "lineStart",
        "firstNonBlank",
        "lineEnd",
        "bufferStart",
        "bufferEnd",
        "matchingPair"
      ],
      "change": [
        "left",
        "down",
        "up",
        "right",
        "wordForward",
        "wordBackward",
        "wordEnd",
        "wordForwardBig",
        "wordBackwardBig",
        "wordEndBig",
        "wordPreviousEnd",
        "wordPreviousEndBig",
        "lineStart",
        "firstNonBlank",
        "lineEnd",
        "bufferStart",
        "bufferEnd",
        "matchingPair"
      ],
      "yank": [
        "left",
        "down",
        "up",
        "right",
        "wordForward",
        "wordBackward",
        "wordEnd",
        "wordForwardBig",
        "wordBackwardBig",
        "wordEndBig",
        "wordPreviousEnd",
        "wordPreviousEndBig",
        "lineStart",
        "firstNonBlank",
        "lineEnd",
        "bufferStart",
        "bufferEnd",
        "matchingPair"
      ]
    }
  },
  "macros": {
    "enabled": true,
    "slots": [
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
      "g",
      "h",
      "i",
      "j",
      "k",
      "l",
      "m",
      "n",
      "o",
      "p",
      "q",
      "r",
      "s",
      "t",
      "u",
      "v",
      "w",
      "x",
      "y",
      "z"
    ],
    "maxReplaySteps": 1000
  },
  "marks": {
    "enabled": true,
    "slots": [
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
      "g",
      "h",
      "i",
      "j",
      "k",
      "l",
      "m",
      "n",
      "o",
      "p",
      "q",
      "r",
      "s",
      "t",
      "u",
      "v",
      "w",
      "x",
      "y",
      "z"
    ]
  },
  "search": {
    "highlight": true,
    "highlightCurrent": true,
    "clearOnCancel": true,
    "clearOnInsert": true,
    "maxHighlights": 200
  },
  "ui": {
    "status": {
      "enabled": true,
      "position": "left",
      "items": ["mode", "pendingOperator", "selection", "cursorPosition"]
    },
    "mode": {
      "enabled": true,
      "labels": {
        "insert": "INSERT",
        "normal": "NORMAL",
        "visual": "VISUAL",
        "visualLine": "V-LINE",
        "visualBlock": "V-BLOCK"
      },
      "narrowLabels": {
        "insert": "I",
        "normal": "N",
        "visual": "V",
        "visualLine": "VL",
        "visualBlock": "VB"
      }
    },
    "selection": {
      "enabled": true,
      "previewMaxChars": 16
    },
    "cursorPosition": {
      "enabled": true,
      "base": 1,
      "format": "{line}:{column}"
    },
    "workbench": {
      "reservedRows": 0
    }
  }
}
```

## Practical examples

### Minimal normal-mode startup

```json
{
  "startMode": "normal"
}
```

### Project override for one cursor style

Global settings can keep broad defaults. Project settings can override one
field:

```json
{
  "cursor": {
    "insert": "underline"
  }
}
```

### Add visual block binding while keeping image paste shortcuts

```json
{
  "keymap": {
    "commands": {
      "visualBlock": ["<A-b>"]
    }
  }
}
```

`Ctrl-v`, Windows-style `Alt-v`, and `Ctrl-Alt-v` still delegate to Pi
image/clipboard paste. Plain `B` is a default WORD motion, so it is not a safe
visual-block example key.

### Opt into Ctrl-v visual block ownership

```json
{
  "keymap": {
    "commands": {
      "visualBlock": ["<C-v>"]
    },
    "allowProtectedOverrides": ["<C-v>"]
  }
}
```

Use this only when Vim-style visual block on `Ctrl-v` is more important than
delegating Pi image paste from normal and visual modes.

### Remap operator and motion

```json
{
  "keymap": {
    "operators": {
      "delete": ["z"]
    },
    "motions": {
      "wordForward": ["gw"]
    }
  }
}
```

With this config, `zz` deletes a line and `zgw` deletes by the configured
`wordForward` motion.

### Disable one operator-motion combination

```json
{
  "keymap": {
    "operatorMotions": {
      "delete": ["wordForward", "lineEnd"],
      "change": [
        "wordForward",
        "wordBackward",
        "wordEnd",
        "lineStart",
        "firstNonBlank",
        "lineEnd"
      ],
      "yank": ["wordForward", "wordBackward", "wordEnd", "lineStart", "firstNonBlank", "lineEnd"]
    }
  }
}
```

Now delete only accepts `d{wordForward}` and `d{lineEnd}` among finite operator
motions.

### Status with cursor position

```json
{
  "ui": {
    "status": {
      "enabled": true,
      "items": ["mode", "pendingOperator", "selection", "cursorPosition"]
    },
    "cursorPosition": {
      "enabled": true,
      "base": 1,
      "format": "L{line}:C{column}"
    }
  }
}
```

### Custom right-aligned mode labels

```json
{
  "ui": {
    "status": {
      "position": "right"
    },
    "mode": {
      "labels": {
        "normal": "COMMAND",
        "insert": "TYPE"
      },
      "narrowLabels": {
        "normal": "C",
        "insert": "T"
      }
    }
  }
}
```

### Search highlight tuning

```json
{
  "search": {
    "highlight": true,
    "highlightCurrent": true,
    "clearOnCancel": true,
    "clearOnInsert": false,
    "maxHighlights": 50
  }
}
```

### Disable macros

```json
{
  "macros": {
    "enabled": false
  }
}
```

### Restrict macro and mark slots

```json
{
  "macros": {
    "slots": ["a", "b", "c"],
    "maxReplaySteps": 100
  },
  "marks": {
    "slots": ["a", "b", "c"]
  }
}
```

## Troubleshooting

### Settings warning notification

The notification only reports the warning count. Run `:vimdoctor` for the first
actionable warning. To isolate the failing setting, check project config
first, then global config:

1. Review `.pi/extension-config/pi-vim/` at the repository root.
2. Review `<agent-dir>/extension-config/pi-vim/` for global values.
3. Temporarily remove or narrow one setting block at a time and start a new
    Pi session.

Common fixes:

- Ensure JSON/JSONC is valid and check higher-priority candidates first.
- Ensure the file holds a JSON object.
- Use `"normal"` or `"insert"` for `startMode`.
- Use `"none"`, `"unnamed"`, or `"unnamedplus"` for `clipboard`.
- Use `"block"`, `"bar"`, or `"underline"` for cursor styles.
- Use action names exactly as documented.
- Do not map protected Pi shortcuts.
- Use `ui`, not `vimOptions`.

### Binding does nothing

Possible causes:

- Binding targets unsupported action name.
- Binding uses protected key.
- Binding is shadowed by longer prefix.
- Operator motion is not in `operatorMotions` allow-list.
- Feature has built-in special handling, e.g. protected Pi paste shortcuts are
    delegated unless explicitly allow-listed.

### Cursor style does not change

Cursor shape hints are terminal-dependent. `bar` cursor additionally needs Pi
TUI hardware cursor visibility, which pi-vim manages when the API is
available. Some terminals still ignore shape escapes.
