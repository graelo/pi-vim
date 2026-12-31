import { expect, test } from "vitest";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { VimEditorOptions } from "../src/types.ts";

import {
  cloneResolvedVimOptions,
  DEFAULT_VIM_OPTIONS,
  loadVimOptions,
  resolveVimOptions,
} from "../src/config.ts";
import { configDirs } from "./config-files.ts";

test("VimEditorOptions accepts partial consumer config shapes", () => {
  const options = {
    keymap: {
      motions: { halfPageDown: ["<C-d>"] },
      commands: { replaceChar: ["R"], toggleCase: ["~"] },
    },
    promptStructures: { targets: { codeFence: false } },
  } satisfies VimEditorOptions;
  const redoOptions = {
    keymap: { escape: ["<D-j>"], commands: { redo: ["ctrl+r"], showKeybindings: ["gk"] } },
  } satisfies VimEditorOptions;
  const preChangeUiOptions = {
    ui: {
      status: { enabled: true, items: ["mode"] },
      mode: {
        enabled: true,
        labels: { insert: "I", normal: "N", visual: "V", visualLine: "VL", visualBlock: "VB" },
        narrowLabels: {
          insert: "I",
          normal: "N",
          visual: "V",
          visualLine: "VL",
          visualBlock: "VB",
        },
      },
    },
  } satisfies VimEditorOptions;
  expect(options.keymap?.motions?.halfPageDown).toEqual(["<C-d>"]);
  expect(options.keymap?.commands?.replaceChar).toEqual(["R"]);
  expect(options.keymap?.commands?.toggleCase).toEqual(["~"]);
  expect(redoOptions.keymap?.escape).toEqual(["<D-j>"]);
  expect(redoOptions.keymap?.commands?.redo).toEqual(["ctrl+r"]);
  expect(redoOptions.keymap?.commands?.showKeybindings).toEqual(["gk"]);
  expect(preChangeUiOptions.ui.mode.enabled).toBe(true);
  const backwardSearchOptions = {
    keymap: { commands: { startSearchBackward: ["?"] } },
  } satisfies VimEditorOptions;
  expect(backwardSearchOptions.keymap?.commands?.startSearchBackward).toEqual(["?"]);
  expect(options.promptStructures.targets?.codeFence).toBe(false);
});

test("uses defaults when settings are absent", () => {
  const options = resolveVimOptions(undefined).options;
  expect(options).toEqual(DEFAULT_VIM_OPTIONS);
  expect(options.ui?.status.position).toBe("left");
});

test("compiles resolved options and scoped lookups into one immutable plan", () => {
  const result = resolveVimOptions({
    keymap: { escape: ["<C-j>"], motions: { wordForward: ["zw"] } },
    promptTransforms: { commands: { quote: ["qte"] } },
  });

  expect(result.plan.options).toBe(result.options);
  expect(Object.isFrozen(result.plan)).toBe(true);
  expect(Object.isFrozen(result.plan.options)).toBe(true);
  expect(Object.isFrozen(result.plan.options.keymap?.motions.wordForward)).toBe(true);
  expect(Object.isFrozen(result.plan.scopes)).toBe(true);
  expect(result.plan.scopes.normal.exact.zw?.id).toBe("motion.wordForward");
  expect(result.plan.scopes.normal.prefixes.z).toEqual(["zw"]);
  expect(result.plan.scopes.operatorPending.exact.zw?.id).toBe("motion.wordForward");
  expect(result.plan.scopes.operatorPending.exact["ctrl+j"]?.kind).toBe("escape");
  expect(result.plan.scopes.normal.prefixes.ctrl).toBeUndefined();
  expect(result.plan.scopes.insert.exact.zw).toBeUndefined();
  expect(() =>
    (result.plan.options.keymap!.motions.wordForward as unknown as string[]).push("custom-word"),
  ).toThrow();
});

test("named terminal keys compile atomically without character prefixes", () => {
  const result = resolveVimOptions({ keymap: { commands: { undo: ["<Home>", "<F1>"] } } });

  expect(result.plan.scopes.normal.exact.home?.id).toBe("command.undo");
  expect(result.plan.scopes.normal.exact.f1?.id).toBe("command.undo");
  expect(result.plan.scopes.normal.prefixes.h).toBeUndefined();
  expect(result.plan.scopes.normal.prefixes.f).toBeUndefined();
});

test("immutable plan does not share configured nested fields", () => {
  const settings = {
    keymap: { motions: { wordForward: ["q"] }, commands: { openLineBelow: ["n"] } },
    promptTransforms: { commands: { quote: ["qte"] } },
    ui: {
      status: { items: ["mode", "selection"] },
      mode: { labels: { normal: "COMMAND" } },
    },
  };
  const options = resolveVimOptions(settings).options;

  expect(settings.keymap.motions.wordForward).toEqual(["q"]);
  expect(settings.keymap.commands.openLineBelow).toEqual(["n"]);
  expect(settings.promptTransforms.commands.quote).toEqual(["qte"]);
  expect(settings.ui.status.items).toEqual(["mode", "selection"]);
  expect(settings.ui.mode.labels.normal).toBe("COMMAND");
  expect(options.keymap?.motions.wordForward).not.toBe(settings.keymap.motions.wordForward);
  expect(options.ui?.status.items).not.toBe(settings.ui.status.items);
  expect(Object.isFrozen(settings.keymap.motions.wordForward)).toBe(false);
  expect(Object.isFrozen(settings.ui.status.items)).toBe(false);
  expect(options.keymap?.motions.left).toEqual(["h", "left"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.left).toEqual(["h", "left"]);
});

test("parses valid global settings", () => {
  const result = resolveVimOptions({
    startMode: "normal",
    cursor: {
      insert: "underline",
      normal: "bar",
      visual: "block",
      visualLine: "underline",
      visualBlock: "bar",
    },
  });
  expect(result.warnings).toEqual([]);
  expect(result.options.startMode).toBe("normal");
  expect(result.options.cursor).toEqual({
    insert: "underline",
    normal: "bar",
    visual: "block",
    visualLine: "underline",
    visualBlock: "bar",
  });
});

test("clipboard defaults to none and accepts only Vim clipboard values", () => {
  expect(resolveVimOptions(undefined).options.clipboard).toBe("none");

  const result = resolveVimOptions({ clipboard: "unnamed" }, { clipboard: "unnamedplus" });
  expect(result.warnings).toEqual([]);
  expect(result.options.clipboard).toBe("unnamedplus");

  const invalid = resolveVimOptions({ clipboard: "unnamed" }, { clipboard: "unnamed,autoselect" });
  expect(invalid.options.clipboard).toBe("unnamed");
  expect(invalid.warnings).toHaveLength(1);
  expect(invalid.warnings[0]).toContain("unsupported clipboard");
});

test("project settings override global settings field by field", () => {
  const result = resolveVimOptions(
    { startMode: "normal", cursor: { insert: "underline", visual: "underline" } },
    { cursor: { insert: "bar", visualLine: "bar" } },
  );
  expect(result.options.startMode).toBe("normal");
  expect(result.options.cursor).toEqual({
    insert: "bar",
    normal: "block",
    visual: "underline",
    visualLine: "bar",
    visualBlock: "block",
  });
});

test("project keymap overrides restore defaults removed by global conflicts", () => {
  const result = resolveVimOptions(
    { keymap: { motions: { wordForward: ["q"] } } },
    { keymap: { motions: { wordForward: ["e"] } } },
  );

  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.motions.wordForward).toEqual(["e"]);
  expect(result.options.keymap?.macros.record).toEqual(["q"]);
});

