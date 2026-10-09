import React from "react";
import { useCurrentFrame } from "remotion";
import {
  C,
  Header,
  Note,
  Formula,
  Pair,
  DX,
  DY,
  fontFamily,
  useTime,
} from "../bresenham/visuals";
import { FormulaMorph, type FormulaToken } from "../motion/formula";
import { MotionTarget } from "../motion/Motion";
import { readMotionSpec } from "../motion/spec";
import { findMotionBeat } from "../motion/renderer";
import spec from "../../videos/2026-10-01-bresenham-explained/spec.json";
const motion = readMotionSpec(spec),
  expanded = findMotionBeat(motion, "derive-expanded"),
  simplify = findMotionBeat(motion, "derive-simplify");
const from: FormulaToken[] = [
  { id: "d", text: "D₀ =", x: 20, y: 62 },
  { id: "two", text: "2", x: 145, y: 62 },
  { id: "open", text: "[", x: 177, y: 62 },
  { id: "dy", text: "Δy", x: 202, y: 62, color: C.orange },
  { id: "one", text: "· 1", x: 273, y: 62 },
  { id: "minus", text: "−", x: 355, y: 62 },
  { id: "dx", text: "Δx", x: 413, y: 62, color: C.teal },
  { id: "half", text: "· (1/2)", x: 488, y: 62 },
  { id: "close", text: "]", x: 645, y: 62 },
];
const to: FormulaToken[] = [
  { id: "d", text: "D₀ =", x: 20, y: 62 },
  { id: "two", text: "2", x: 145, y: 62 },
  { id: "dy", text: "Δy", x: 176, y: 62, color: C.orange },
  { id: "minus", text: "−", x: 265, y: 62 },
  { id: "dx", text: "Δx", x: 327, y: 62, color: C.teal },
];
export const Scene4Derive: React.FC = () => {
  const t = useTime(4),
    frame = useCurrentFrame();
  return (
    <div
      style={{ fontFamily, background: C.paper, width: "100%", height: "100%" }}
    >
      <Header n={4} title="Tự suy ra biến quyết định D" />
      <div style={{ position: "absolute", left: 75, top: 230, width: 1170 }}>
        <Formula size={42}>
          F(X,Y) = <DY />
          (X−x₀) − <DX />
          (Y−y₀)
        </Formula>
        {t > 167.31 && (
          <Formula size={33}>
            F = <DX /> × (y lý tưởng − Y)
          </Formula>
        )}
        {t > 177.41 && <Formula size={35}>M = (x+1, y+1/2)</Formula>}
        {t > 181.33 && (
          <Formula size={40} active>
            D = 2F(M)
          </Formula>
        )}
        {frame >= expanded.startFrame && (
          <MotionTarget beat={expanded}>
            <div
              style={{
                background: "#fffcf6",
                borderLeft: `4px solid ${C.orange}`,
                padding: "8px 20px",
              }}
            >
              <FormulaMorph from={from} to={to} beat={simplify} />
              <div
                style={{ fontSize: 25, color: C.muted, padding: "0 20px 20px" }}
              >
                {frame >= simplify.startFrame
                  ? "Nhân phân phối: 2 × (1/2) = 1"
                  : "Thế trung điểm đầu tiên vào 2F(M)"}
              </div>
            </div>
          </MotionTarget>
        )}
      </div>
      <div style={{ position: "absolute", left: 1300, top: 210, width: 560 }}>
        <div style={{ height: 490 }}>
          <Pair above={t < 175.07 || t > 177.41} />
        </div>
        {t > 203 && (
          <>
            <Note style={{ fontWeight: 700, fontSize: 35, color: C.orange }}>
              D ≥ 0 → NE
            </Note>
            <Note style={{ fontWeight: 700, fontSize: 35, color: C.teal }}>
              D &lt; 0 → E
            </Note>
            <Note style={{ fontSize: 23, marginTop: 20 }}>
              Nhân đôi để loại bỏ 1/2.
              <br />D giữ nguyên dấu của F(M).
            </Note>
          </>
        )}
      </div>
    </div>
  );
};
