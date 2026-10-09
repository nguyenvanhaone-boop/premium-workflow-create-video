import React, { useId } from "react";

export type Point = readonly [number, number];
export type GraphNode = { id: string; label: string; x: number; y: number };
export type GraphEdge = { id: string; from: string; to: string };
export const algorithmColors = {
  ink: "#172d3e",
  grid: "#d4ddd9",
  selected: "#123f62",
  candidate: "#dc722d",
  paper: "#f6f2e9",
};

export const PixelGrid: React.FC<{
  pixels: readonly Point[];
  candidates?: readonly Point[];
  columns?: number;
  rows?: number;
  cellSize?: number;
  ideal?: readonly [Point, Point];
}> = ({
  pixels,
  candidates = [],
  columns = 10,
  rows = 7,
  cellSize = 60,
  ideal,
}) => {
  const c = cellSize,
    x = (v: number) => (v + 1) * c,
    y = (v: number) => (rows - v) * c;
  return (
    <svg
      role="img"
      aria-label="Lưới pixel, trục y hướng lên"
      viewBox={`0 0 ${(columns + 2) * c} ${(rows + 2) * c}`}
      width="100%"
      height="100%"
    >
      {Array.from({ length: columns }, (_, i) => (
        <line
          key={`x${i}`}
          x1={x(i)}
          x2={x(i)}
          y1={c}
          y2={rows * c}
          stroke={algorithmColors.grid}
        />
      ))}
      {Array.from({ length: rows }, (_, i) => (
        <line
          key={`y${i}`}
          x1={c}
          x2={columns * c}
          y1={y(i)}
          y2={y(i)}
          stroke={algorithmColors.grid}
        />
      ))}
      {pixels.map(([a, b]) => (
        <rect
          key={`${a},${b}`}
          x={x(a) - c * 0.36}
          y={y(b) - c * 0.36}
          width={c * 0.72}
          height={c * 0.72}
          rx={4}
          fill={algorithmColors.selected}
        />
      ))}
      {candidates.map(([a, b]) => (
        <rect
          key={`${a},${b}`}
          x={x(a) - c * 0.4}
          y={y(b) - c * 0.4}
          width={c * 0.8}
          height={c * 0.8}
          fill="none"
          stroke={algorithmColors.candidate}
          strokeWidth={3}
          strokeDasharray="6 4"
        />
      ))}
      {ideal && (
        <line
          x1={x(ideal[0][0])}
          y1={y(ideal[0][1])}
          x2={x(ideal[1][0])}
          y2={y(ideal[1][1])}
          stroke="#ae5748"
          strokeWidth={3}
        />
      )}
      <text x={c} y={c * 0.6} fontSize={24} fill={algorithmColors.ink}>
        y ↑
      </text>
      <text
        x={columns * c}
        y={(rows + 1) * c}
        fontSize={24}
        fill={algorithmColors.ink}
      >
        x →
      </text>
    </svg>
  );
};

export const ArrayView: React.FC<{
  values: readonly (number | string)[];
  activeIndex?: number;
  pointer?: number;
}> = ({ values, activeIndex, pointer }) => (
  <div style={{ display: "flex", gap: 8, paddingBottom: 52 }}>
    {values.map((value, index) => (
      <div
        key={index}
        style={{ position: "relative", width: 70, textAlign: "center" }}
      >
        <div
          style={{
            padding: "18px 0",
            fontSize: 27,
            border: `2px solid ${index === activeIndex ? algorithmColors.candidate : algorithmColors.grid}`,
            background: index === activeIndex ? "#f4dec8" : "#fffdf7",
          }}
        >
          {value}
        </div>
        <div style={{ fontSize: 18, marginTop: 6 }}>{index}</div>
        {pointer === index && (
          <div
            style={{
              position: "absolute",
              top: 104,
              left: 0,
              right: 0,
              color: algorithmColors.candidate,
              fontSize: 24,
            }}
          >
            ↑ i
          </div>
        )}
      </div>
    ))}
  </div>
);

export const Pointer: React.FC<{
  from: Point;
  to: Point;
  label?: string;
  progress?: number;
}> = ({ from, to, label, progress = 1 }) => {
  const x = from[0] + (to[0] - from[0]) * progress,
    y = from[1] + (to[1] - from[1]) * progress;
  const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  return (
    <g fill={algorithmColors.candidate} stroke={algorithmColors.candidate}>
      <line x1={from[0]} y1={from[1]} x2={x} y2={y} strokeWidth={4} />
      <path
        d="M -12 -7 L 0 0 L -12 7"
        fill="none"
        strokeWidth={3}
        transform={`translate(${x} ${y}) rotate(${angle})`}
      />
      {label && (
        <text x={x + 12} y={y - 15} fontSize={23} stroke="none">
          {label}
        </text>
      )}
    </g>
  );
};

