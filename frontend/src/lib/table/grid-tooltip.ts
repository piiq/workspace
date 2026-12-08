import { inheritTableTheme } from "./theme";

let lastHidden = 0;
// AG Grid's MIT TooltipComponent markup and TooltipStateManager hover timings.
export function menuTooltip(
  target: HTMLElement,
  value: string,
  source: HTMLElement,
  signal: AbortSignal,
  options?: { location?: "menu" | "header"; shouldShow?: () => boolean },
) {
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let layer: HTMLElement | undefined;
  let removeTheme: () => void = () => {};
  let pointer = { x: 0, y: 0 };
  const remove = () => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (layer) {
      layer.remove();
      layer = undefined;
      removeTheme();
      lastHidden = Date.now();
    }
  };
  const hide = () => {
    clearTimeout(showTimer);
    if (!layer) return;
    layer.querySelector(".table-tooltip")!.classList.add("table-tooltip-hiding");
    lastHidden = Date.now();
    hideTimer = setTimeout(remove, 1000);
  };
  const show = () => {
    remove();
    layer = document.createElement("div");
    layer.className = "openbb-grid-tooltip-layer";
    const tooltip = document.createElement("div");
    tooltip.className = `table-tooltip table-${options?.location ?? "menu"}-tooltip table-tooltip-animate`;
    tooltip.textContent = value;
    tooltip.setAttribute("role", "tooltip");
    tooltip.setAttribute("aria-label", "Tooltip");
    layer.append(tooltip);
    document.body.append(layer);
    removeTheme = inheritTableTheme(layer, source);
    const bounds = source.getBoundingClientRect();
    const width = Math.ceil(tooltip.getBoundingClientRect().width);
    const height = Math.ceil(tooltip.getBoundingClientRect().height);
    tooltip.style.left = `${bounds.left + Math.min(Math.max(pointer.x - bounds.left, 0), Math.abs(source.clientWidth - width))}px`;
    tooltip.style.top = `${bounds.top + Math.min(Math.max(pointer.y - bounds.top + 18, 0), Math.abs(source.clientHeight - height))}px`;
    hideTimer = setTimeout(hide, 10000);
  };
  target.addEventListener(
    "pointerenter",
    (event) => {
      if (options?.shouldShow && !options.shouldShow()) return;
      pointer = { x: event.clientX, y: event.clientY };
      clearTimeout(showTimer);
      showTimer = setTimeout(show, Date.now() - lastHidden < 1000 ? 200 : 1000);
    },
    { signal },
  );
  target.addEventListener(
    "pointermove",
    (event) => (pointer = { x: event.clientX, y: event.clientY }),
    { signal },
  );
  target.addEventListener("pointerleave", hide, { signal });
  target.addEventListener("pointerdown", remove, { signal });
  target.addEventListener("keydown", remove, { signal });
  signal.addEventListener("abort", remove, { once: true });
}
