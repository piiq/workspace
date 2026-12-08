import { mountColumnsPanel } from "./columns-panel";
import type { DataEngine, State } from "./engine";
import { makePositionable } from "./positionable";
import { inheritTableTheme } from "./theme";
export function columnChooser(host: {
  el: HTMLElement;
  engine: DataEngine;
  state: State;
  actions: { change: () => Promise<void> };
}) {
  const previous = document.activeElement as HTMLElement | null;
  const dialog = document.createElement("dialog");
  dialog.className = "native-column-chooser table-ltr";
  dialog.setAttribute("aria-label", "Choose Columns");
  dialog.innerHTML =
    '<header class="native-column-chooser-title"><span>Choose Columns</span><button type="button" aria-label="Close">×</button></header><div class="native-column-chooser-content"></div>';
  document.body.append(dialog);
  const removeTheme = inheritTableTheme(dialog, host.el);
  const bounds = host.el.getBoundingClientRect();
  Object.assign(dialog.style, {
    position: "fixed",
    margin: "0",
    left: `${Math.max(0, bounds.left + (bounds.width - 300) / 2)}px`,
    top: `${Math.max(0, bounds.top + (bounds.height - 300) / 2)}px`,
  });
  mountColumnsPanel(
    dialog.querySelector(".native-column-chooser-content")!,
    host.engine,
    host.state,
    { changed: host.actions.change, popup: true },
  );
  const removePosition = makePositionable(dialog, dialog.querySelector("header")!, {
    minWidth: 250,
    minHeight: 250,
  });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    removePosition();
    removeTheme();
    dialog.close();
    dialog.remove();
    previous?.focus({ preventScroll: true });
  };
  dialog.querySelector("button")!.onclick = close;
  dialog.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  dialog.show();
  dialog.querySelector<HTMLInputElement>("input")?.focus();
  return { element: dialog, close };
}
