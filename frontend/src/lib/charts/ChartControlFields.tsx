import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { gridIcon } from "../table/grid-icons";
import "../table/table.css";
import {
  applyTableTheme,
  inheritTableTheme,
  observeSavedTableTheme,
  type TableTheme,
} from "../table/theme";
import { ChartColorPanel, chartColorHex } from "./ChartColorPanel";
import "./ChartControlFields.css";

export function useChartControlTheme(
  ref: React.RefObject<HTMLElement>,
  uiTheme?: TableTheme,
  source?: HTMLElement,
) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const grid =
      source?.closest<HTMLElement>(".workspace-table-theme") ??
      source ??
      element.parentElement?.closest<HTMLElement>(".workspace-table-theme");
    if (!grid && uiTheme) return applyTableTheme(element, uiTheme);
    if (!grid) return observeSavedTableTheme(element);
    let dispose = inheritTableTheme(element, grid);
    const observer = new MutationObserver(() => {
      dispose();
      dispose = inheritTableTheme(element, grid);
    });
    observer.observe(grid, {
      attributes: true,
      attributeFilter: ["style", "data-table-theme", "data-table-icon-set"],
    });
    return () => {
      observer.disconnect();
      dispose();
    };
  }, [ref, uiTheme, source]);
}
function Arrow({ name = "small-down" }: { name?: string }) {
  return (
    <span
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: gridIcon(name) }}
    />
  );
}
function useNumberWheel(ref: React.RefObject<HTMLInputElement>) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (document.activeElement === element) event.preventDefault();
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [ref]);
}
export function ControlToggle({
  label,
  value,
  onChange,
  disabled = false,
  labelPosition = "right",
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  labelPosition?: "left" | "right";
}) {
  return (
    <label
      className={`chart-control-toggle label-${labelPosition} ${disabled ? "is-disabled" : ""}`}
    >
      <span className={`chart-control-toggle-track ${value ? "is-on" : ""}`}>
        <input
          type="checkbox"
          aria-label={label}
          checked={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span />
      </span>
      <span>{label}</span>
    </label>
  );
}
export function ControlCheck({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="chart-control-check">
      <span
        className={`table-checkbox-input-wrapper ${value ? "table-checked" : ""} ${disabled ? "table-disabled" : ""}`}
      >
        <input
          className="table-checkbox-input"
          aria-label={label}
          type="checkbox"
          checked={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
      </span>
      <span>{label}</span>
    </label>
  );
}
export function ControlGroup({
  title,
  children,
  level = "sub",
  collapsible = level === "top",
  open = false,
  toggle,
  path,
}: {
  title: string;
  children: React.ReactNode;
  level?: "top" | "sub";
  collapsible?: boolean;
  open?: boolean;
  toggle?: { value: boolean; onChange: (value: boolean) => void };
  path?: string;
}) {
  const heading = toggle ? (
    <ControlToggle
      label={title}
      value={toggle.value}
      onChange={toggle.onChange}
    />
  ) : (
    <span>{title}</span>
  );
  const body = (
    <div
      className="chart-control-group-body"
      hidden={!!toggle && !toggle.value}
    >
      {children}
    </div>
  );
  return collapsible ? (
    <details
      className={`chart-control-group level-${level}`}
      open={open || undefined}
      data-control-group={path ?? title}
    >
      <summary>
        <Arrow name="tree-closed" />
        {heading}
      </summary>
      {body}
    </details>
  ) : (
    <section
      className={`chart-control-group level-${level} no-collapse`}
      data-control-group={path ?? title}
    >
      <div className="chart-control-group-heading">{heading}</div>
      {body}
    </section>
  );
}
export function ControlText({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="chart-control-field">
      <span>{label}</span>
      <input
        aria-label={label}
        className="chart-control-text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
export function ControlNumber({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  range = true,
  disabled = false,
  numberLabel,
}: {
  label: string;
  value: number | string;
  onChange: (value: number) => void;
  numberLabel?: string;
  min?: number;
  max?: number;
  step?: number;
  range?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(String(value)),
    number = useRef<HTMLInputElement>(null),
    maximum = max === undefined ? undefined : Math.max(Number(value) || 0, max);
  useLayoutEffect(() => {
    if (number.current !== document.activeElement) setDraft(String(value));
  }, [value]);
  useNumberWheel(number);
  const change = (input: HTMLInputElement) => {
    setDraft(input.value);
    if (input.value === "" || !input.validity.valid) {
      if (range || input.value === "") onChange(0);
      return;
    }
    if (Number.isFinite(input.valueAsNumber)) onChange(input.valueAsNumber);
  };
  return (
    <label
      className={`chart-control-field chart-control-number ${range ? "with-slider" : ""}`}
    >
      <span>{label}</span>
      <span className="chart-control-slider-row">
        {range && (
          <input
            aria-label={label}
            type="range"
            min={min ?? 0}
            max={maximum ?? Math.max(100, Number(value) || 0)}
            step={step}
            value={Number(value) || 0}
            disabled={disabled}
            onChange={(event) => change(event.target)}
          />
        )}
        <input
          type="number"
          ref={number}
          aria-label={numberLabel ?? (range ? `${label} value` : label)}
          value={draft}
          min={min}
          max={maximum}
          step="any"
          disabled={disabled}
          onChange={(event) => change(event.target)}
          onBlur={(event) => {
            const value = Number.parseFloat(event.target.value);
            setDraft(Number.isNaN(value) ? "" : String(value));
          }}
        />
      </span>
    </label>
  );
}
export type ControlChoice = string | { value: string; label: string };
export function ControlAngle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value < 0 ? 360 + value : value)),
    input = useRef<HTMLInputElement>(null),
    dragging = useRef(false),
    circle = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (input.current !== document.activeElement)
      setDraft(String(value < 0 ? 360 + value : value));
  }, [value]);
  useNumberWheel(input);
  const set = (degrees: number) => {
    let radians = ((degrees / 180) * Math.PI) % (Math.PI * 2);
    if (radians < -Math.PI) radians += Math.PI * 2;
    else if (radians >= Math.PI) radians -= Math.PI * 2;
    onChange(Math.floor((radians / Math.PI) * 180));
  };
  const move = (event: React.PointerEvent) => {
    const r = circle.current!.getBoundingClientRect(),
      radians = Math.atan2(
        event.clientY - r.top - r.height / 2,
        event.clientX - r.left - r.width / 2,
      );
    onChange(Math.floor((radians / Math.PI) * 180));
  };
  const radians = (value / 180) * Math.PI;
  return (
    <label className="chart-control-angle">
      <span>{label}</span>
      <span className="chart-control-angle-row">
        <span className="chart-control-angle-field">
          <div
            ref={circle}
            className="chart-control-angle-circle"
            onPointerDown={(event) => {
              event.preventDefault();
              dragging.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              move(event);
            }}
            onPointerMove={(event) => {
              if (dragging.current) move(event);
            }}
            onPointerUp={() => {
              dragging.current = false;
            }}
            onPointerCancel={() => {
              dragging.current = false;
            }}
          >
            <div
              style={{
                left: 12 + Math.cos(radians) * 8,
                top: 12 + Math.sin(radians) * 8,
              }}
            />
          </div>
        </span>
        <input
          ref={input}
          aria-label={label}
          type="number"
          min={0}
          max={360}
          step="any"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            const degrees = event.target.validity.valid
              ? Number.parseFloat(event.target.value) || 0
              : 0;
            set(degrees > 180 ? degrees - 360 : degrees);
          }}
          onBlur={(event) => {
            const value = Number.parseFloat(event.target.value);
            setDraft(Number.isNaN(value) ? "" : String(value));
          }}
        />
      </span>
    </label>
  );
}
export function ControlSelect({
  label,
  value,
  choices,
  onChange,
  disabled = false,
  hideLabel = false,
  icon = "small-down",
  pickerGap = 6,
}: {
  label: string;
  value: string;
  choices: ControlChoice[];
  onChange: (value: string) => void;
  disabled?: boolean;
  hideLabel?: boolean;
  icon?: string;
  pickerGap?: number;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    contentRef = useCallback((element: HTMLDivElement | null) => {
      if (element && trigger.current)
        inheritTableTheme(element, trigger.current);
    }, []),
    list = choices.map((choice) =>
      typeof choice === "string" ? { value: choice, label: choice } : choice,
    ),
    current = list.find((choice) => choice.value === value);
  if (!current && value) list.push({ value, label: value });
  return (
    <label className="chart-control-field">
      {!hideLabel && <span>{label}</span>}
      <Select.Root value={value} onValueChange={onChange} disabled={disabled}>
        <Select.Trigger
          ref={trigger}
          className="chart-control-select"
          aria-label={label}
        >
          <Select.Value>{current?.label ?? value}</Select.Value>
          <Select.Icon>
            <Arrow name={icon} />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            className="chart-control-select-menu"
            position="popper"
            sideOffset={pickerGap}
            align="start"
            ref={contentRef}
          >
            <Select.Viewport>
              {list
                .filter((choice) => choice.value !== "")
                .map((choice) => (
                  <Select.Item
                    key={choice.value}
                    value={choice.value}
                    className="chart-control-select-option"
                  >
                    <Select.ItemText>{choice.label}</Select.ItemText>
                  </Select.Item>
                ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </label>
  );
}
export function ControlColor({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    contentRef = useCallback((element: HTMLDivElement | null) => {
      if (element && trigger.current)
        inheritTableTheme(element, trigger.current);
    }, []),
    [open, setOpen] = useState(false),
    [position, setPosition] = useState({ left: 0, top: 0 });
  const setVisible = (visible: boolean) => {
    if (visible && trigger.current) {
      const rect = trigger.current.getBoundingClientRect();
      setPosition({
        left: Math.max(0, rect.right - 190),
        top: Math.max(0, rect.top - 250 - 6),
      });
    }
    setOpen(visible);
  };
  return (
    <div className="chart-control-field">
      <span>{label}</span>
      <Dialog.Root open={open} onOpenChange={setVisible}>
        <Dialog.Trigger asChild>
          <button
            ref={trigger}
            type="button"
            className="chart-control-color"
            aria-label={label}
            disabled={disabled}
          >
            <span style={{ backgroundColor: value || "transparent" }} />
            <span>{chartColorHex(value)}</span>
            <Arrow />
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="chart-control-color-overlay" />
          <Dialog.Content
            aria-describedby={undefined}
            className="chart-control-color-popup"
            style={position}
            ref={contentRef}
          >
            <Dialog.Title className="sr-only">Color Picker</Dialog.Title>
            <div className="chart-color-content">
              <ChartColorPanel
                value={value}
                onChange={onChange}
                onClose={() => setOpen(false)}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
