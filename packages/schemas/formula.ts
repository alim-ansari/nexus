import Decimal from "decimal.js";
import {
  numeric,
  validCell,
  type Field,
  type Cells,
  type SavedView,
} from "./collections";
const D = Decimal.clone({ precision: 40 });
type Eval = (cells: Cells) => Decimal;

// Only numeric inputs are addressable. Formula fields cannot introduce cycles.
export function compile(source: string, fields: Field[]) {
  let pos = 0;
  function space() {
    while (/\s/.test(source.charAt(pos))) pos++;
  }
  function invalid(): never {
    throw Error(
      "Invalid formula at character " +
        (pos + 1) +
        ". Use numbers, [numeric field], + − * / and parentheses.",
    );
  }
  if (source.length > 240) invalid();
  function atom(): Eval {
    space();
    const ch = source[pos];
    if (ch === "-" || ch === "+") {
      pos++;
      const operand = atom();
      return (c) => (ch === "-" ? operand(c).neg() : operand(c));
    }
    if (ch === "(") {
      pos++;
      const inner = parse(0);
      space();
      if (source[pos++] !== ")") invalid();
      return inner;
    }
    if (ch === "[") {
      const end = source.indexOf("]", pos + 1);
      if (end < 0) invalid();
      const name = source.slice(pos + 1, end);
      const f = fields.find(
        (x) =>
          !x.retired &&
          numeric.includes(x.type) &&
          x.type !== "Formula" &&
          x.name === name,
      );
      if (!f) throw Error("Unknown numeric input [" + name + "].");
      pos = end + 1;
      return (cells) => {
        const value = cells[f.id];
        if (typeof value !== "string" || !value || !validCell(f, value))
          throw Error("Missing number");
        return new D(value);
      };
    }
    const token = /^\d{1,16}(?:\.\d{1,8})?/.exec(source.slice(pos));
    if (!token) invalid();
    pos += token[0].length;
    const literal = new D(token[0]);
    return () => literal;
  }
  function parse(min: number): Eval {
    let current = atom();
    for (;;) {
      space();
      const op = source[pos];
      const priority =
        op === "+" || op === "-" ? 1 : op === "*" || op === "/" ? 2 : 0;
      if (priority <= min) return current;
      pos++;
      const right = parse(priority),
        left = current;
      current = (c) => {
        const a = left(c),
          b = right(c);
        if (op === "/" && b.isZero()) throw Error("Division by zero");
        return op === "+"
          ? a.plus(b)
          : op === "-"
            ? a.minus(b)
            : op === "*"
              ? a.times(b)
              : a.div(b);
      };
    }
  }
  const run = parse(0);
  space();
  if (pos !== source.length) invalid();
  return (cells: Cells) => run(cells).toString();
}
export const compare = (a: string, b: string) => new D(a).cmp(b);
export function total(values: string[], mode: SavedView["aggregate"]) {
  if (mode === "Count") return String(values.length);
  const nums = values.filter((v) => v && v !== "#ERROR").map((v) => new D(v));
  if (!nums.length) return "—";
  const result = nums.reduce((a, b) =>
    mode === "Minimum"
      ? D.min(a, b)
      : mode === "Maximum"
        ? D.max(a, b)
        : a.add(b),
  );
  return (mode === "Average" ? result.div(nums.length) : result).toString();
}
