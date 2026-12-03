import { describe, expect, test } from "vitest";
import { resolveVimOptions } from "../../src/config.ts";
import { encodeMappingTokens } from "../../src/mapping-scopes.ts";
import { applyModalKeys, p } from "./shared.ts";

const normal = { mode: "normal" } as const;

// `ctrl+k`-style remap keys are one token each; their spelling must not look
// like the prefix of ordinary key sequences such as `ct` (ctrl) or `al` (alt).
const remapOptions = resolveVimOptions(undefined, undefined, {
  kind: "success",
  warnings: [],
  operations: [
    { kind: "map", mapping: { kind: "remap", key: "ctrl+k", inputs: ["k"], modes: ["normal"] } },
    { kind: "map", mapping: { kind: "remap", key: "alt+x", inputs: ["x"], modes: ["normal"] } },
    {
      kind: "map",
      mapping: {
        kind: "remap",
        key: encodeMappingTokens(["ctrl+w", "ctrl+k"]),
        inputs: ["k"],
        modes: ["normal"],
      },
    },
  ],
}).options;

describe.each([
  ["default keymap", undefined],
  ["with ctrl+/alt+ remaps", remapOptions],
])("operator + char search (%s)", (_, configuration) => {
  const run = (text: string, col: number, keys: string[]) =>
    applyModalKeys(normal, text, p(0, col), keys, configuration);

  test.each([
    ["ct deletes up to the target and enters insert", ["c", "t", "("], "(bar) baz", 0, "insert"],
    ["cf includes the target", ["c", "f", "("], "bar) baz", 0, "insert"],
    ["dt deletes up to the target", ["d", "t", "("], "(bar) baz", 0, "normal"],
    ["df includes the target", ["d", "f", "("], "bar) baz", 0, "normal"],
    ["c2t counts the target", ["c", "2", "t", "a"], "az", 0, "insert"],
    ["2dt counts the target", ["2", "d", "t", "a"], "az", 0, "normal"],
  ])("%s", (_name, keys, text, col, mode) => {
    const result = run("foo(bar) baz", 0, keys);
    expect(result.text).toBe(text);
    expect(result.cursor).toEqual(p(0, col));
    expect(result.state.mode).toBe(mode);
  });

  test("ct) changes up to a closing paren", () => {
    const result = run("foo(bar) baz", 4, ["c", "t", ")"]);
    expect(result.text).toBe("foo() baz");
    expect(result.cursor).toEqual(p(0, 4));
    expect(result.state.mode).toBe("insert");
  });

  test("ct and dt change the cursor character when the target is adjacent", () => {
    expect(run("ab,c", 1, ["c", "t", ","]).text).toBe("a,c");
    expect(run("ab,c", 1, ["c", "t", ","]).state.mode).toBe("insert");
    expect(run("ab,c", 1, ["d", "t", ","]).text).toBe("a,c");
  });

  test("backward searches are exclusive of the cursor", () => {
    expect(run("foo(bar) baz", 7, ["d", "T", "("]).text).toBe("foo() baz");
    expect(run("foo(bar) baz", 7, ["d", "F", "("]).text).toBe("foo) baz");
    const changed = run("foo(bar) baz", 7, ["c", "T", "("]);
    expect(changed.text).toBe("foo() baz");
    expect(changed.cursor).toEqual(p(0, 4));
    expect(changed.state.mode).toBe("insert");
    expect(run("foo(bar) baz", 7, ["c", "F", "("]).text).toBe("foo) baz");
  });

  test("yank copies the same ranges", () => {
    const register = (col: number, keys: string[]) => run("foo(bar)", col, keys).state.register;
    expect(register(0, ["y", "t", "("])).toEqual({ type: "char", text: "foo" });
    expect(register(0, ["y", "f", "("])).toEqual({ type: "char", text: "foo(" });
    expect(register(6, ["y", "T", "("])).toEqual({ type: "char", text: "ba" });
    expect(register(6, ["y", "F", "("])).toEqual({ type: "char", text: "(ba" });
  });

  test("a missing target changes nothing and leaves normal mode", () => {
    for (const operator of ["c", "d", "y"]) {
      for (const motion of ["f", "t", "F", "T"]) {
        const result = run("foo bar", 3, [operator, motion, "z"]);
        expect(result.text).toBe("foo bar");
        expect(result.state.mode).toBe("normal");
        expect(result.state.pending).toBeUndefined();
      }
    }
  });

  test("d; and d, repeat the last character search as an operator target", () => {
    expect(run("a,b,c,d", 0, ["f", ",", "d", ";"]).text).toBe("ac,d");
    expect(run("a,b,c,d", 6, ["F", ",", "d", ";"]).text).toBe("a,b,d");
    expect(run("a,b,c,d", 0, ["t", ",", "d", ";"]).text).toBe(",c,d");
  });

  test("dot repeats the operator + char search", () => {
    expect(run("a,b,c,d", 0, ["d", "t", ",", "."]).text).toBe(",c,d");
    expect(run("a,b,c,d", 0, ["d", "f", ",", "."]).text).toBe("c,d");
  });
});
