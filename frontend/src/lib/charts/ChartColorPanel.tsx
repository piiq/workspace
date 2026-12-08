/*
The MIT License

Copyright (c) 2015-2025 AG GRID LTD

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
// Color controls and keyboard steps follow AG Grid's MIT-licensed AgColorPanel.
import { useEffect, useRef, useState } from "react";
import "./ChartColorPanel.css";

type Color = { h: number; s: number; b: number; a: number };
const recentColors: string[] = [];
const clamp = (value: number) => Math.min(1, Math.max(0, value));
function parse(value: string): Color {
  const context = document.createElement("canvas").getContext("2d")!;
  context.fillStyle = value || "transparent";
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const hue = !delta
    ? 0
    : max === r
      ? ((g - b) / delta) % 6
      : max === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4;
  return {
    h: (((hue / 6) % 1) + 1) % 1,
    s: max ? delta / max : 0,
    b: max,
    a: alpha / 255,
  };
}
function rgb(color: Color) {
  const { h, s, b } = color;
  const v = h * 6;
  const c = b * s;
  const x = c * (1 - Math.abs((v % 2) - 1));
  const m = b - c;
  return (
    v < 1
      ? [c, x, 0]
      : v < 2
        ? [x, c, 0]
        : v < 3
          ? [0, c, x]
          : v < 4
            ? [0, x, c]
            : v < 5
              ? [x, 0, c]
              : [c, 0, x]
  ).map((value) => Math.round((value + m) * 255));
}
function rgba(color: Color) {
  return `rgba(${rgb(color).join(", ")}, ${color.a})`;
}
function hex(color: Color) {
  const channels = [...rgb(color), ...(color.a < 1 ? [Math.round(color.a * 255)] : [])];
  return `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
export function chartColorHex(value: string) {
  return value ? hex(parse(value)) : "";
}
export function ChartColorPanel({
  value,
  onChange,
  onClose,
}: {
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
}) {
  const [color, setColor] = useState(() => parse(value));
  const [draft, setDraft] = useState(() => hex(parse(value)));
  const root = useRef<HTMLDivElement>(null);
  const spectrum = useRef<HTMLDivElement>(null);
  const hue = useRef<HTMLDivElement>(null);
  const alpha = useRef<HTMLDivElement>(null);
  const current = useRef(color);
  const changed = useRef(false);
  const dragging = useRef<"spectrum" | "hue" | "alpha">();
  const [recent] = useState(() => [...recentColors]);
  current.current = color;
  useEffect(() => {
    spectrum.current?.focus();
    const stop = () => {
      dragging.current = undefined;
    };
    document.addEventListener("pointerup", stop);
    return () => {
      document.removeEventListener("pointerup", stop);
      if (!changed.current) return;
      const value = rgba(current.current);
      const existing = recentColors.indexOf(value);
      if (existing >= 0) recentColors.splice(existing, 1);
      recentColors.unshift(value);
      recentColors.splice(8);
    };
  }, []);
  const update = (next: Color, preserveDraft = false) => {
    const output = rgba(next);
    if (output !== rgba(current.current)) changed.current = true;
    current.current = next;
    setColor(next);
    if (!preserveDraft) setDraft(hex(next));
    onChange(output);
  };
  const move = (
    kind: "spectrum" | "hue" | "alpha",
    event: React.PointerEvent | React.KeyboardEvent,
  ) => {
    const rect = (
      kind === "spectrum" ? spectrum : kind === "hue" ? hue : alpha
    ).current!.getBoundingClientRect();
    const next = { ...current.current };
    const keyboard = "key" in event;
    if (
      keyboard &&
      ![
        "ArrowLeft",
        "ArrowRight",
        ...(kind === "spectrum" ? ["ArrowUp", "ArrowDown"] : []),
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    const x = keyboard
      ? (kind === "spectrum" ? next.s : kind === "hue" ? 1 - next.h : next.a) *
          rect.width +
        (event.key === "ArrowLeft" ? -5 : event.key === "ArrowRight" ? 5 : 0)
      : kind === "spectrum"
        ? event.clientX - rect.left
        : Math.floor(event.clientX - rect.left);
    if (kind === "spectrum") {
      const y = keyboard
        ? (1 - next.b) * rect.height +
          (event.key === "ArrowUp" ? -5 : event.key === "ArrowDown" ? 5 : 0)
        : event.clientY - rect.top;
      next.s = clamp(x / rect.width);
      next.b = 1 - clamp(y / rect.height);
    } else if (kind === "hue") next.h = 1 - clamp(x / rect.width);
    else next.a = clamp(x / rect.width);
    update(next);
  };
  const pure = rgba({ ...color, s: 1, b: 1, a: 1 });
  const opaque = rgba({ ...color, a: 1 });
  return (
    <div
      ref={root}
      className="chart-color-panel"
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
      onPointerMove={(event) => {
        if (dragging.current) move(dragging.current, event);
      }}
    >
      <div
        ref={spectrum}
        tabIndex={0}
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(color.s * 100)}
        aria-valuetext={`${Math.round(color.s * 100)}% saturation, ${Math.round(color.b * 100)}% brightness`}
        className="chart-color-spectrum"
        style={{ backgroundColor: pure }}
        onPointerDown={(event) => {
          dragging.current = "spectrum";
          move("spectrum", event);
        }}
        onKeyDown={(event) => move("spectrum", event)}
      >
        <div className="chart-color-saturation">
          <div className="chart-color-brightness">
            <span
              className="chart-color-pointer"
              style={{
                left: `calc(${color.s * 100}% - var(--table-color-picker-thumb-size) / 2)`,
                top: `calc(${(1 - color.b) * 100}% - var(--table-color-picker-thumb-size) / 2)`,
                background: opaque,
              }}
            />
          </div>
        </div>
      </div>
      <div className="chart-color-tools">
        <div
          ref={hue}
          className="chart-color-track chart-color-hue"
          onPointerDown={(event) => {
            dragging.current = "hue";
            move("hue", event);
          }}
        >
          <span
            role="slider"
            tabIndex={0}
            aria-label="Hue"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={color.h * 360}
            className="chart-color-pointer"
            style={{
              left: `calc(${(1 - color.h) * 100}% - var(--table-color-picker-thumb-size) / 2)`,
              background: pure,
            }}
            onKeyDown={(event) => move("hue", event)}
          />
        </div>
        <div
          ref={alpha}
          className="chart-color-track chart-color-alpha"
          style={
            {
              "--chart-alpha-from": rgba({ ...color, a: 0 }),
              "--chart-alpha-to": opaque,
            } as React.CSSProperties
          }
          onPointerDown={(event) => {
            dragging.current = "alpha";
            move("alpha", event);
          }}
        >
          <span
            role="slider"
            tabIndex={0}
            aria-label="Alpha"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={color.a}
            className="chart-color-pointer"
            style={{
              left: `calc(${color.a * 100}% - var(--table-color-picker-thumb-size) / 2)`,
              background: rgba(color),
            }}
            onKeyDown={(event) => move("alpha", event)}
          />
        </div>
        <label className="chart-color-input">
          <input
            aria-label="Color value"
            value={draft}
            onChange={(event) => {
              const value = event.target.value;
              setDraft(value);
              const valid = CSS.supports("color", value);
              event.target.setCustomValidity(valid ? "" : "Invalid color");
              if (valid) update(parse(value), true);
            }}
          />
          <span style={{ backgroundColor: rgba(color) }} />
        </label>
        {!!recent.length && (
          <div className="chart-color-recent">
            {recent.map((value) => (
              <button
                key={value}
                aria-label={`Recent color ${chartColorHex(value)}`}
                title={chartColorHex(value)}
                style={{ backgroundColor: value }}
                onClick={() => {
                  update(parse(value));
                  onClose();
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