test("leader defaults unset and resolves printable, invalid, and null layers", () => {
  expect(resolveVimOptions(undefined).options.leader).toBeUndefined();

  const invalidProject = resolveVimOptions(
    { leader: "," },
    { leader: "too-long", startMode: "normal" },
  );
  expect(invalidProject.options.leader).toBe(",");
  expect(invalidProject.options.startMode).toBe("normal");
  expect(invalidProject.warnings).toEqual([
    "project config: leader must be one printable character or null",
  ]);

  const cleared = resolveVimOptions({ leader: "," }, { leader: null });
  expect(cleared.options.leader).toBeUndefined();
});

test("expands retained leader mappings with final project leader", () => {
  const result = resolveVimOptions(
    {
      leader: ",",
      keymap: {
        commands: { undo: ["<Leader>u"] },
      },
    },
    { leader: " " },
  );

  expect(result.warnings).toEqual([]);
  expect(result.options.leader).toBe(" ");
  expect(result.options.keymap?.leader).toBe(" ");
  expect(result.options.keymap?.commands.undo).toEqual([" u"]);
});

test("leader mapping warnings drop only affected keys", () => {
  const configured = resolveVimOptions({
    leader: ",",
    keymap: { commands: { undo: ["<leader>", "g<leader>x", "<leader>u"] } },
  });
  expect(configured.options.keymap?.commands.undo).toEqual([",u"]);
  expect(configured.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("contains unsupported key"),
      expect.stringContaining("cannot bind a lone <leader>"),
    ]),
  );

  const missing = resolveVimOptions({ keymap: { motions: { wordForward: ["<leader>w"] } } });
  expect(missing.options.keymap?.motions.wordForward).toEqual(["w"]);
  expect(missing.options.keymap?.leader).toBeUndefined();
  expect(missing.warnings).toEqual([expect.stringContaining("uses <leader> but leader is unset")]);
});

test("invalid higher-layer leader mappings preserve lower valid bindings", () => {
  const classic = resolveVimOptions(
    { keymap: { commands: { undo: ["U"] } } },
    { keymap: { commands: { undo: ["<leader>u"] } } },
  );
  expect(classic.options.keymap?.commands.undo).toEqual(["U"]);

  const mixed = resolveVimOptions(
    { keymap: { commands: { undo: ["U"] } } },
    { keymap: { commands: { undo: ["<leader>u", "Z"] } } },
  );
  expect(mixed.options.keymap?.commands.undo).toEqual(["Z"]);
});

test("protected leader suffixes are rejected without dropping valid siblings", () => {
  const result = resolveVimOptions({
    leader: ",",
    keymap: {
      commands: { undo: ["<leader>ctrl+p", "<leader><C-p>", "<leader>q"] },
    },
  });
  expect(result.options.keymap?.commands.undo).toEqual([",q"]);
  expect(
    result.warnings.filter((warning) => warning.includes("contains protected key ctrl+p")),
  ).toHaveLength(2);
});

test("shift+letter bindings warn without dropping valid siblings", () => {
  const result = resolveVimOptions({
    keymap: {
      commands: { deleteCharBefore: ["<S-x>", "shift+X", "Z"] },
      operators: { delete: ["gshift+d"] },
      insert: { openLineBelow: ["shift+o"] },
    },
  });
  expect(result.options.keymap?.commands.deleteCharBefore).toEqual(["Z"]);
  expect(result.options.keymap?.operators.delete).toEqual(["d"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("commands.deleteCharBefore contains shift+x; use X instead"),
      expect.stringContaining("commands.deleteCharBefore contains shift+X; use X instead"),
      expect.stringContaining("operators.delete contains shift+d; use D instead"),
      expect.stringContaining("insert.openLineBelow contains shift+o; use O instead"),
    ]),
  );
});

test("rejected insert and text-object leader keys do not reserve normal grammar", () => {
  const result = resolveVimOptions({
    leader: ",",
    keymap: {
      escape: ["<leader>q"],
      insert: { openLineBelow: ["<leader>o"] },
      textObjects: { targets: { word: ["<leader>w"] } },
    },
  });

  expect(result.options.keymap?.leader).toBeUndefined();
  expect(result.options.keymap?.commands.repeatCharSearchReverse).toEqual([","]);
  expect(result.options.keymap?.escape).toEqual([]);
  expect(result.options.keymap?.insert.openLineBelow).toEqual([]);
  expect(result.options.keymap?.textObjects.targets.word).toEqual(["w"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("unsupported printable text sequence <leader>q"),
      expect.stringContaining("unsupported printable text sequence <leader>o"),
      expect.stringContaining("unsupported multi-key text object binding <leader>w"),
    ]),
  );
});

test("parses configured status position and mode labels", () => {
  const result = resolveVimOptions({
    ui: {
      status: { position: "right" },
      mode: {
        labels: { normal: "COMMAND" },
        narrowLabels: { normal: "C" },
      },
    },
  });

  expect(result.warnings).toEqual([]);
  expect(result.options.ui?.status.position).toBe("right");
  expect(result.options.ui?.mode.labels.normal).toBe("COMMAND");
  expect(result.options.ui?.mode.narrowLabels.normal).toBe("C");
  expect(result.options.ui?.mode.labels.insert).toBe("INSERT");
});

test("retains inherited status position when a later value is invalid", () => {
  const result = resolveVimOptions(
    { ui: { status: { position: "right" } } },
    {
      ui: {
        status: { position: "center" },
        mode: { enabled: false, labels: { normal: "COMMAND" } },
      },
    },
  );

  expect(result.options.ui?.status.position).toBe("right");
  expect(result.options.ui?.mode.enabled).toBe(false);
  expect(result.options.ui?.mode.labels.normal).toBe("COMMAND");
  expect(result.warnings).toEqual(['project config: ui.status.position must be "left" or "right"']);
});

test("merges status position across global, JS, and project fields", () => {
  const result = resolveVimOptions(
    { ui: { status: { position: "right" } } },
    {
      ui: { status: { position: "right" }, mode: { narrowLabels: { normal: "P" } } },
    },
    {
      partial: {
        ui: { status: { position: "left" }, mode: { labels: { normal: "JS" } } },
      },
    },
  );

  expect(result.warnings).toEqual([]);
  expect(result.options.ui?.status.position).toBe("right");
  expect(result.options.ui?.mode.labels.normal).toBe("JS");
  expect(result.options.ui?.mode.narrowLabels.normal).toBe("P");
});

test("parses workbench reserved rows field-by-field", () => {
  const valid = resolveVimOptions({
    ui: { workbench: { reservedRows: 2 }, status: { enabled: false } },
  });
  expect(valid.warnings).toEqual([]);
  expect(valid.options.ui?.workbench.reservedRows).toBe(2);
  expect(valid.options.ui?.status.enabled).toBe(false);

  const invalid = resolveVimOptions({
    ui: { workbench: { reservedRows: 99 }, mode: { labels: { normal: "COMMAND" } } },
  });
  expect(invalid.options.ui?.workbench.reservedRows).toBe(0);
  expect(invalid.options.ui?.mode.labels.normal).toBe("COMMAND");
  expect(
    invalid.warnings.some((warning) =>
      warning.includes("ui.workbench.reservedRows must be an integer between 0 and 5"),
    ),
  ).toBe(true);
});

test("rejects legacy vimOptions aliases in favor of UI config", () => {
  const result = resolveVimOptions({
    vimOptions: { showmode: false, showcmd: false, ruler: true },
    ui: { mode: { enabled: true }, cursorPosition: { enabled: true } },
  });

  expect(result.options.ui?.mode.enabled).toBe(true);
  expect(result.options.ui?.status.items).toContain("pendingOperator");
  expect(result.options.ui?.cursorPosition.enabled).toBe(true);
  expect(
    result.warnings.some((warning) => warning.includes("vimOptions is no longer supported")),
  ).toBe(true);
});

