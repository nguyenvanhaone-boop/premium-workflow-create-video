import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { motionValues } from "./renderer";
import type { MotionBeat } from "./schema";

/** Frame-pure adapter for SVG, formula tokens, cameras or arbitrary content. */
export const Motion: React.FC<{
  beat: MotionBeat;
  children: (values: Record<string, number>) => React.ReactNode;
}> = ({ beat, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return <>{children(motionValues(frame, beat, fps))}</>;
};

export const MotionTarget: React.FC<{
  beat: MotionBeat;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ beat, children, style }) => (
  <Motion beat={beat}>
    {(v) => (
      <div
        data-motion-target={beat.target}
        style={{
          ...style,
          opacity: v.opacity ?? 1,
          transformOrigin: "center",
          transform: `translate(${v.x ?? 0}px, ${v.y ?? 0}px) scale(${v.scale ?? 1}) rotate(${v.rotate ?? 0}deg)`,
        }}
      >
        {children}
      </div>
    )}
  </Motion>
);
