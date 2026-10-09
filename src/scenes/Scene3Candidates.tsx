import React from "react";
import {
  C,
  Header,
  Note,
  Pair,
  Formula,
  fontFamily,
  useTime,
} from "../bresenham/visuals";
import { focusKeyframes } from "../motion/camera";
import { MotionTarget } from "../motion/Motion";
import { findMotionBeat } from "../motion/renderer";
import { readMotionSpec } from "../motion/spec";
import spec from "../../videos/2026-10-01-bresenham-explained/spec.json";
const motion = readMotionSpec(spec),
  focus = findMotionBeat(motion, "candidates-focus"),
  enter = findMotionBeat(motion, "candidates-enter");
const camera = focusKeyframes(
  [
    {
      frame: focus.startFrame,
      duration: focus.durationInFrames,
      bounds: { x: 100, y: 190, width: 400, height: 355 },
    },
  ],
  { x: 0, y: 0, width: 660, height: 570 },
  { padding: 38, maxScale: 1.24 },
);
export const Scene3Candidates: React.FC = () => {
  const t = useTime(3);
  return (
    <div
      style={{ fontFamily, background: C.paper, width: "100%", height: "100%" }}
    >
      <Header n={3} title="Hai ứng viên và một trung điểm" />
      <div
        data-motion-target="candidates.diagram"
        style={{
          position: "absolute",
          left: 75,
          top: 210,
          width: 1100,
          height: 710,
          overflow: "hidden",
        }}
      >
        <Pair above={t < 125.24 || t > 127.62} cameraKeyframes={camera} />
        <div
          style={{
            position: "absolute",
            left: 32,
            top: 12,
            fontSize: 25,
            color: C.muted,
            background: C.paper,
          }}
        >
          y ↑
        </div>
      </div>
      <div style={{ position: "absolute", left: 1290, top: 235, width: 550 }}>
        <Formula size={31}>Δx &gt; 0 · 0 ≤ Δy ≤ Δx</Formula>
        <Note>Tọa độ đầu mút là số nguyên.</Note>
        <MotionTarget beat={enter}>
          <Formula size={33}>E = (x+1, y)</Formula>
          <Formula size={33}>NE = (x+1, y+1)</Formula>
        </MotionTarget>
        {t > 116 && (
          <Formula size={33} active>
            M = (x+1, y+1/2)
          </Formula>
        )}
        {t > 127.6 && (
          <Note style={{ fontWeight: 700, color: C.orange }}>
            Hòa tại M → chọn NE
          </Note>
        )}
        {t > 132 && (
          <Note style={{ fontSize: 23, marginTop: 25, color: C.muted }}>
            So sánh khoảng cách theo y.
            <br />
            Raster hóa nhị phân, chưa anti-aliasing.
          </Note>
        )}
      </div>
    </div>
  );
};
