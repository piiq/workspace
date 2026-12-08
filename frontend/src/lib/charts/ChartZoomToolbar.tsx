import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import "./chart-zoom-toolbar.css";
import type { ChartModel } from "./types";

export function ChartZoomToolbar({
  model,
  top,
  canZoomIn,
  domainY,
  onZoom,
  onPan,
  onReset,
}: {
  model: ChartModel;
  top: number;
  canZoomIn: boolean;
  domainY?: [number, number];
  onZoom: (factor: number) => void;
  onPan: (direction: number) => void;
  onReset: () => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    [visible, setVisible] = useState(false);
  useEffect(() => {
    const parent = root.current?.parentElement;
    if (!parent) return;
    const move = (event: PointerEvent) =>
        setVisible(
          event.clientY - parent.getBoundingClientRect().top > top - 43,
        ),
      leave = () => setVisible(false);
    parent.addEventListener("pointermove", move);
    parent.addEventListener("pointerleave", leave);
    return () => {
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerleave", leave);
    };
  }, [top]);
  useEffect(
    () =>
      setVisible(
        model.options!.navigator.min > 0 || model.options!.navigator.max < 1,
      ),
    [model.options!.navigator.min, model.options!.navigator.max],
  );
  const [focused, setFocused] = useState(0),
    options = model.options!,
    { min, max } = options.navigator,
    full =
      min <= 1e-10 &&
      max >= 1 - 1e-10 &&
      (!options.zoom.rangeY ||
        !domainY ||
        (Number(options.zoom.rangeY[0]) <= domainY[0] + 1e-10 &&
          Number(options.zoom.rangeY[1]) >= domainY[1] - 1e-10)),
    buttons = [
      {
        label: "Zoom out",
        icon: "zoom-out",
        disabled: full,
        action: () => onZoom(1 / (1 + options.zoom.step)),
      },
      {
        label: "Zoom in",
        icon: "zoom-in",
        disabled: !canZoomIn,
        action: () => onZoom(1 / (1 - options.zoom.step)),
      },
      {
        label: "Pan left",
        icon: "pan-left",
        disabled: min <= 1e-10,
        action: () => onPan(-1),
      },
      {
        label: "Pan right",
        icon: "pan-right",
        disabled: max >= 1 - 1e-10,
        action: () => onPan(1),
      },
      {
        label: "Reset the zoom",
        icon: "reset",
        disabled: full,
        action: onReset,
      },
    ];
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const offset =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!offset && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (focused + offset + buttons.length) % buttons.length;
    setFocused(next);
    event.currentTarget.querySelectorAll("button")[next]?.focus();
  };
  return (
    <div
      ref={root}
      data-visible={visible}
      className="workspace-chart-zoom"
      role="toolbar"
      aria-label="Zoom"
      aria-orientation="horizontal"
      onKeyDown={keyDown}
      style={
        {
          top,
          "--chart-chrome": String(
            options.themeParams.chromeBackgroundColor ??
              (options.background === "#ffffff" ? "#fafafb" : "#252528"),
          ),
          "--zoom-border":
            options.background === "#ffffff" ? "rgba(24,29,31,.15)" : "#48484a",
        } as CSSProperties
      }
    >
      {buttons.map((button, index) => (
        <button
          key={button.label}
          title={button.label}
          aria-label={button.label}
          aria-disabled={button.disabled}
          tabIndex={focused === index ? 0 : -1}
          onFocus={() => {
            setFocused(index);
            setVisible(true);
          }}
          onClick={() => {
            if (!button.disabled) button.action();
          }}
        >
          <span
            aria-hidden="true"
            className="workspace-chart-zoom-icon"
            data-icon={button.icon}
          />
        </button>
      ))}
    </div>
  );
}