export const NodeGraph: React.FC<{
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  activeId?: string;
  width?: number;
  height?: number;
}> = ({ nodes, edges, activeId, width = 600, height = 350 }) => {
  const arrow = useId();
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return (
    <svg
      role="img"
      aria-label="Đồ thị"
      width="100%"
      height="100%"
      viewBox={`0 0 ${width} ${height}`}
    >
      <defs>
        <marker
          id={arrow}
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto"
        >
          <path d="M0 0 L10 5 L0 10" fill={algorithmColors.ink} />
        </marker>
      </defs>
      {edges.map((edge) => {
        const a = byId.get(edge.from),
          b = byId.get(edge.to);
        if (!a || !b) throw new Error(`Unknown graph endpoint: ${edge.id}`);
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d === 0) throw new Error("Coincident graph nodes");
        return (
          <line
            key={edge.id}
            x1={a.x + ((b.x - a.x) * 30) / d}
            y1={a.y + ((b.y - a.y) * 30) / d}
            x2={b.x - ((b.x - a.x) * 33) / d}
            y2={b.y - ((b.y - a.y) * 33) / d}
            stroke={algorithmColors.ink}
            strokeWidth={2}
            markerEnd={`url(#${arrow})`}
          />
        );
      })}
      {nodes.map((node) => (
        <g key={node.id}>
          <circle
            cx={node.x}
            cy={node.y}
            r={29}
            fill={
              node.id === activeId
                ? algorithmColors.candidate
                : algorithmColors.selected
            }
          />
          <text
            x={node.x}
            y={node.y + 8}
            fontSize={24}
            textAnchor="middle"
            fill="white"
          >
            {node.label}
          </text>
        </g>
      ))}
    </svg>
  );
};

export type TreeNode = {
  id: string;
  label: string;
  children?: readonly TreeNode[];
};
export function layoutTree(root: TreeNode, width = 600, height = 350) {
  const nodes: GraphNode[] = [],
    edges: GraphEdge[] = [],
    seen = new Set<string>();
  const levels: { node: TreeNode; depth: number }[] = [];
  const walk = (node: TreeNode, depth: number) => {
    if (seen.has(node.id))
      throw new Error(`Duplicate/cyclic tree node: ${node.id}`);
    seen.add(node.id);
    levels.push({ node, depth });
    for (const child of node.children ?? []) {
      edges.push({ id: `${node.id}:${child.id}`, from: node.id, to: child.id });
      walk(child, depth + 1);
    }
  };
  walk(root, 0);
  const maxDepth = Math.max(...levels.map((v) => v.depth));
  for (let depth = 0; depth <= maxDepth; depth++) {
    const level = levels.filter((v) => v.depth === depth);
    level.forEach(({ node }, i) =>
      nodes.push({
        id: node.id,
        label: node.label,
        x: ((i + 1) * width) / (level.length + 1),
        y: 45 + (depth * (height - 90)) / Math.max(1, maxDepth),
      }),
    );
  }
  return { nodes, edges };
}
export const TreeView: React.FC<{ root: TreeNode; activeId?: string }> = ({
  root,
  activeId,
}) => <NodeGraph {...layoutTree(root)} activeId={activeId} />;

export const StackView: React.FC<{
  values: readonly (number | string)[];
  capacity?: number;
}> = ({ values, capacity = 5 }) => (
  <div
    style={{
      display: "flex",
      flexDirection: "column-reverse",
      width: 180,
      border: "3px solid " + algorithmColors.ink,
      borderTop: 0,
      padding: 8,
      gap: 8,
      minHeight: Math.max(capacity, values.length) * 55,
    }}
  >
    {values.map((value, i) => (
      <div
        key={i}
        style={{
          background:
            i === values.length - 1
              ? algorithmColors.candidate
              : algorithmColors.selected,
          color: "white",
          textAlign: "center",
          padding: 10,
          fontSize: 24,
        }}
      >
        {value}
        {i === values.length - 1 ? " ← top" : ""}
      </div>
    ))}
  </div>
);

export const CodePanel: React.FC<{
  lines: readonly string[];
  activeLine: number;
}> = ({ lines, activeLine }) => (
  <pre
    style={{
      margin: 0,
      padding: 20,
      borderRadius: 10,
      background: "#102b40",
      color: "#d9e8ea",
      fontFamily: "Menlo, monospace",
      fontSize: 23,
      lineHeight: 1.65,
    }}
  >
    <code>
      {lines.map((line, i) => (
        <div
          key={i}
          data-motion-text
          style={{
            background: i + 1 === activeLine ? "#23687a" : "transparent",
            padding: "0 12px",
          }}
        >
          <span style={{ opacity: 0.45, marginRight: 18 }}>{i + 1}</span>
          {line || " "}
        </div>
      ))}
    </code>
  </pre>
);