test("parses configured keymap and rejects protected keys", () => {
  const result = resolveVimOptions({
    keymap: {
      escape: ["<C-j>", "<D-j>"],
      operators: { delete: ["q"], lowercase: ["zu"], uppercase: ["ctrl+c"], change: ["c"] },
      motions: { wordForward: ["e"] },
      commands: {
        openLineBelow: ["n"],
        toggleCase: ["~"],
        visualBlock: ["<C-v>", "<A-x>"],
        startExCommand: ["<A-;>"],
        startSearchBackward: ["<A-?>"],
        redo: ["<C-r>", "ctrl+c"],
        openLineAbove: ["<C-S-p>"],
      },
      macros: { record: ["m"], play: ["r"] },
      marks: { set: ["s"], jumpExact: ["<A-m>"], jumpLine: ["'"] },
      operatorMotions: { delete: ["wordForward"], lowercase: ["wordForward"] },
    },
  });

  expect(result.options.keymap?.escape).toEqual(["ctrl+j", "super+j"]);
  expect(result.options.keymap?.operators.delete).toEqual(["q"]);
  expect(result.options.keymap?.operators.lowercase).toEqual(["zu"]);
  expect(result.options.keymap?.operators.uppercase).toEqual(["gU"]);
  expect(result.options.keymap?.operators.change).toEqual(["c"]);
  expect(result.options.keymap?.motions.wordForward).toEqual(["e"]);
  expect(result.options.keymap?.commands.openLineBelow).toEqual(["n"]);
  expect(result.options.keymap?.commands.toggleCase).toEqual(["~"]);
  expect(result.options.keymap?.commands.visualBlock).toEqual(["alt+x"]);
  expect(result.options.keymap?.commands.startExCommand).toEqual(["alt+;"]);
  expect(result.options.keymap?.commands.startSearchBackward).toEqual(["alt+?"]);
  expect(result.options.keymap?.commands.redo).toEqual(["ctrl+r"]);
  expect(result.options.keymap?.commands.openLineAbove).toEqual(["O"]);
  expect(result.options.keymap?.macros.record).toEqual(["m"]);
  expect(result.options.keymap?.macros.play).toEqual(["r"]);
  expect(result.options.keymap?.marks.set).toEqual(["s"]);
  expect(result.options.keymap?.marks.jumpExact).toEqual(["alt+m"]);
  expect(result.options.keymap?.marks.jumpLine).toEqual(["'"]);
  expect(result.options.keymap?.operatorMotions.delete).toEqual(["wordForward"]);
  expect(result.options.keymap?.operatorMotions.lowercase).toEqual(["wordForward"]);
  expect(result.warnings.some((warning) => warning.includes("protected key"))).toBe(true);
});

test("insert escape aliases validate independently from normal keymap", () => {
  const result = resolveVimOptions({
    keymap: {
      escape: ["<C-j>", "<D-j>", "j", "<C-c>", 42],
      motions: { down: ["J"], up: ["K"] },
    },
  });

  expect(result.options.keymap?.escape).toEqual(["ctrl+j", "super+j"]);
  expect(result.options.keymap?.motions.down).toEqual(["J"]);
  expect(result.options.keymap?.motions.up).toEqual(["K"]);
  expect(result.options.keymap?.motions.left).toEqual(["h", "left"]);
  expect(result.options.keymap?.motions.right).toEqual(["l", "right"]);
  expect(result.options.keymap?.macros.record).toEqual(["q"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("escape contains unsupported printable text sequence j"),
      expect.stringContaining("escape contains protected key ctrl+c"),
      expect.stringContaining("escape contains unsupported key"),
    ]),
  );
});

test("raw text insert escape aliases are rejected", () => {
  const result = resolveVimOptions({ keymap: { escape: ["jk", "jj", "space"] } });

  expect(result.options.keymap?.escape).toEqual([]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("escape contains unsupported printable text sequence jk"),
      expect.stringContaining("escape contains unsupported printable text sequence jj"),
      expect.stringContaining("escape contains unsupported printable text sequence space"),
    ]),
  );
});

test("invalid insert escape config falls back without dropping valid siblings", () => {
  const result = resolveVimOptions({
    keymap: {
      escape: "<D-j>",
      commands: { openLineBelow: ["n"] },
    },
  });

  expect(result.options.keymap?.escape).toEqual([]);
  expect(result.options.keymap?.commands.openLineBelow).toEqual(["n"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("escape must be an array")]),
  );
});

test("project insert escape aliases can clear global aliases", () => {
  const result = resolveVimOptions({ keymap: { escape: ["<D-j>"] } }, { keymap: { escape: [] } });

  expect(result.options.keymap?.escape).toEqual([]);
  expect(result.warnings).toEqual([]);
});

test("default insert keymap is empty", () => {
  const result = resolveVimOptions(undefined);
  expect(result.options.keymap?.insert.openLineBelow).toEqual([]);
  expect(result.options.keymap?.insert.openLineAbove).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordBackward).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordForward).toEqual([]);
  expect(result.options.keymap?.insert.deleteLineBackward).toEqual([]);
  expect(result.options.keymap?.insert.deleteLineForward).toEqual([]);
  expect(result.options.keymap?.insert.moveWordBackward).toEqual([]);
  expect(result.options.keymap?.insert.moveWordForward).toEqual([]);
  expect(result.options.keymap?.insert.moveLineStart).toEqual([]);
  expect(result.options.keymap?.insert.moveLineEnd).toEqual([]);
});

test("accepts configured insert open line below", () => {
  const result = resolveVimOptions({
    keymap: { insert: { openLineBelow: ["ctrl+j"] } },
  });
  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.insert.openLineBelow).toEqual(["ctrl+j"]);
  expect(result.options.keymap?.insert.openLineAbove).toEqual([]);
});

test("accepts configured insert open line above", () => {
  const result = resolveVimOptions({
    keymap: { insert: { openLineAbove: ["ctrl+k"] } },
  });
  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.insert.openLineAbove).toEqual(["ctrl+k"]);
  expect(result.options.keymap?.insert.openLineBelow).toEqual([]);
});

test("rejects raw printable text in insert bindings", () => {
  const result = resolveVimOptions({
    keymap: { insert: { openLineBelow: ["j", "space"] } },
  });
  expect(result.options.keymap?.insert.openLineBelow).toEqual([]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining(
        "insert.openLineBelow contains unsupported printable text sequence j",
      ),
      expect.stringContaining(
        "insert.openLineBelow contains unsupported printable text sequence space",
      ),
    ]),
  );
});

test("rejects protected key in insert binding without allow-list", () => {
  const result = resolveVimOptions({
    keymap: { insert: { openLineBelow: ["enter"] } },
  });
  expect(result.options.keymap?.insert.openLineBelow).toEqual([]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("insert.openLineBelow contains protected key enter"),
    ]),
  );
});

test("accepts allow-listed protected key in insert binding", () => {
  const result = resolveVimOptions({
    keymap: {
      insert: { openLineBelow: ["enter"] },
      allowProtectedOverrides: ["enter"],
    },
  });
  expect(result.options.keymap?.insert.openLineBelow).toEqual(["enter"]);
  expect(result.warnings).toEqual([]);
});

test("warns when insert actions share a binding", () => {
  const result = resolveVimOptions({
    keymap: {
      insert: { openLineBelow: ["ctrl+o"], openLineAbove: ["<C-O>"] },
    },
  });
  expect(result.options.keymap?.insert.openLineBelow).toEqual(["ctrl+o"]);
  expect(result.options.keymap?.insert.openLineAbove).toEqual(["ctrl+o"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining(
        "duplicate keymap.insert binding ctrl+o for openLineBelow and openLineAbove",
      ),
    ]),
  );
});

