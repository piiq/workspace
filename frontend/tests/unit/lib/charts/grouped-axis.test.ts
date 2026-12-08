import { expect, it } from "vitest";
import { layoutGroupedCategoryAxis } from "~/lib/charts/grouped-axis";
import type { ChartAxis } from "~/lib/charts/types";
import source from "../../../charts/fixtures/source-cpi-grouped-axis.json";

for (const style of [
  { ...source, direction: "x" as const },
  { ...source.savedTheme, span: source.span, direction: "x" as const },
  { ...source.horizontal, direction: "y" as const },
  { ...source.horizontalReverse, direction: "y" as const },
])
  it(`retains the original CPI grouped-axis ${style.direction} ${"reverse" in style ? "reversed" : "forward"} categories and ${style.font.fontSize}px label spans`, () => {
    const categories = [
      source.categories[0],
      ...Array.from({ length: 61 }, () => source.categories[1]),
    ];
    if ("reverse" in style) categories.reverse();
    const before = JSON.stringify(categories);
    const actual = layoutGroupedCategoryAxis(
      categories,
      {
        enabled: true,
        position: style.direction === "x" ? "bottom" : "left",
        font: style.font,
        rotation: style.rotation,
        labelSpacing: style.spacing,
      } as ChartAxis,
      style.span,
      style.direction,
    );
    expect(actual.domain).toEqual(
      "reverse" in style ? [...source.categories].reverse() : source.categories,
    );
    expect(actual.centers).toEqual(
      style.direction === "x" ? [134, 402] : [85, 255],
    );
    expect(
      actual.labels.map(({ text, x, y, rotation }) => ({
        text,
        x,
        y,
        rotation,
      })),
    ).toEqual(style.labels);
    expect(actual.ticks).toEqual(style.ticks);
    expect(actual.thickness).toBe(style.thickness);
    expect(
      actual.labels.filter((label) => label.text === "denmark"),
    ).toHaveLength(1);
    expect(JSON.stringify(categories)).toBe(before);
  });
