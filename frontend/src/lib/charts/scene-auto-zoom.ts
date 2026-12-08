/** Derive the numeric viewport from the data intersecting the category viewport. */
export function automaticNumericViewport(
  categories: number[],
  values: number[][],
  categoryDomain: [number, number],
  numericDomain: [number, number],
  view: [number, number],
  bandwidth = 0,
): [number, number] | undefined {
  if (view[0] <= categoryDomain[0] && view[1] >= categoryDomain[1]) return;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const [index, category] of categories.entries()) {
    if (category + bandwidth / 2 < view[0] || category - bandwidth / 2 > view[1])
      continue;
    for (const value of values[index] ?? []) {
      if (!Number.isFinite(value)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return;
  const padding = (max - min) * 0.05;
  return [
    Math.max(numericDomain[0], min - padding),
    Math.min(numericDomain[1], max + padding),
  ];
}
