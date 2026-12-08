import type { State } from "./engine";
import { startGridDragGhost, type GridDragIcon } from "./grid-drag-ghost";

export type GridDragPoint = {
  event: PointerEvent;
  target: Element | null;
  transfer: DataTransfer;
  accepted: boolean;
  setIcon?: (icon: GridDragIcon, shake?: boolean) => void;
};
type Options = {
  scope: HTMLElement;
  label: string;
  fields: string[];
  zone?: string;
  start?: () => void;
  move?: (
    point: GridDragPoint,
  ) => GridDragIcon | { icon: GridDragIcon; shake?: boolean } | void;
  drop?: (point: GridDragPoint) => boolean | void;
  cancel?: () => void;
  end?: () => void;
};

function hit(x: number, y: number) {
  let target: Element | null = document.elementFromPoint(x, y);
  while (target?.shadowRoot) {
    const child = target.shadowRoot.elementFromPoint(x, y);
    if (!child || child === target) break;
    target = child;
  }
  return target;
}
function dragEvent(
  type: string,
  event: PointerEvent,
  transfer: DataTransfer,
  relatedTarget: Element | null = null,
) {
  return new DragEvent(type, {
    bubbles: true,
    composed: true,
    cancelable: true,
    clientX: event.clientX,
    clientY: event.clientY,
    dataTransfer: transfer,
    relatedTarget,
  });
}

/** Use the native 4px activation distance and a theme-aware drag image. Existing
 * drop zones receive ordinary DragEvents, including zones inside source shadows. */
export function bindGridDrag(handle: HTMLElement, options: Options) {
  handle.addEventListener("pointerdown", (down) => {
    if (
      down.button !== 0 ||
      (down.target as Element).closest("input,button,a,.column-resize")
    )
      return;
    let active = false,
      previous: Element | null = null,
      last = down,
      ghost: ReturnType<typeof startGridDragGhost> | undefined;
    const controller = new AbortController(),
      signal = controller.signal,
      transfer = new DataTransfer();
    transfer.setData("text/plain", options.fields[0] ?? "");
    transfer.setData(
      "application/x-openbb-columns",
      JSON.stringify(options.fields),
    );
    transfer.setData("application/x-openbb-zone", options.zone ?? "column");
    const dispatch = (
      type: string,
      target: Element | null,
      event: PointerEvent,
      related: Element | null = null,
    ) => {
      const notification = dragEvent(type, event, transfer, related);
      target?.dispatchEvent(notification);
      return notification.defaultPrevented;
    };
    const finish = (cancelled: boolean) => {
      controller.abort();
      if (!active) return;
      dispatch("dragleave", previous, last);
      ghost?.destroy();
      document.documentElement.style.removeProperty("user-select");
      if (cancelled) options.cancel?.();
      options.end?.();
      const block = (event: Event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      document.addEventListener("click", block, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", block, true), 300);
    };
    const move = (event: PointerEvent) => {
      last = event;
      if (
        !active &&
        Math.max(
          Math.abs(event.clientX - down.clientX),
          Math.abs(event.clientY - down.clientY),
        ) <= 4
      )
        return;
      if (!active) {
        active = true;
        options.start?.();
        document.documentElement.style.userSelect = "none";
        ghost = startGridDragGhost(handle, options.label);
      }
      event.preventDefault();
      const target = hit(event.clientX, event.clientY);
      if (target !== previous) {
        dispatch("dragleave", previous, event, target);
        dispatch("dragenter", target, event, previous);
        previous = target;
      }
      const accepted = dispatch("dragover", target, event),
        icon = options.move?.({
          event,
          target,
          transfer,
          accepted,
          setIcon: (icon, shake) => ghost?.move(event, icon, shake),
        });
      ghost?.move(
        event,
        typeof icon === "object"
          ? icon.icon
          : ((icon || undefined) ?? (accepted ? "move" : "hide")),
        typeof icon === "object" ? icon.shake : false,
      );
    };
    document.addEventListener("pointermove", move, { signal, capture: true });
    document.addEventListener(
      "pointerup",
      (event) => {
        last = event;
        if (active) {
          const target = hit(event.clientX, event.clientY),
            accepted = dispatch("dragover", target, event);
          if (
            options.drop?.({ event, target, transfer, accepted }) !== true &&
            accepted
          )
            dispatch("drop", target, event);
        }
        finish(false);
      },
      { signal, capture: true },
    );
    document.addEventListener("pointercancel", () => finish(true), {
      signal,
      capture: true,
    });
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          finish(true);
        }
      },
      { signal, capture: true },
    );
    document.addEventListener("dragstart", (event) => event.preventDefault(), {
      signal,
      capture: true,
    });
  });
}

export function clearRoleDropPreview(list: HTMLElement) {
  for (const ghost of list.querySelectorAll(".native-role-preview"))
    ghost.remove();
  for (const element of list.querySelectorAll<HTMLElement>(
    "[data-drag-hidden]",
  )) {
    element.hidden = false;
    delete element.dataset.dragHidden;
  }
  delete list.dataset.dropIndex;
}

export function previewRoleDrop(
  list: HTMLElement,
  event: DragEvent,
  fields: string[],
  create: (field: string) => HTMLElement,
  horizontal = false,
) {
  clearRoleDropPreview(list);
  if (!fields.length) return;
  const pills = [
    ...list.querySelectorAll<HTMLElement>(
      ":scope>.native-column-pill,:scope>.native-row-group-pill",
    ),
  ];
  for (const element of list.querySelectorAll<HTMLElement>(
    ".native-drop-empty,.native-row-group-hint",
  )) {
    element.hidden = true;
    element.dataset.dragHidden = "true";
  }
  for (const pill of pills)
    if (fields.includes(pill.dataset.field ?? "")) {
      pill.hidden = true;
      pill.dataset.dragHidden = "true";
    }
  const remaining = pills.filter((pill) => !pill.hidden),
    coordinate = horizontal ? event.clientX : event.clientY,
    index = remaining.findIndex((pill) => {
      const box = pill.getBoundingClientRect();
      return (
        coordinate <
        (horizontal ? box.left + box.width / 2 : box.top + box.height / 2)
      );
    }),
    position = index < 0 ? remaining.length : index;
  list.dataset.dropIndex = String(position);
  for (const field of fields) {
    const ghost = create(field);
    ghost.classList.add("native-role-preview");
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.opacity = ".5";
    ghost.style.pointerEvents = "none";
    list.insertBefore(ghost, remaining[position] ?? null);
  }
}

export function dragColumnVisibility(
  state: State,
  fields: string[],
  visible: boolean,
  source: HTMLElement,
) {
  state.hidden = state.hidden.filter((field) => !fields.includes(field));
  if (!visible) state.hidden.push(...fields);
  if (!state.pivotMode)
    for (const field of fields) {
      const input = (
        source.closest(".grid-frame") ?? source.closest(".native-columns-panel")
      )?.querySelector<HTMLInputElement>(
        `[data-column-field="${CSS.escape(field)}"] input`,
      );
      if (input) input.checked = visible;
    }
  document.dispatchEvent(
    new CustomEvent("openbb-grid-drag-visibility", { detail: state }),
  );
}
