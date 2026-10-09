import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import {
  C,
  Header,
  Note,
  Plot,
  Formula,
  fontFamily,
} from "../bresenham/visuals";
import { example, type Pixel } from "../bresenham/model";
import {
  getDecisionMotion,
  midpointFor,
  simulationCamera,
} from "../bresenham/motion";
import {
  Camera,
  DrawPath,
  Highlight,
  Reveal,
  pulseScale,
  revealProgress,
} from "../motion/primitives";

const X = (x: number) => 100 + x * 89;
const Y = (y: number) => 615 - y * 89;
const ROW_HEIGHT = 36;

export const Scene6Simulation: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const state = getDecisionMotion(frame, fps);
  const {
    index,
    beat,
    decision,
    phase,
    complete,
    pixelVisible,
    pixelProgress,
  } = state;
  const active = index >= 0;
  const chosen = active && frame >= beat.choose;
  const updating = active && frame >= beat.update;
  const entering = pixelVisible && pixelProgress < 1;
  const committedPixels = entering
    ? state.selectedPixels.slice(0, -1)
    : state.selectedPixels;
  const previousMidpoint = midpointFor(
    example.decisions[Math.max(0, index - 1)].current,
  );
  const currentMidpoint = midpointFor(decision.current);
  const midpointProgress = revealProgress(frame, beat.start, fps * 0.55);
  const midpoint: Pixel = [
    previousMidpoint[0] +
      (currentMidpoint[0] - previousMidpoint[0]) * midpointProgress,
    previousMidpoint[1] +
      (currentMidpoint[1] - previousMidpoint[1]) * midpointProgress,
  ];
  const travel = revealProgress(frame, beat.choose, beat.pixel - beat.choose);
  const marker: Pixel = [
    decision.current[0] + (decision.next[0] - decision.current[0]) * travel,
    decision.current[1] + (decision.next[1] - decision.current[1]) * travel,
  ];
  const activePixel = complete
    ? undefined
    : pixelVisible
      ? decision.next
      : active
        ? decision.current
        : undefined;
  const tableY =
    Math.max(0, index - 1) * ROW_HEIGHT +
    (index > 0 ? revealProgress(frame, beat.start, fps * 0.4) * ROW_HEIGHT : 0);

  return (
    <div
      style={{
        fontFamily,
        color: C.ink,
        background: C.paper,
        width: "100%",
        height: "100%",
      }}
    >
      <Header n={6} title="Bảy quyết định, không có phép chia" />
      <div
        style={{
          position: "absolute",
          left: 55,
          top: 205,
          width: 1170,
          height: 710,
          overflow: "hidden",
        }}
      >
        <Camera keyframes={simulationCamera(fps)}>
          <Plot
            pixels={committedPixels}
            candidates={active && !pixelVisible ? decision.current : undefined}
            midpoint={active && !complete ? midpoint : undefined}
            point={phase === "decision" ? marker : undefined}
            activePixel={activePixel}
            activeScale={
              active
                ? pulseScale(
                    frame,
                    pixelVisible ? beat.pixel : beat.start,
                    fps * 0.8,
                  )
                : 1
            }
            enteringPixel={entering ? decision.next : undefined}
            enteringProgress={pixelProgress}
          >
            {chosen && !complete && (
              <g opacity={1 - revealProgress(frame, beat.update, fps * 0.4)}>
                <DrawPath
                  d={`M ${X(decision.current[0])} ${Y(decision.current[1])} L ${X(decision.next[0])} ${Y(decision.next[1])}`}
                  start={beat.choose}
                  duration={beat.pixel - beat.choose}
                  fill="none"
                  stroke={C.orange}
                  strokeWidth={5}
                  strokeLinecap="round"
                />
              </g>
            )}
          </Plot>
        </Camera>
      </div>
      <div style={{ position: "absolute", left: 1270, top: 222, width: 570 }}>
        <Formula size={29}>Δx = 7 · Δy = 4 · D₀ = 1</Formula>
        {!active ? (
          <Reveal start={0} duration={fps * 0.6}>
            <Note style={{ fontSize: 36, color: C.blue }}>
              Tô A = (1,1) trước.
              <br />
              E: +8 · NE: −6
            </Note>
          </Reveal>
        ) : (
          <>
            <div style={{ fontSize: 27, color: C.orange, fontWeight: 700 }}>
              {complete ? "ĐÃ ĐẾN B" : `QUYẾT ĐỊNH ${index + 1} / 7`}
            </div>
            <div
              style={{
                fontSize: 29,
                lineHeight: 1.65,
                marginTop: 12,
                height: 250,
              }}
            >
              {complete ? "Điểm cuối" : "Pixel trước bước"}: (
              {(complete ? decision.next : decision.current).join(",")})<br />D
              trước = <b>{decision.before}</b>
              <Reveal start={beat.choose} duration={fps * 0.25} distance={10}>
                <b style={{ color: C.orange }}>
                  {decision.before >= 0 ? "D ≥ 0 → NE" : "D < 0 → E"}
                </b>
              </Reveal>
              <Reveal start={beat.pixel} duration={fps * 0.3} distance={10}>
                Pixel mới: <b>({decision.next.join(",")})</b>
              </Reveal>
              <Reveal start={beat.update} duration={fps * 0.3} distance={10}>
                D mới = {decision.before}{" "}
                {decision.branch === "NE" ? "− 6" : "+ 8"} ={" "}
                <b>{decision.after}</b>
              </Reveal>
            </div>
            <div style={{ position: "relative", marginTop: 8 }}>
              <Highlight
                start={beat.start}
                color="#e5ece7"
                style={{
                  top: 36 + tableY,
                  height: ROW_HEIGHT,
                  bottom: "auto",
                  borderLeft: `4px solid ${C.orange}`,
                }}
              />
              <table
                style={{
                  position: "relative",
                  width: "100%",
                  fontSize: 22,
                  borderCollapse: "collapse",
                  textAlign: "center",
                  tableLayout: "fixed",
                }}
              >
                <thead>
                  <tr style={{ height: ROW_HEIGHT, color: C.muted }}>
                    <th>D trước</th>
                    <th>Nhánh</th>
                    <th>Pixel</th>
                    <th>D sau</th>
                  </tr>
                </thead>
                <tbody>
                  {example.decisions.map((row, i) => {
                    const done = complete || i < index;
                    const current = i === index;
                    return (
                      <tr
                        key={row.current.join(",")}
                        style={{
                          height: ROW_HEIGHT,
                          borderBottom: `1px solid ${C.line}`,
                        }}
                      >
                        <td>{done || current ? row.before : "·"}</td>
                        <td>
                          {done || (current && chosen) ? row.branch : "·"}
                        </td>
                        <td>
                          {done || (current && pixelVisible)
                            ? `(${row.next.join(",")})`
                            : "·"}
                        </td>
                        <td>
                          {done || (current && updating) ? row.after : "·"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Note style={{ fontSize: 22, color: C.muted, marginTop: 14 }}>
              {complete
                ? "Đủ 8 pixel. D cuối không còn dùng."
                : !chosen
                  ? "So sánh đường lý tưởng với M."
                  : updating
                    ? "E: cộng 8 · NE: trừ 6"
                    : "D của bước hiện tại chọn hướng."}
            </Note>
          </>
        )}
      </div>
    </div>
  );
};
