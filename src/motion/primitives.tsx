import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";

export type CameraState = { x: number; y: number; scale: number };
export type CameraKeyframe = CameraState & { frame: number };

export function cameraAtFrame(
  frame: number,
  keyframes: readonly CameraKeyframe[],
): CameraState {
  if (!keyframes.length) return { x: 0, y: 0, scale: 1 };
  let index = 0;
  while (index < keyframes.length - 1 && frame >= keyframes[index + 1].frame)
    index++;
  const from = keyframes[index];
  const to = keyframes[Math.min(index + 1, keyframes.length - 1)];
  const progress = revealProgress(frame, from.frame, to.frame - from.frame);
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
    scale: from.scale + (to.scale - from.scale) * progress,
  };
}

export const revealProgress = (
  frame: number,
  start: number,
  duration: number,
) =>
  interpolate(frame, [start, start + Math.max(1, duration)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

export const Reveal: React.FC<{
  start?: number;
  duration?: number;
  distance?: number;
  children: React.ReactNode;
}> = ({ start = 0, duration = 18, distance = 22, children }) => {
  const frame = useCurrentFrame();
  const progress = revealProgress(frame, start, duration);
  return (
    <div
      style={{
        opacity: progress,
        transform: `translateY(${(1 - progress) * distance}px) scale(${0.97 + progress * 0.03})`,
      }}
    >
      {children}
    </div>
  );
};

export const Camera: React.FC<{
  keyframes: readonly CameraKeyframe[];
  children: React.ReactNode;
}> = ({ keyframes, children }) => {
  const frame = useCurrentFrame();
  const { x, y, scale } = cameraAtFrame(frame, keyframes);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        transform: `translate(${x}px, ${y}px) scale(${scale})`,
        transformOrigin: "50% 50%",
      }}
    >
      {children}
    </div>
  );
};

export const DrawPath: React.FC<
  React.SVGProps<SVGPathElement> & { start: number; duration: number }
> = ({ start, duration, ...props }) => {
  const frame = useCurrentFrame();
  const progress = revealProgress(frame, start, duration);
  return (
    <path
      {...props}
      pathLength={1}
      strokeDasharray={1}
      strokeDashoffset={1 - progress}
    />
  );
};

export const Highlight: React.FC<{
  start: number;
  color: string;
  style?: React.CSSProperties;
}> = ({ start, color, style }) => {
  const frame = useCurrentFrame();
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        background: color,
        opacity: revealProgress(frame, start, 12),
        pointerEvents: "none",
        ...style,
      }}
    />
  );
};

export const pulseScale = (frame: number, start: number, duration = 30) => {
  const phase = interpolate(
    frame,
    [start, start + duration],
    [0, Math.PI * 2],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  return 1 + Math.sin(phase) * 0.035;
};