test("invalid insert binding fields preserve valid siblings", () => {
  const result = resolveVimOptions({
    keymap: {
      insert: {
        openLineBelow: ["ctrl+j"],
        unknownAction: ["ctrl+l"],
      } as Record<string, string[]>,
      commands: { openLineBelow: ["o"] },
    },
  });
  expect(result.options.keymap?.insert.openLineBelow).toEqual(["ctrl+j"]);
  expect(result.options.keymap?.insert.openLineAbove).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordBackward).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordForward).toEqual([]);
  expect(result.options.keymap?.insert.deleteLineBackward).toEqual([]);
  expect(result.options.keymap?.insert.deleteLineForward).toEqual([]);
  expect(result.options.keymap?.insert.moveWordBackward).toEqual([]);
  expect(result.options.keymap?.insert.moveWordForward).toEqual([]);
  expect(result.options.keymap?.insert.moveLineStart).toEqual([]);
  expect(result.options.keymap?.insert.moveLineEnd).toEqual([]);
  expect(result.options.keymap?.commands.openLineBelow).toEqual(["o"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("unsupported keymap.insert.unknownAction")]),
  );
});

test("non-object insert is rejected", () => {
  const result = resolveVimOptions({
    keymap: { insert: "invalid" } as Record<string, unknown>,
  });
  expect(result.options.keymap?.insert.openLineBelow).toEqual([]);
  expect(result.options.keymap?.insert.openLineAbove).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordBackward).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordForward).toEqual([]);
  expect(result.options.keymap?.insert.deleteLineBackward).toEqual([]);
  expect(result.options.keymap?.insert.deleteLineForward).toEqual([]);
  expect(result.options.keymap?.insert.moveWordBackward).toEqual([]);
  expect(result.options.keymap?.insert.moveWordForward).toEqual([]);
  expect(result.options.keymap?.insert.moveLineStart).toEqual([]);
  expect(result.options.keymap?.insert.moveLineEnd).toEqual([]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("keymap.insert must be an object")]),
  );
});

test("insert bindings compile as immutable arrays without sharing defaults", () => {
  const result = resolveVimOptions({
    keymap: { insert: { openLineBelow: ["ctrl+j"] } },
  });
  expect(Object.isFrozen(result.options.keymap!.insert.openLineBelow)).toBe(true);
  expect(DEFAULT_VIM_OPTIONS.keymap?.insert.openLineBelow).toEqual([]);
});

test("accepts configured insert edit and movement bindings", () => {
  const result = resolveVimOptions({
    keymap: {
      insert: {
        deleteWordBackward: ["ctrl+w"],
        deleteWordForward: ["alt+d"],
        deleteLineBackward: ["ctrl+u"],
        deleteLineForward: ["ctrl+k"],
        moveWordBackward: ["alt+b"],
        moveWordForward: ["alt+f"],
        moveLineStart: ["ctrl+a"],
        moveLineEnd: ["ctrl+e"],
      },
      allowProtectedOverrides: ["ctrl+u"],
    },
  });
  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.insert.deleteWordBackward).toEqual(["ctrl+w"]);
  expect(result.options.keymap?.insert.deleteWordForward).toEqual(["alt+d"]);
  expect(result.options.keymap?.insert.deleteLineBackward).toEqual(["ctrl+u"]);
  expect(result.options.keymap?.insert.deleteLineForward).toEqual(["ctrl+k"]);
  expect(result.options.keymap?.insert.moveWordBackward).toEqual(["alt+b"]);
  expect(result.options.keymap?.insert.moveWordForward).toEqual(["alt+f"]);
  expect(result.options.keymap?.insert.moveLineStart).toEqual(["ctrl+a"]);
  expect(result.options.keymap?.insert.moveLineEnd).toEqual(["ctrl+e"]);
});

test("word search command bindings remap, reject protected keys, and preserve siblings", () => {
  const result = resolveVimOptions({
    keymap: {
      commands: {
        searchWordForward: ["<C-s>", "8"],
        searchWordBackward: ["ctrl+c"],
        startSearch: ["/"],
      },
    },
  });

  expect(result.options.keymap?.commands.searchWordForward).toEqual(["ctrl+s", "8"]);
  expect(result.options.keymap?.commands.searchWordBackward).toEqual(["#"]);
  expect(result.options.keymap?.commands.startSearch).toEqual(["/"]);
  expect(result.warnings.some((warning) => warning.includes("searchWordBackward"))).toBe(true);
});

test("scroll control keys are only allowed for scroll motions", () => {
  const result = resolveVimOptions({
    keymap: {
      motions: { halfPageDown: ["<C-d>"], halfPageUp: ["<C-u>"], left: ["<C-d>"] },
      commands: { openLineBelow: ["<C-u>"] },
    },
  });

  expect(result.options.keymap?.motions.halfPageDown).toEqual(["ctrl+d"]);
  expect(result.options.keymap?.motions.halfPageUp).toEqual(["ctrl+u"]);
  expect(result.options.keymap?.motions.left).toEqual(["h", "left"]);
  expect(result.options.keymap?.commands.openLineBelow).toEqual(["o"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("motions.left contains protected key ctrl+d"),
      expect.stringContaining("commands.openLineBelow contains protected key ctrl+u"),
    ]),
  );
});

test("explicit keymap bindings override lower-priority default top-level bindings", () => {
  const result = resolveVimOptions({ keymap: { motions: { wordForward: ["q"] } } });

  expect(result.options.keymap?.motions.wordForward).toEqual(["q"]);
  expect(result.options.keymap?.macros.record).toEqual([]);
  expect(result.warnings.some((warning) => warning.includes("binding q"))).toBe(false);
});

test("explicit keymap bindings override lower-priority default prefix bindings", () => {
  const result = resolveVimOptions({ keymap: { motions: { left: ["g"] } } });

  expect(result.options.keymap?.motions.left).toEqual(["g"]);
  expect(result.options.keymap?.motions.bufferStart).toEqual([]);
  expect(result.options.keymap?.motions.wordPreviousEnd).toEqual([]);
  expect(result.options.keymap?.motions.wordPreviousEndBig).toEqual([]);
  expect(result.warnings.some((warning) => warning.includes("binding g"))).toBe(false);
});

test("parses shift operator keymap and rejects motion matrices for line-only operators", () => {
  const result = resolveVimOptions({
    keymap: {
      operators: { indent: ["]"], dedent: ["["], delete: ["d"], toggleCase: ["z~"] },
      operatorMotions: {
        delete: ["wordForward"],
        toggleCase: ["wordForward"],
        indent: ["wordForward"],
        dedent: ["lineEnd"],
      },
    },
  });

  expect(result.options.keymap?.operators.indent).toEqual(["]"]);
  expect(result.options.keymap?.operators.dedent).toEqual(["["]);
  expect(result.options.keymap?.operators.delete).toEqual(["d"]);
  expect(result.options.keymap?.operators.toggleCase).toEqual(["z~"]);
  expect(result.options.keymap?.operatorMotions.delete).toEqual(["wordForward"]);
  expect(result.options.keymap?.operatorMotions.toggleCase).toEqual(["wordForward"]);
  expect("indent" in (result.options.keymap?.operatorMotions ?? {})).toBe(false);
  expect("dedent" in (result.options.keymap?.operatorMotions ?? {})).toBe(false);
  expect(
    result.warnings.some((warning) =>
      warning.includes("unsupported keymap.operatorMotions.indent"),
    ),
  ).toBe(true);
  expect(
    result.warnings.some((warning) =>
      warning.includes("unsupported keymap.operatorMotions.dedent"),
    ),
  ).toBe(true);
});

