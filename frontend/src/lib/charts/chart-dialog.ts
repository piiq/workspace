import { gridIcon } from "../table/grid-icons";
import {
  applyTableTheme,
  defaultTheme,
  inheritTableTheme,
  type TableTheme,
} from "../table/theme";
import "./chart-dialog.css";

type Rectangle = { x: number; y: number; width: number; height: number };
export function createChartDialog(
  title: string,
  close: () => void,
  source?: HTMLElement,
  theme?: TableTheme,
) {
  const element = document.createElement("div"),
    previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined;
  element.className = "workspace-chart-dialog";
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", title);
  element.tabIndex = -1;
  element.innerHTML = `<header><span></span><div class="chart-dialog-title-buttons"><button type="button" aria-label="Maximize" data-maximize>${gridIcon("maximize")}</button><button type="button" aria-label="Close" data-close>${gridIcon("cross")}</button></div></header><div class="chart-dialog-content"></div>`;
  element.querySelector("header>span")!.textContent = title;
  const removeTheme = theme
      ? applyTableTheme(element, theme)
      : source
        ? inheritTableTheme(element, source)
        : applyTableTheme(
            element,
            defaultTheme(
              document.documentElement.classList.contains("dark")
                ? "dark"
                : "light",
            ),
          ),
    header = element.querySelector("header")!,
    content = element.querySelector<HTMLElement>(".chart-dialog-content")!,
    maximize = element.querySelector<HTMLButtonElement>("[data-maximize]")!;
  let width = 850,
    height = 470;
  if (width > innerWidth * 0.75 || height > innerHeight * 0.75) {
    width = Math.min(width, innerWidth * 0.75);
    height = Math.round(width * 0.553);
    if (height > innerHeight * 0.75) {
      height = innerHeight * 0.75;
      width = Math.min(width, Math.round(height / 0.553));
    }
  }
  let rectangle: Rectangle = {
      x: Math.max(0, Math.floor((document.body.clientWidth - width) / 2)),
      y: Math.max(0, Math.floor((document.body.clientHeight - height) / 2)),
      width,
      height,
    },
    restore: Rectangle | undefined,
    drag:
      | {
          edge: string;
          x: number;
          y: number;
          rect: Rectangle;
          started?: boolean;
        }
      | undefined;
  const paint = () =>
      Object.assign(element.style, {
        left: `${rectangle.x}px`,
        top: `${rectangle.y}px`,
        width: `${rectangle.width}px`,
        height: `${rectangle.height}px`,
      }),
    toggleMaximize = () => {
      if (restore) {
        rectangle = restore;
        restore = undefined;
      } else {
        restore = { ...rectangle };
        rectangle = {
          x: 0,
          y: 0,
          width: document.body.clientWidth,
          height: document.body.clientHeight,
        };
      }
      maximize.setAttribute("aria-label", restore ? "Restore" : "Maximize");
      maximize.innerHTML = gridIcon(restore ? "minimize" : "maximize");
      paint();
    },
    start = (event: PointerEvent, edge: string) => {
      if (
        event.button !== 0 ||
        (edge === "move" && (event.target as Element).closest("button"))
      )
        return;
      event.preventDefault();
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
      drag = {
        edge,
        x: event.clientX,
        y: event.clientY,
        rect: { ...rectangle },
      };
    },
    move = (event: PointerEvent) => {
      if (!drag) return;
      const dx = event.clientX - drag.x,
        dy = event.clientY - drag.y,
        r = { ...drag.rect };
      if (!drag.started && Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return;
      drag.started = true;
      const maxWidth = document.body.clientWidth,
        maxHeight = document.body.clientHeight;
      if (drag.edge === "move") {
        r.x = Math.max(0, Math.min(maxWidth - r.width, r.x + dx));
        r.y = Math.max(0, Math.min(maxHeight - r.height, r.y + dy));
      } else {
        if (drag.edge.includes("e"))
          r.width = Math.max(250, Math.min(maxWidth - r.x, r.width + dx));
        if (drag.edge.includes("s"))
          r.height = Math.max(250, Math.min(maxHeight - r.y, r.height + dy));
        if (drag.edge.includes("w")) {
          const x = Math.max(0, Math.min(r.x + r.width - 250, r.x + dx));
          r.width += r.x - x;
          r.x = x;
        }
        if (drag.edge.includes("n")) {
          const y = Math.max(0, Math.min(r.y + r.height - 250, r.y + dy));
          r.height += r.y - y;
          r.y = y;
        }
        restore = undefined;
        maximize.setAttribute("aria-label", "Maximize");
        maximize.innerHTML = gridIcon("maximize");
      }
      rectangle = r;
      paint();
    };
  for (const edge of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
    const handle = document.createElement("div");
    handle.className = `chart-dialog-resize resize-${edge}`;
    handle.dataset.edge = edge;
    handle.addEventListener("pointerdown", (event) => start(event, edge));
    element.append(handle);
  }
  header.addEventListener("pointerdown", (event) => start(event, "move"));
  header.addEventListener("dblclick", (event) => {
    if (!(event.target as Element).closest("button")) toggleMaximize();
  });
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", () => {
    drag = undefined;
  });
  maximize.onclick = toggleMaximize;
  element.querySelector<HTMLButtonElement>("[data-close]")!.onclick = close;
  const keyboard = (event: KeyboardEvent) => {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      element.isConnected
    ) {
      event.preventDefault();
      close();
    }
  };
  document.addEventListener("keydown", keyboard);
  paint();
  document.body.append(element);
  return {
    element,
    content,
    dispose() {
      document.removeEventListener("keydown", keyboard);
      removeTheme();
      element.remove();
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    },
  };
}
