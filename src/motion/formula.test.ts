import { describe, it, expect } from "vitest";
import { formulaTokens } from "./formula";
describe("formula token correspondence", () => {
  const from = [
    { id: "dx", text: "dx", x: 200, y: 50 },
    { id: "half", text: "1/2", x: 300, y: 50 },
  ];
  const to = [
    { id: "dx", text: "dx", x: 100, y: 50 },
    { id: "two", text: "2", x: 40, y: 50 },
  ];
  it("moves shared terms, removes old and introduces new without duplicate tokens", () => {
    const middle = formulaTokens(from, to, 0.5);
    expect(middle.find((t) => t.id === "dx")?.x).toBe(150);
    expect(middle.find((t) => t.id === "half")?.opacity).toBe(0.5);
    expect(
      formulaTokens(from, to, 1).find((t) => t.id === "half")?.opacity,
    ).toBe(0);
    expect(
      formulaTokens(from, to, 0).find((t) => t.id === "two")?.opacity,
    ).toBe(0);
    expect(() => formulaTokens([...from, from[0]], to, 0)).toThrow(/unique/);
  });
});