test("keybindings popup command defaults unbound and validates configured bindings", () => {
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.showKeybindings).toEqual([]);

  const valid = resolveVimOptions({
    keymap: { commands: { showKeybindings: ["gk"], redo: ["U"] } },
  });
  expect(valid.options.keymap?.commands.showKeybindings).toEqual(["gk"]);
  expect(valid.options.keymap?.commands.redo).toEqual(["U"]);
  expect(valid.warnings).toEqual([]);

  const protectedKey = resolveVimOptions({
    keymap: { commands: { showKeybindings: ["ctrl+p"], redo: ["U"] } },
  });
  expect(protectedKey.options.keymap?.commands.showKeybindings).toEqual([]);
  expect(protectedKey.options.keymap?.commands.redo).toEqual(["U"]);
  expect(protectedKey.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("protected key ctrl+p")]),
  );

  const exactConflict = resolveVimOptions({
    keymap: { commands: { showKeybindings: ["u"], redo: ["U"] } },
  });
  expect(exactConflict.options.keymap?.commands.showKeybindings).toEqual([]);
  expect(exactConflict.options.keymap?.commands.redo).toEqual(["U"]);
  expect(exactConflict.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("commands.showKeybindings.u")]),
  );

  const prefixConflict = resolveVimOptions({
    keymap: { commands: { showKeybindings: ["g"], redo: ["U"] } },
  });
  expect(prefixConflict.options.keymap?.commands.showKeybindings).toEqual([]);
  expect(prefixConflict.options.keymap?.commands.redo).toEqual(["U"]);
  expect(prefixConflict.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("prefix-shadow conflict")]),
  );
});

