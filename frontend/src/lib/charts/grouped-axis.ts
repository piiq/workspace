import { measureChartLabel } from "./layout";
import type { ChartAxis, ChartFont } from "./types";

export type GroupedAxisLabel = {
  text: string;
  x: number;
  y: number;
  rotation: number;
  font: ChartFont;
  level: number;
  start: number;
  end: number;
};

export type GroupedAxisLayout = {
  domain: unknown[];
  centers: number[];
  labels: GroupedAxisLabel[];
  ticks: { position: number; size: number }[];
  thickness: number;
};

function categoryPath(category: unknown): string[] {
  const value =
    category && typeof category === "object" && "value" in category
      ? category.value
      : category;
  return (Array.isArray(value) ? value : [value]).map((part) =>
    part == null ? "" : String(part),
  );
}

export function layoutGroupedCategoryAxis(
  categories: unknown[],
  axis: ChartAxis,
  span: number,
  direction: "x" | "y" = "x",
): GroupedAxisLayout {
  const seen = new Set<string>(),
    domain = categories.filter((category) => {
      const key = JSON.stringify(categoryPath(category));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
    depth = Math.max(0, ...domain.map((value) => categoryPath(value).length)),
    paths = domain.map((value) => {
      const path = categoryPath(value);
      return [
        ...path,
        ...Array.from({ length: depth - path.length }, () => ""),
      ];
    }),
    step = domain.length ? span / domain.length : 0,
    centers = domain.map((_, index) => step * (index + 0.5)),
    spacing = axis.labelSpacing,
    side = axis.position === "top" || axis.position === "left" ? -1 : 1,
    nodes: { text: string; level: number; start: number; end: number }[] = [];
  const visit = (start: number, end: number, pathLevel: number) => {
    let first = start;
    while (first <= end) {
      const text = paths[first][pathLevel];
      let last = first;
      while (last < end && paths[last + 1][pathLevel] === text) last++;
      nodes.push({
        text,
        level: depth - pathLevel - 1,
        start: first,
        end: last,
      });
      if (pathLevel + 1 < depth) visit(first, last, pathLevel + 1);
      first = last + 1;
    }
  };
  if (paths.length) visit(0, paths.length - 1, 0);
  const rotationFor = (level: number) =>
      level ? (direction === "x" ? 0 : -90) : axis.rotation,
    labelSize = (text: string, level: number) => {
      const width = text.trim() ? measureChartLabel(text, axis.font).width : 0,
        height = Math.ceil(axis.font.fontSize * 1.15),
        angle = (rotationFor(level) * Math.PI) / 180,
        rawSine = Math.abs(Math.sin(angle)),
        rawCosine = Math.abs(Math.cos(angle)),
        sine = rawSine < 1e-12 ? 0 : rawSine,
        cosine = rawCosine < 1e-12 ? 0 : rawCosine;
      return direction === "x"
        ? width * sine + height * cosine
        : width * cosine + height * sine;
    },
    sizes = Array.from({ length: depth }, (_, level) =>
      axis.enabled
        ? Math.max(
            0,
            ...nodes
              .filter((node) => node.level === level)
              .map((node) => labelSize(node.text, node.level)),
          )
        : 0,
    ),
    levelEnd = (level: number) =>
      sizes
        .slice(0, level + 1)
        .reduce((sum, size) => sum + size + (axis.enabled ? spacing : 0), 0),
    labels = axis.enabled
      ? nodes.map((node): GroupedAxisLabel => {
          const center = (centers[node.start] + centers[node.end]) / 2,
            size = labelSize(node.text, node.level),
            offset = levelEnd(node.level) - sizes[node.level] + size / 2,
            rotation = rotationFor(node.level),
            width = node.text.trim()
              ? measureChartLabel(node.text, axis.font).width
              : 0,
            angle = ((rotation % 180) + 180) % 180,
            angleRatio = Math.min(angle, 180 - angle) / 90,
            horizontalOffset =
              side * (spacing + levelEnd(node.level - 1)) +
              ((spacing * side + width) / 2) * angleRatio +
              (axis.position === "right" ? width : 0) * (1 - angleRatio) -
              width / 2;
          return {
            ...node,
            x: direction === "x" ? center : horizontalOffset,
            y: direction === "x" ? side * offset : center,
            rotation,
            font: axis.font,
          };
        })
      : [],
    ticks = Array.from({ length: domain.length + 1 }, (_, index) => {
      const previous = paths[index - 1],
        next = paths[index];
      let level = depth - 1;
      if (previous && next) {
        const difference = previous.findIndex(
          (value, part) => value !== next[part],
        );
        level = depth - Math.max(0, difference) - 1;
      }
      return { position: Math.round(index * step), size: levelEnd(level) };
    });
  const thickness = Math.max(
    0,
    ...labels.map(
      (label) =>
        side * (direction === "x" ? label.y : label.x) +
        labelSize(label.text, label.level) / 2,
    ),
  );
  return { domain, centers, labels, ticks, thickness };
}
