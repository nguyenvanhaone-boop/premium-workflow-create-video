import { describe, it, expect } from "vitest";
import { layoutTree } from "./algorithms";
describe("tree geometry", () => {
  it("places root above children and rejects duplicate IDs", () => {
    const tree = layoutTree({
      id: "r",
      label: "r",
      children: [
        { id: "a", label: "a" },
        { id: "b", label: "b" },
      ],
    });
    expect(tree.nodes[0].y).toBeLessThan(tree.nodes[1].y);
    expect(tree.nodes[1].x).toBeLessThan(tree.nodes[2].x);
    expect(tree.edges).toHaveLength(2);
    expect(() =>
      layoutTree({ id: "r", label: "r", children: [{ id: "r", label: "r" }] }),
    ).toThrow(/Duplicate/);
  });
});
