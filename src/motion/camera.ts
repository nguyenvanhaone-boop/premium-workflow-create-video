import type { CameraState, CameraKeyframe } from "./primitives";
export type Bounds = { x: number; y: number; width: number; height: number };
export function assertBounds(rect: Bounds) {
  if (
    ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
    rect.width <= 0 ||
    rect.height <= 0
  )
    throw new Error("Bounds must be finite with positive dimensions");
}
export function focusCamera(
  target: Bounds,
  viewport: Bounds,
  options: { padding?: number; maxScale?: number } = {},
): CameraState {
  assertBounds(target);
  assertBounds(viewport);
  const padding = options.padding ?? 24,
    maxScale = options.maxScale ?? 1.5;
  if (
    !Number.isFinite(padding) ||
    padding < 0 ||
    !Number.isFinite(maxScale) ||
    maxScale <= 0
  )
    throw new Error("Invalid camera limits");
  const width = viewport.width - 2 * padding,
    height = viewport.height - 2 * padding;
  if (width <= 0 || height <= 0)
    throw new Error("Camera padding consumes viewport");
  const scale = Math.min(
    maxScale,
    width / target.width,
    height / target.height,
  );
  // Transform uses origin (0,0) in the same SVG/DOM coordinate space as bounds.
  return {
    scale,
    x: viewport.x + viewport.width / 2 - (target.x + target.width / 2) * scale,
    y:
      viewport.y + viewport.height / 2 - (target.y + target.height / 2) * scale,
  };
}
export function transformBounds(rect: Bounds, camera: CameraState): Bounds {
  return {
    x: rect.x * camera.scale + camera.x,
    y: rect.y * camera.scale + camera.y,
    width: rect.width * camera.scale,
    height: rect.height * camera.scale,
  };
}
export function focusKeyframes(
  targets: readonly { frame: number; bounds: Bounds; duration: number }[],
  viewport: Bounds,
  options?: { padding?: number; maxScale?: number },
): CameraKeyframe[] {
  let previous: CameraState = { x: 0, y: 0, scale: 1 };
  let end = 0;
  const track: CameraKeyframe[] = [{ frame: 0, ...previous }];
  for (const target of targets) {
    if (target.frame < end || target.duration <= 0)
      throw new Error("Camera focus beats overlap or have invalid duration");
    const next = focusCamera(target.bounds, viewport, options);
    if (target.frame !== 0) track.push({ frame: target.frame, ...previous });
    end = target.frame + target.duration;
    track.push({ frame: end, ...next });
    previous = next;
  }
  return track;
}
