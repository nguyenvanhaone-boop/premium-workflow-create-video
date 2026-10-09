import React from "react";
import { useCurrentFrame } from "remotion";
import { cameraAtFrame, type CameraKeyframe } from "./primitives";
export const FocusCamera: React.FC<{
  keyframes: readonly CameraKeyframe[];
  children: React.ReactNode;
}> = ({ keyframes, children }) => {
  const pose = cameraAtFrame(useCurrentFrame(), keyframes);
  return (
    <g transform={`translate(${pose.x} ${pose.y}) scale(${pose.scale})`}>
      {children}
    </g>
  );
};
