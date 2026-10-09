import React from "react";
import {
  AbsoluteFill,
  Composition,
  Sequence,
  registerRoot,
  useCurrentFrame,
} from "remotion";
import {loadFont} from '@remotion/google-fonts/BeVietnamPro';
const {fontFamily}=loadFont('normal',{weights:['400','600','700'],subsets:['latin','vietnamese']});
const C={paper:'#f6f2e9',ink:'#172d3e'};
import {
  ArrayView,
  CodePanel,
  NodeGraph,
  PixelGrid,
  Pointer,
  StackView,
  TreeView,
} from "../../visuals/algorithms";
import { MotionTarget } from "../Motion";
const example={pixels:[[1,1],[2,2],[3,2],[4,3],[5,3],[6,4],[7,4],[8,5]] as const};
const Demo: React.FC = () => {
  const frame = useCurrentFrame();
  const step = Math.floor(frame / 45);
  return (
    <AbsoluteFill
      style={{ background: C.paper, color: C.ink, fontFamily, padding: 70 }}
    >
      <h1 style={{ fontSize: 48, margin: "0 0 40px" }}>
        Bộ hình thuật toán dùng chung
      </h1>
      <Sequence from={0} durationInFrames={270} layout="none">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 90,
            height: 750,
          }}
        >
          <div data-motion-target="demo.grid">
            <h2>Lưới pixel</h2>
            <div style={{ height: 580 }}>
              <PixelGrid
                pixels={example.pixels.slice(0, step + 1)}
                ideal={[
                  [1, 1],
                  [8, 5],
                ]}
              />
            </div>
          </div>
          <MotionTarget
            beat={{
              id: "array-enter",
              target: "demo.array",
              kind: "reveal",
              startFrame: 0,
              durationInFrames: 30,
            }}
          >
            <h2>Mảng và con trỏ</h2>
            <ArrayView
              values={[1, 4, 7, 9, 12, 16]}
              activeIndex={step % 6}
              pointer={step % 6}
            />
            <h2>Code theo từng bước</h2>
            <CodePanel
              lines={[
                "for i in range(len(a)):",
                "    if a[i] == target:",
                "        return i",
              ]}
              activeLine={1 + (step % 3)}
            />
          </MotionTarget>
        </div>
      </Sequence>
      <Sequence from={270} durationInFrames={270} layout="none">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 230px",
            gap: 40,
            height: 660,
          }}
        >
          <div>
            <h2>Cây</h2>
            <TreeView
              root={{
                id: "a",
                label: "A",
                children: [
                  { id: "b", label: "B", children: [{ id: "d", label: "D" }] },
                  { id: "c", label: "C" },
                ],
              }}
              activeId={["a", "b", "d", "c"][step % 4]}
            />
          </div>
          <div>
            <h2>Đồ thị</h2>
            <NodeGraph
              nodes={[
                { id: "a", label: "A", x: 75, y: 160 },
                { id: "b", label: "B", x: 300, y: 60 },
                { id: "c", label: "C", x: 450, y: 270 },
              ]}
              edges={[
                { id: "ab", from: "a", to: "b" },
                { id: "bc", from: "b", to: "c" },
                { id: "ca", from: "c", to: "a" },
              ]}
              activeId={["a", "b", "c"][step % 3]}
            />
          </div>
          <div>
            <h2>Stack</h2>
            <StackView
              values={[2, 4, 6, 8].slice(
                0,
                1 + (Math.floor((frame - 270) / 45) % 4),
              )}
            />
            <svg viewBox="0 0 220 130">
              <Pointer
                from={[20, 100]}
                to={[160, 40]}
                label="push"
                progress={Math.min(1, (frame - 270) / 30)}
              />
            </svg>
          </div>
        </div>
      </Sequence>
    </AbsoluteFill>
  );
};
const Root = () => (
  <Composition
    id="MotionShowcase"
    component={Demo}
    fps={30}
    durationInFrames={540}
    width={1920}
    height={1080}
  />
);
registerRoot(Root);
