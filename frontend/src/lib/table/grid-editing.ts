import type { DisplayColumn } from "./grid-model";

export function mountCellEditor(
  root: HTMLElement,
  element: HTMLElement,
  column: DisplayColumn,
  value: unknown,
  initial: string | undefined,
  events: {
    save: (value: unknown) => void | Promise<void>;
    finished: () => void | Promise<void>;
    error: (error: unknown) => void;
  },
) {
  const input = document.createElement("input");
  input.className = "native-cell-editor";
  input.setAttribute("aria-label", `Edit ${column.label || column.field}`);
  input.type = /float|integer/.test(column.type)
    ? "number"
    : column.type === "date" || column.type === "datetime"
      ? "date"
      : "text";
  if (input.type === "number") input.step = "any";
  input.value = initial ?? String(value ?? "");
  element.replaceChildren(input);
  element.classList.add("cell-editing");
  let ended = false;
  const finish = async (save: boolean) => {
    if (ended) return;
    ended = true;
    try {
      if (save) {
        const value =
          input.type === "number"
            ? input.value === ""
              ? null
              : Number(input.value)
            : input.type === "date"
              ? input.value || null
              : column.type === "boolean"
                ? input.value.toLowerCase() === "true"
                : input.value;
        await events.save(value);
      }
      element.classList.remove("cell-editing");
      await events.finished();
    } catch (error) {
      events.error(error);
    }
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter" || event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      const tab = event.key === "Tab";
      const shift = event.shiftKey;
      void finish(event.key !== "Escape").then(() => {
        if (tab)
          root.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Tab",
              shiftKey: shift,
              bubbles: true,
              cancelable: true,
            }),
          );
      });
    }
  };
  input.onblur = () => void finish(true);
  input.focus();
  if (input.type !== "date") input.select();
}