test("default keymap includes roadmap actions and configurable word-end", () => {
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.wordEnd).toEqual(["e"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.halfPageDown).toEqual(["ctrl+d"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.halfPageUp).toEqual(["ctrl+u"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.paragraphBackward).toEqual(["{"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.paragraphForward).toEqual(["}"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.textObjects.targets.paragraph).toEqual(["p"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).toContain("paragraphForward");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).toContain("paragraphBackward");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.change).toContain("paragraphForward");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.yank).toContain("paragraphBackward");
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.wordForwardBig).toEqual(["W"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.wordBackwardBig).toEqual(["B"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.wordEndBig).toEqual(["E"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.wordPreviousEnd).toEqual(["ge"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.motions.wordPreviousEndBig).toEqual(["gE"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.incrementNumber).toEqual(["ctrl+a"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.decrementNumber).toEqual(["ctrl+x"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.replaceChar).toEqual(["r"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.toggleCase).toEqual(["~"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operators.lowercase).toEqual(["gu"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operators.uppercase).toEqual(["gU"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operators.toggleCase).toEqual(["g~"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.repeatChange).toEqual(["."]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.redo).toEqual(["ctrl+r"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.startExCommand).toEqual([":"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.commands.startSearchBackward).toEqual(["?"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operators.indent).toEqual([">"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operators.dedent).toEqual(["<"]);
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).toEqual(
    DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.change,
  );
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).toEqual(
    DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.yank,
  );
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).toContain("wordEnd");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).not.toContain("halfPageDown");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).not.toContain("halfPageUp");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete).toContain("wordForwardBig");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.change).toContain("wordPreviousEnd");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.yank).toContain("wordPreviousEndBig");
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.lowercase).toEqual(
    DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete,
  );
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.uppercase).toEqual(
    DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete,
  );
  expect(DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.toggleCase).toEqual(
    DEFAULT_VIM_OPTIONS.keymap?.operatorMotions.delete,
  );

  const result = resolveVimOptions({
    keymap: {
      motions: {
        wordEnd: ["E"],
        wordForwardBig: ["gw"],
        wordPreviousEnd: ["g-"],
        halfPageDown: ["<C-d>"],
        halfPageUp: ["<C-u>"],
      },
      operators: { lowercase: ["gl"] },
      commands: { incrementNumber: ["+"], toggleCase: ["<A-t>"], redo: ["U"] },
      operatorMotions: {
        change: ["wordEnd", "wordPreviousEnd", "halfPageDown"],
        lowercase: ["wordEnd"],
      },
    },
  });
  expect(result.options.keymap?.motions.wordEnd).toEqual(["E"]);
  expect(result.options.keymap?.motions.wordForwardBig).toEqual(["gw"]);
  expect(result.options.keymap?.motions.wordPreviousEnd).toEqual(["g-"]);
  expect(result.options.keymap?.motions.halfPageDown).toEqual(["ctrl+d"]);
  expect(result.options.keymap?.motions.halfPageUp).toEqual(["ctrl+u"]);
  expect(result.options.keymap?.operators.lowercase).toEqual(["gl"]);
  expect(result.options.keymap?.commands.incrementNumber).toEqual(["+"]);
  expect(result.options.keymap?.commands.toggleCase).toEqual(["alt+t"]);
  expect(result.options.keymap?.commands.redo).toEqual(["U"]);
  expect(result.options.keymap?.operatorMotions.change).toEqual(["wordEnd", "wordPreviousEnd"]);
  expect(result.options.keymap?.operatorMotions.lowercase).toEqual(["wordEnd"]);
  expect(
    result.warnings.some((warning) =>
      warning.includes("operatorMotions.change contains unsupported operator motion"),
    ),
  ).toBe(true);
});

test("parses macro behavior options", () => {
  const result = resolveVimOptions({
    macros: { enabled: false, slots: ["x", "y", "bad"], maxReplaySteps: 12 },
  });

  expect(result.options.macros).toMatchObject({
    enabled: false,
    slots: ["x", "y"],
    maxReplaySteps: 12,
  });
  expect(result.warnings.some((warning) => warning.includes("lowercase a-z"))).toBe(true);
});

test("parses search highlight options", () => {
  const result = resolveVimOptions({
    search: {
      highlight: false,
      highlightCurrent: false,
      clearOnCancel: false,
      clearOnInsert: false,
      maxHighlights: 7,
    },
  });

  expect(result.warnings).toEqual([]);
  expect(result.options.search).toEqual({
    highlight: false,
    highlightCurrent: false,
    clearOnCancel: false,
    clearOnInsert: false,
    maxHighlights: 7,
  });
});

test("invalid search highlight options fall back per field", () => {
  const result = resolveVimOptions({
    search: {
      highlight: "yes",
      highlightCurrent: true,
      clearOnCancel: 1,
      clearOnInsert: false,
      maxHighlights: -1,
    },
  });

  expect(result.options.search).toMatchObject({
    highlight: true,
    highlightCurrent: true,
    clearOnCancel: true,
    clearOnInsert: false,
    maxHighlights: 200,
  });
  expect(result.warnings.some((warning) => warning.includes("search.highlight"))).toBe(true);
  expect(result.warnings.some((warning) => warning.includes("search.maxHighlights"))).toBe(true);
});

test("parses mark behavior options", () => {
  const result = resolveVimOptions({
    marks: { enabled: false, slots: ["x", "y", "bad"] },
  });

  expect(result.options.marks).toMatchObject({
    enabled: false,
    slots: ["x", "y"],
  });
  expect(result.warnings.some((warning) => warning.includes("lowercase a-z"))).toBe(true);
});

test("warns about settings removed in 1.0.0 without dropping valid siblings", () => {
  const result = resolveVimOptions({
    startMode: "normal",
    promptTransforms: { enabled: false },
    keymap: {
      commands: { redo: ["U"] },
      actions: { "prompt.transform.quote": ["g>"] },
      actionPresets: ["paragraph-editing"],
    },
  });

  expect(result.warnings).toEqual([
    "global config: keymap.actions was removed in 1.0.0 and is ignored",
    "global config: keymap.actionPresets was removed in 1.0.0 and is ignored",
    "global config: promptTransforms was removed in 1.0.0 and is ignored",
  ]);
  expect(result.options.startMode).toBe("normal");
  expect(result.options.keymap?.commands.redo).toEqual(["U"]);
});

test("parses prompt structure options", () => {
  const result = resolveVimOptions({
    keymap: {
      textObjects: {
        kinds: { inner: ["Z"], around: ["Q"] },
        targets: { codeFence: ["R"], tag: ["H"] },
      },
    },
    promptStructures: { enabled: true, targets: { tag: false, errorBlock: false } },
  });

  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.textObjects.kinds.inner).toEqual(["Z"]);
  expect(result.options.keymap?.textObjects.targets.codeFence).toEqual(["R"]);
  expect(result.options.promptStructures?.targets.tag).toBe(false);
  expect(result.options.promptStructures?.targets.codeFence).toBe(true);
});

test("accepts every supported normal motion as an operator motion", () => {
  const result = resolveVimOptions({
    keymap: {
      operatorMotions: {
        delete: [
          "left",
          "down",
          "up",
          "right",
          "wordForward",
          "wordBackward",
          "wordEnd",
          "lineStart",
          "firstNonBlank",
          "lineEnd",
          "bufferStart",
          "bufferEnd",
          "matchingPair",
        ],
      },
    },
  });

  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.operatorMotions.delete).toEqual([
    "left",
    "down",
    "up",
    "right",
    "wordForward",
    "wordBackward",
    "wordEnd",
    "lineStart",
    "firstNonBlank",
    "lineEnd",
    "bufferStart",
    "bufferEnd",
    "matchingPair",
  ]);
});

test("warns for cross-group keymap conflicts", () => {
  const result = resolveVimOptions({
    keymap: {
      operators: { delete: ["x"] },
      motions: { left: ["x"] },
      commands: { deleteChar: ["x"], redo: ["x"] },
      marks: { set: ["x"] },
      textObjects: { targets: { word: ["x"] } },
    },
  });

  expect(result.warnings.some((warning) => warning.includes("duplicate keymap binding x"))).toBe(
    true,
  );
  expect(result.warnings.some((warning) => warning.includes("textObjects.targets.word"))).toBe(
    true,
  );

  const hijack = resolveVimOptions({ keymap: { textObjects: { kinds: { inner: ["w"] } } } });
  expect(
    hijack.warnings.some((warning) =>
      warning.includes("motions.wordForward and textObjects.kinds.inner"),
    ),
  ).toBe(true);
});

test("rejects multi-key text object bindings", () => {
  const result = resolveVimOptions({
    keymap: {
      textObjects: { kinds: { inner: ["ii", "I"] }, targets: { codeFence: ["ff"] } },
    },
  });

  expect(result.options.keymap?.textObjects.kinds.inner).toEqual(["I"]);
  expect(result.options.keymap?.textObjects.targets.codeFence).toEqual(["f"]);
  expect(
    result.warnings.filter((warning) => warning.includes("unsupported multi-key text object"))
      .length,
  ).toBe(2);
});

test("warns when exact keymap bindings are shadowed by longer prefixes", () => {
  const result = resolveVimOptions({
    keymap: {
      motions: { left: ["g"], bufferStart: ["gg"] },
    },
  });

  expect(
    result.warnings.some((warning) =>
      warning.includes(
        "binding g for motions.left is shadowed by longer binding gg for motions.bufferStart",
      ),
    ),
  ).toBe(true);
});

test("resolves presets before explicit settings", () => {
  const heavy = resolveVimOptions({ preset: "vim-heavy" });
  expect(heavy.warnings).toEqual([]);
  expect(heavy.options.keymap?.commands.visualBlock).toEqual([]);

  const result = resolveVimOptions({
    preset: "vim-heavy",
    startMode: "insert",
    keymap: {
      commands: { visualBlock: ["ctrl+v"] },
      allowProtectedOverrides: ["ctrl+v"],
    },
    ui: { cursorPosition: { enabled: true } },
  });

  expect(result.warnings).toEqual([]);
  expect(result.options.preset).toBe("vim-heavy");
  expect(result.options.startMode).toBe("insert");
  expect(result.options.keymap?.commands.visualBlock).toEqual(["ctrl+v"]);
  expect(result.options.ui?.status.items).toContain("cursorPosition");
  expect(result.options.ui?.cursorPosition.enabled).toBe(true);
});

test("project preset overrides global preset field by field", () => {
  const result = resolveVimOptions(
    { preset: "vim-heavy", cursor: { insert: "underline" } },
    { preset: "minimal", feedback: { noop: "status" } },
  );

  expect(result.options.preset).toBe("minimal");
  expect(result.options.startMode).toBe("normal");
  expect(result.options.cursor.insert).toBe("underline");
  expect(result.options.macros?.enabled).toBe(false);
  expect(result.options.feedback?.noop).toBe("status");
});

test("invalid preset and feedback fall back per field", () => {
  const result = resolveVimOptions({
    preset: "maximal",
    feedback: { noop: "loud" },
    startMode: "normal",
  });

  expect(result.options.preset).toBeUndefined();
  expect(result.options.feedback?.noop).toBe("off");
  expect(result.options.startMode).toBe("normal");
  expect(result.warnings.some((warning) => warning.includes("unsupported preset"))).toBe(true);
  expect(result.warnings.some((warning) => warning.includes("feedback.noop"))).toBe(true);
});

test("protected shortcut warnings include ownership reason", () => {
  const result = resolveVimOptions({ keymap: { commands: { openLineBelow: ["ctrl+p"] } } });

  expect(result.options.keymap?.commands.openLineBelow).toEqual(["o"]);
  expect(
    result.warnings.some((warning) =>
      warning.includes("protected key ctrl+p (Pi command/model palette)"),
    ),
  ).toBe(true);
});

test("invalid startup and cursor values fall back per field", () => {
  const result = resolveVimOptions({
    startMode: "visual",
    cursor: { insert: "beam", normal: "underline" },
  });
  expect(result.options.startMode).toBe("insert");
  expect(result.options.cursor.insert).toBe("bar");
  expect(result.options.cursor.normal).toBe("underline");
  expect(result.warnings).toHaveLength(2);
});

test("global config file is read from the agent directory", async () => {
  const dirs = configDirs();
  try {
    writeFileSync(dirs.globalPath, JSON.stringify({ startMode: "normal" }));
    const result = await loadVimOptions({ agentDir: dirs.agentDir, cwd: dirs.cwd });
    expect(result.options.startMode).toBe("normal");
    expect(result.warnings).toEqual([]);
  } finally {
    dirs.cleanup();
  }
});

test("global config file honors PI_CODING_AGENT_DIR", async () => {
  const dirs = configDirs();
  const previous = process.env.PI_CODING_AGENT_DIR;
  try {
    writeFileSync(dirs.globalPath, JSON.stringify({ startMode: "normal" }));
    process.env.PI_CODING_AGENT_DIR = dirs.agentDir;
    const result = await loadVimOptions({ cwd: dirs.cwd });
    expect(result.options.startMode).toBe("normal");
  } finally {
    if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = previous;
    dirs.cleanup();
  }
});

test("first readable candidate wins per tier without merging and parses every JSONC variant", async () => {
  const dirs = configDirs();
  const globalCandidates = [
    join(dirs.agentDir, "extension-config", "pi-vim", "config.jsonc"),
    dirs.globalPath,
    join(dirs.agentDir, "extension-config", "pi-vim.jsonc"),
    join(dirs.agentDir, "extension-config", "pi-vim.json"),
  ];
  const projectCandidates = [
    join(dirs.cwd, ".pi", "extension-config", "pi-vim", "config.jsonc"),
    dirs.projectPath,
    join(dirs.cwd, ".pi", "extension-config", "pi-vim.jsonc"),
    join(dirs.cwd, ".pi", "extension-config", "pi-vim.json"),
  ];
  const candidateSettings = [
    '"startMode": "normal"',
    '"macros": { "enabled": false }',
    '"marks": { "enabled": false }',
    '"feedback": { "noop": "status" }',
  ];
  const writeCandidates = (paths: string[], leaders: string) => {
    for (const [index, path] of paths.entries()) {
      writeFileSync(
        path,
        `{\n// candidate ${index}\n"leader": "${leaders.charAt(index)}",\n${candidateSettings[index] ?? ""},\n}`,
      );
    }
  };
  const expectCandidate = (
    result: Awaited<ReturnType<typeof loadVimOptions>>,
    index: number,
    leader: string,
  ) => {
    expect(result.options.leader).toBe(leader);
    expect(result.options.startMode).toBe(index === 0 ? "normal" : "insert");
    expect(result.options.macros?.enabled).toBe(index !== 1);
    expect(result.options.marks?.enabled).toBe(index !== 2);
    expect(result.options.feedback?.noop).toBe(index === 3 ? "status" : "off");
  };

  try {
    writeCandidates(globalCandidates, "abcd");
    for (const [index, path] of globalCandidates.entries()) {
      const result = await loadVimOptions({ agentDir: dirs.agentDir, cwd: dirs.cwd });
      expectCandidate(result, index, "abcd".charAt(index));
      expect(result.warnings).toEqual([]);
      rmSync(path);
    }

    writeFileSync(dirs.globalPath, JSON.stringify({ cursor: { normal: "underline" } }));
    writeCandidates(projectCandidates, "wxyz");
    for (const [index, path] of projectCandidates.entries()) {
      const result = await loadVimOptions({
        agentDir: dirs.agentDir,
        cwd: dirs.cwd,
        isProjectTrusted: true,
      });
      expectCandidate(result, index, "wxyz".charAt(index));
      expect(result.options.cursor.normal).toBe("underline");
      expect(result.warnings).toEqual([]);
      rmSync(path);
    }
  } finally {
    dirs.cleanup();
  }
});

test("trusted project config overrides global config field by field", async () => {
  const dirs = configDirs();
  try {
    writeFileSync(
      dirs.globalPath,
      JSON.stringify({ startMode: "normal", cursor: { normal: "underline" } }),
    );
    writeFileSync(dirs.projectPath, JSON.stringify({ startMode: "insert" }));
    const result = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: join(dirs.cwd, "nested"),
      isProjectTrusted: true,
    });
    expect(result.options.startMode).toBe("insert");
    expect(result.options.cursor.normal).toBe("underline");
    expect(result.warnings).toEqual([]);
  } finally {
    dirs.cleanup();
  }
});

test("project config is ignored without project trust", async () => {
  const dirs = configDirs();
  try {
    writeFileSync(dirs.globalPath, JSON.stringify({ startMode: "normal" }));
    writeFileSync(dirs.projectPath, JSON.stringify({ startMode: "insert" }));
    for (const isProjectTrusted of [false, undefined]) {
      const result = await loadVimOptions({
        agentDir: dirs.agentDir,
        cwd: dirs.cwd,
        isProjectTrusted,
      });
      expect(result.options.startMode).toBe("normal");
    }
  } finally {
    dirs.cleanup();
  }
});

test("project config needs a git repository", async () => {
  const dirs = configDirs();
  try {
    const outside = join(dirs.root, "outside");
    const outsideConfig = join(outside, ".pi", "extension-config", "pi-vim");
    mkdirSync(outsideConfig, { recursive: true });
    writeFileSync(join(outsideConfig, "config.json"), JSON.stringify({ startMode: "normal" }));
    const result = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: outside,
      isProjectTrusted: true,
    });
    expect(result.options.startMode).toBe("insert");
    expect(result.warnings).toEqual([]);
  } finally {
    dirs.cleanup();
  }
});

test("old extension directory JSON and JS configs are ignored without warnings", async () => {
  const dirs = configDirs();
  try {
    const oldGlobalDir = join(dirs.agentDir, "extensions", "pi-vim");
    const oldProjectDir = join(dirs.cwd, ".pi", "extensions", "pi-vim");
    mkdirSync(oldGlobalDir, { recursive: true });
    mkdirSync(oldProjectDir, { recursive: true });
    writeFileSync(join(oldGlobalDir, "config.json"), JSON.stringify({ startMode: "normal" }));
    writeFileSync(join(oldProjectDir, "config.json"), JSON.stringify({ startMode: "normal" }));
    writeFileSync(
      join(oldGlobalDir, "config.js"),
      'export default (vim) => { vim.startMode = "normal"; };',
    );

    const result = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: dirs.cwd,
      isProjectTrusted: true,
    });
    expect(result.options.startMode).toBe("insert");
    expect(result.warnings).toEqual([]);
  } finally {
    dirs.cleanup();
  }
});

