export const finite = (value: unknown) =>
  value == null || value === "" || !Number.isFinite(Number(value))
    ? null
    : Number(value);
export const alpha = (color: string, opacity: number) =>
  /^#[0-9a-f]{6}$/i.test(color)
    ? `rgba(${Number.parseInt(color.slice(1, 3), 16)},${Number.parseInt(color.slice(3, 5), 16)},${Number.parseInt(color.slice(5, 7), 16)},${opacity})`
    : color;
export const markerSymbol = (shape: string) =>
  (
    ({
      plus: "cross",
      cross: "x",
      triangle: "triangle-up",
      heart: "star",
    }) as Record<string, string>
  )[shape] ?? shape;
export const font = (value: {
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight?: string | number;
  fontStyle?: "normal" | "italic";
}) => ({
  family: value.fontFamily,
  size: value.fontSize,
  color: value.color,
  weight: value.fontWeight,
  style: value.fontStyle ?? "normal",
});
