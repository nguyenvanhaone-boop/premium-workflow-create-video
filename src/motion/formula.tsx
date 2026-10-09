import React from "react";
import { interpolateColors } from "remotion";
import { Motion } from "./Motion";
import type { MotionBeat } from "./schema";
export type FormulaToken = {
  id: string;
  text: string;
  x: number;
  y: number;
  color?: string;
};
export function formulaTokens(
  from: readonly FormulaToken[],
  to: readonly FormulaToken[],
  progress: number,
) {
  for (const list of [from, to])
    if (new Set(list.map((t) => t.id)).size !== list.length)
      throw new Error("Formula token IDs must be unique within a layout");
  const p = Math.max(0, Math.min(1, progress));
  const a = new Map(from.map((t) => [t.id, t])),
    b = new Map(to.map((t) => [t.id, t]));
  return [...new Set([...a.keys(), ...b.keys()])].map((id) => {
    const old = a.get(id),
      next = b.get(id),
      origin = old ?? next!,
      target = next ?? old!;
    return {
      ...target,
      x: origin.x + (target.x - origin.x) * p,
      y: origin.y + (target.y - origin.y) * p,
      color: interpolateColors(
        p,
        [0, 1],
        [origin.color ?? "#172d3e", target.color ?? "#172d3e"],
      ),
      opacity: old && next ? 1 : next ? p : 1 - p,
      oldText: old?.text,
      newText: next?.text,
      progress: p,
    };
  });
}
export const FormulaMorph: React.FC<{
  from: readonly FormulaToken[];
  to: readonly FormulaToken[];
  beat: MotionBeat;
  width?: number;
  height?: number;
  fontSize?: number;
}> = ({ from, to, beat, width = 1100, height = 130, fontSize = 42 }) => (
  <Motion beat={beat}>
    {({ progress }) => (
      <svg
        data-motion-target={beat.target}
        role="img"
        aria-label={
          progress < 1
            ? from.map((t) => t.text).join(" ")
            : to.map((t) => t.text).join(" ")
        }
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
      >
        {formulaTokens(from, to, progress).map((token) => (
          <g
            key={token.id}
            transform={`translate(${token.x} ${token.y})`}
            opacity={token.opacity}
            fill={token.color}
            fontSize={fontSize}
            fontFamily="Georgia, serif"
          >
            {token.oldText &&
            token.newText &&
            token.oldText !== token.newText ? (
              <>
                <text opacity={1 - token.progress}>{token.oldText}</text>
                <text opacity={token.progress}>{token.newText}</text>
              </>
            ) : (
              <text>{token.text}</text>
            )}
          </g>
        ))}
      </svg>
    )}
  </Motion>
);