test("Pi settings.json files are not read", async () => {
  const dirs = configDirs();
  try {
    const settings = JSON.stringify({ piVim: { startMode: "normal" } });
    writeFileSync(join(dirs.agentDir, "settings.json"), settings);
    writeFileSync(join(dirs.cwd, ".pi", "settings.json"), settings);
    const result = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: dirs.cwd,
      isProjectTrusted: true,
    });
    expect(result.options.startMode).toBe("insert");
    expect(result.warnings).toEqual([]);
  } finally {
    dirs.cleanup();
  }
});

test("malformed global candidate falls through to the next global variant", async () => {
  const dirs = configDirs();
  const malformedPath = join(dirs.agentDir, "extension-config", "pi-vim", "config.jsonc");
  try {
    writeFileSync(malformedPath, "{ nope");
    writeFileSync(dirs.globalPath, JSON.stringify({ startMode: "normal" }));

    const result = await loadVimOptions({ agentDir: dirs.agentDir, cwd: dirs.cwd });
    expect(result.options.startMode).toBe("normal");
    expect(result.warnings.filter((warning) => warning.includes(malformedPath))).toHaveLength(1);
  } finally {
    dirs.cleanup();
  }
});

test("malformed project config warns and falls back to global config", async () => {
  const dirs = configDirs();
  try {
    writeFileSync(dirs.globalPath, JSON.stringify({ startMode: "normal" }));
    writeFileSync(dirs.projectPath, "{ nope");
    const result = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: dirs.cwd,
      isProjectTrusted: true,
    });
    expect(result.options.startMode).toBe("normal");
    expect(result.warnings.filter((warning) => warning.includes(dirs.projectPath))).toHaveLength(1);
  } finally {
    dirs.cleanup();
  }
});

test("malformed project candidate falls through to the next project variant", async () => {
  const dirs = configDirs();
  const malformedPath = join(dirs.cwd, ".pi", "extension-config", "pi-vim", "config.jsonc");
  try {
    writeFileSync(
      dirs.globalPath,
      JSON.stringify({ startMode: "normal", cursor: { normal: "underline" } }),
    );
    writeFileSync(dirs.projectPath, JSON.stringify({ startMode: "insert" }));
    writeFileSync(malformedPath, "{ nope");

    const result = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: dirs.cwd,
      isProjectTrusted: true,
    });
    expect(result.options.startMode).toBe("insert");
    expect(result.options.cursor.normal).toBe("underline");
    expect(result.warnings.filter((warning) => warning.includes(malformedPath))).toHaveLength(1);
  } finally {
    dirs.cleanup();
  }
});

test("malformed global config is reported once and project config still applies", async () => {
  const dirs = configDirs();
  try {
    writeFileSync(dirs.globalPath, "{ nope");
    const withoutProject = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: dirs.cwd,
      isProjectTrusted: true,
    });
    expect(withoutProject.options.startMode).toBe("insert");
    expect(
      withoutProject.warnings.filter((warning) => warning.includes(dirs.globalPath)),
    ).toHaveLength(1);

    writeFileSync(dirs.projectPath, JSON.stringify({ startMode: "normal" }));
    const withProject = await loadVimOptions({
      agentDir: dirs.agentDir,
      cwd: dirs.cwd,
      isProjectTrusted: true,
    });
    expect(withProject.options.startMode).toBe("normal");
    expect(
      withProject.warnings.filter((warning) => warning.includes(dirs.globalPath)),
    ).toHaveLength(1);
  } finally {
    dirs.cleanup();
  }
});

