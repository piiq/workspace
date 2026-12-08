export function aggregateLikeWorkspace(
  kind: string,
  values: unknown[],
): unknown {
  if (kind === "first") return values.length ? values[0] : null;
  if (kind === "last") return values.length ? values.at(-1) : null;
  if (kind === "count")
    return {
      value: values.reduce<number>(
        (total, value) =>
          total +
          (value !== null &&
          typeof value === "object" &&
          typeof (value as { value?: unknown }).value === "number"
            ? (value as { value: number }).value
            : 1),
        0,
      ),
    };
  if (kind === "avg") {
    let total: number | bigint = 0,
      count = 0;
    for (const entry of values) {
      let amount: number | bigint | undefined;
      if (typeof entry === "number" || typeof entry === "bigint") {
        amount = entry;
        count++;
      } else if (entry && typeof entry === "object") {
        const weighted = entry as { value?: unknown; count?: unknown };
        if (
          (typeof weighted.value === "number" ||
            typeof weighted.value === "bigint") &&
          typeof weighted.count === "number"
        ) {
          amount =
            typeof weighted.value === "bigint"
              ? weighted.value * BigInt(weighted.count)
              : weighted.value * weighted.count;
          count += weighted.count;
        }
      }
      if (amount !== undefined)
        total =
          typeof total === "bigint" || typeof amount === "bigint"
            ? BigInt(total) + BigInt(amount)
            : total + amount;
    }
    return {
      value: count
        ? typeof total === "bigint"
          ? total / BigInt(count)
          : total / count
        : null,
      count,
    };
  }
  let result: number | bigint | null = null;
  for (const entry of values) {
    if (typeof entry !== "number" && typeof entry !== "bigint") continue;
    if (result === null) {
      result = entry;
      continue;
    }
    if (kind === "min") {
      if (result > entry) result = entry;
    } else if (kind === "max") {
      if (result < entry) result = entry;
    } else if (kind === "sum")
      result =
        typeof result === "bigint" || typeof entry === "bigint"
          ? BigInt(result) + BigInt(entry)
          : result + entry;
  }
  return result;
}

export function formatWorkspaceStatistic(value: number): string {
  return (Math.round(value * 100) / 100)
    .toString()
    .replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1,");
}
