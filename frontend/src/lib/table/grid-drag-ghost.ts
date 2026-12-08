import "./grid-drag-ghost.css";
import { inheritTableTheme } from "./theme";

export type GridDragIcon =
  | "move"
  | "hide"
  | "pinned"
  | "left"
  | "right"
  | "group"
  | "aggregate"
  | "pivot"
  | "notAllowed";
const icons: Record<GridDragIcon, string> = {
  move: "arrows",
  hide: "eye-slash",
  pinned: "pin",
  left: "left",
  right: "right",
  group: "group",
  aggregate: "aggregation",
  pivot: "pivot",
  notAllowed: "not-allowed",
};

/** MIT AG Grid drag image markup and mouse anchoring, without a grid row model. */
export function startGridDragGhost(source: HTMLElement, label: string) {
  const wrapper = document.createElement("div");
  wrapper.className = "native-grid-drag-image";
  const ghost = document.createElement("div");
  ghost.className = "table-dnd-ghost table-unselectable";
  const icon = document.createElement("span");
  icon.className = "table-dnd-ghost-icon";
  const iconShape = document.createElement("span");
  iconShape.setAttribute("role", "presentation");
  iconShape.setAttribute("unselectable", "on");
  icon.append(iconShape);
  const text = document.createElement("div");
  text.className = "table-dnd-ghost-label";
  text.textContent = label;
  ghost.append(icon, text);
  wrapper.append(ghost);
  document.body.append(wrapper);
  const removeTheme = inheritTableTheme(wrapper, source);
  return {
    move(
      event: Pick<MouseEvent, "clientX" | "clientY">,
      name: GridDragIcon = "move",
      shake = false,
    ) {
      iconShape.className = `table-icon table-icon-${icons[name]}`;
      icon.classList.toggle("table-shake-left-to-right", shake);
      const bounds = wrapper.offsetParent?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
      };
      const width = document.documentElement.clientWidth - 2,
        height = document.documentElement.clientHeight - 2;
      const left = Math.max(
        0,
        Math.min(
          event.clientX - bounds.left - 10,
          width + window.scrollX - wrapper.clientWidth,
        ),
      );
      const top = Math.max(
        0,
        Math.min(
          event.clientY -
            bounds.top -
            wrapper.getBoundingClientRect().height / 2,
          height + window.scrollY - wrapper.clientHeight,
        ),
      );
      wrapper.style.left = `${left}px`;
      wrapper.style.top = `${top}px`;
    },
    destroy() {
      removeTheme();
      wrapper.remove();
    },
  };
}