test("protected keys remain rejected when allowProtectedOverrides is absent", () => {
  const result = resolveVimOptions({
    keymap: {
      commands: { showKeybindings: ["ctrl+p"], visualBlock: ["ctrl+v", "alt+v", "ctrl+alt+v"] },
      allowProtectedOverrides: undefined,
    },
  });

  expect(result.options.keymap?.commands.showKeybindings).toEqual([]);
  expect(result.options.keymap?.commands.visualBlock).toEqual([]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([
      expect.stringContaining("protected key ctrl+p"),
      expect.stringContaining("protected key ctrl+v"),
      expect.stringContaining("protected key alt+v"),
      expect.stringContaining("protected key ctrl+alt+v"),
    ]),
  );
});

test("allow-listed protected classic bindings are accepted and normalized", () => {
  const result = resolveVimOptions({
    keymap: {
      commands: { showKeybindings: ["ctrl+p"], visualBlock: ["ctrl+v", "alt+v", "ctrl+alt+v"] },
      allowProtectedOverrides: ["ctrl+p", "ctrl+v", "alt+v", "ctrl+alt+v"],
    },
  });

  expect(result.options.keymap?.commands.showKeybindings).toEqual(["ctrl+p"]);
  expect(result.options.keymap?.commands.visualBlock).toEqual(["ctrl+v", "alt+v", "ctrl+alt+v"]);
  expect(result.warnings).toEqual([]);
});

test("global allow-list entries do not authorize project-layer protected bindings without a project allow-list", () => {
  const result = resolveVimOptions(
    { keymap: { allowProtectedOverrides: ["ctrl+p"] } },
    {
      keymap: {
        commands: { showKeybindings: ["ctrl+p"] },
      },
    },
  );

  expect(result.options.keymap?.commands.showKeybindings).toEqual([]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("protected key ctrl+p")]),
  );
});

test("invalid allow-list entries warn while valid protected entries and sibling keymap fields remain usable", () => {
  const result = resolveVimOptions({
    keymap: {
      commands: { showKeybindings: ["ctrl+p"] },
      allowProtectedOverrides: ["ctrl+p", "", "<invalid>", "ctrl+t"],
    },
  });

  expect(result.options.keymap?.commands.showKeybindings).toEqual(["ctrl+p"]);
  expect(result.warnings).toEqual(
    expect.arrayContaining([expect.stringContaining("unsupported key")]),
  );
  expect(result.warnings).not.toEqual(
    expect.arrayContaining([expect.stringContaining("protected key ctrl+p")]),
  );
});

test("surround bindings extend operators without strict-prefix conflicts", () => {
  const result = resolveVimOptions({});
  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.operators.surround).toEqual(["ys"]);
  expect(result.options.keymap?.commands.deleteSurround).toEqual(["ds"]);
  expect(result.options.keymap?.commands.changeSurround).toEqual(["cs"]);
  expect(result.options.keymap?.commands.surroundSelection).toEqual(["S"]);
  expect(result.options.keymap?.commands.substituteLine).toEqual(["S"]);
  expect(result.plan.scopes.normal.exact.ys?.id).toBe("operator.surround");
  expect(result.plan.scopes.normal.exact.y?.id).toBe("operator.yank");
  expect(result.plan.scopes.normal.exact.S?.id).toBe("command.substituteLine");
  expect(result.plan.scopes.visual.exact.S?.id).toBe("command.surroundSelection");
});

test("configured surround operator outside an operator prefix is accepted", () => {
  const result = resolveVimOptions({ keymap: { operators: { surround: ["gs"] } } });
  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.operators.surround).toEqual(["gs"]);
});

test("explicit surround bindings keep the operators they extend", () => {
  const result = resolveVimOptions({
    keymap: { commands: { deleteSurround: ["ds"], changeSurround: ["cs"] } },
  });
  expect(result.warnings).toEqual([]);
  expect(result.options.keymap?.operators.delete).toEqual(["d"]);
  expect(result.options.keymap?.operators.change).toEqual(["c"]);
});

test("binding that extends an operator with one of its targets is not an extension", () => {
  const result = resolveVimOptions({ keymap: { commands: { deleteSurround: ["dw"] } } });
  // Existing explicit-precedence rules apply: the configured sequence replaces the default `d`.
  expect(result.options.keymap?.commands.deleteSurround).toEqual(["dw"]);
  expect(result.options.keymap?.operators.delete).toEqual([]);
});

test("same-layer binding that extends an operator with one of its targets is rejected", () => {
  const result = resolveVimOptions({
    keymap: { operators: { delete: ["d"] }, commands: { deleteSurround: ["dw"] } },
  });
  expect(result.warnings.some((warning) => warning.includes("deleteSurround.dw"))).toBe(true);
});

test("non-operator strict prefixes are still rejected", () => {
  const result = resolveVimOptions({
    keymap: { commands: { deleteChar: ["x"], deleteSurround: ["xy"] } },
  });
  expect(result.warnings.some((warning) => warning.includes("strict-prefix conflict"))).toBe(true);
});

test("mode colors accept palette indices and hex strings", () => {
  const result = resolveVimOptions({
    ui: {
      mode: {
        colors: {
          normal: { bg: 2, fg: 15 },
          insert: { bg: "#268BD2" },
          visual: { fg: 0 },
        },
      },
    },
  });
  expect(result.options.ui?.mode.colors).toEqual({
    normal: { bg: 2, fg: 15 },
    insert: { bg: "#268bd2" },
    visual: { fg: 0 },
  });
  expect(result.warnings).toEqual([]);
});

test("invalid mode colors warn per field and keep valid siblings", () => {
  const result = resolveVimOptions({
    ui: {
      mode: {
        colors: {
          normal: { bg: 256, fg: 15 },
          insert: { bg: 1.5, fg: "#12345" },
          visual: "magenta",
          visualLine: { bg: 5, underline: true },
          command: { bg: 1 },
        },
      },
    },
  });
  expect(result.options.ui?.mode.colors).toEqual({
    normal: { fg: 15 },
    insert: {},
    visualLine: { bg: 5 },
  });
  expect(result.warnings).toEqual([
    'global config: ui.mode.colors.normal.bg must be a palette index 0-255 or "#rrggbb"',
    'global config: ui.mode.colors.insert.bg must be a palette index 0-255 or "#rrggbb"',
    'global config: ui.mode.colors.insert.fg must be a palette index 0-255 or "#rrggbb"',
    "global config: ui.mode.colors.visual must be an object",
    "global config: unsupported ui.mode.colors.visualLine.underline",
    "global config: unsupported ui.mode.colors.command",
  ]);
});

test("non-object mode colors warn and keep other mode settings", () => {
  const result = resolveVimOptions({
    ui: { mode: { colors: [2], labels: { normal: "N!" } } },
  });
  expect(result.options.ui?.mode.colors).toEqual({});
  expect(result.options.ui?.mode.labels.normal).toBe("N!");
  expect(result.warnings).toEqual(["global config: ui.mode.colors must be an object"]);
});

test("project mode colors merge per mode over global colors", () => {
  const result = resolveVimOptions(
    { ui: { mode: { colors: { normal: { bg: 2, fg: 15 }, insert: { bg: 4 } } } } },
    { ui: { mode: { colors: { insert: { fg: 7 } } } } },
  );
  expect(result.options.ui?.mode.colors).toEqual({
    normal: { bg: 2, fg: 15 },
    insert: { fg: 7 },
  });
});

test("resolved mode colors are isolated from the input and clones", () => {
  const settings = { ui: { mode: { colors: { normal: { bg: 2 } } } } };
  const resolved = resolveVimOptions(settings).options;
  expect(resolved.ui?.mode.colors.normal).not.toBe(settings.ui.mode.colors.normal);

  const clone = cloneResolvedVimOptions(resolved);
  clone.ui!.mode.colors.normal!.bg = 9;
  expect(resolved.ui?.mode.colors.normal?.bg).toBe(2);
  expect(settings.ui.mode.colors.normal.bg).toBe(2);
  expect(DEFAULT_VIM_OPTIONS.ui?.mode.colors).toEqual({});
});
