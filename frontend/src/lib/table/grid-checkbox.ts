export function mountGridCheckbox(
  host: HTMLElement,
  value: unknown,
  disabled: boolean,
  change: (value: boolean) => void,
) {
  const wrapper = document.createElement("div");
  const control = document.createElement("div");
  const input = document.createElement("input");
  wrapper.className = "table-checkbox-cell";
  wrapper.setAttribute("role", "presentation");
  control.className = "table-checkbox-input-wrapper";
  control.setAttribute("role", "presentation");
  input.type = "checkbox";
  input.className = "table-checkbox-input";
  input.tabIndex = -1;
  input.setAttribute("aria-live", "polite");
  control.append(input);
  wrapper.append(control);
  host.append(wrapper);
  const update = (
    next: unknown,
    locked: boolean,
    onChange: (value: boolean) => void,
  ) => {
    value = next;
    disabled = locked;
    change = onChange;
    input.checked = !!next;
    input.indeterminate = next == null;
    input.disabled = locked;
    control.classList.toggle("table-checked", next != null && !!next);
    control.classList.toggle("table-indeterminate", next == null);
    control.classList.toggle("table-disabled", locked);
    const state = next == null ? "Indeterminate" : next ? "Checked" : "Unchecked";
    input.setAttribute(
      "aria-label",
      locked ? state : `Press SPACE to toggle cell value (${state})`,
    );
  };
  input.onclick = (event) => event.stopPropagation();
  input.ondblclick = (event) => event.stopPropagation();
  input.onchange = () => {
    if (!disabled) change(input.checked);
  };
  update(value, disabled, change);
  return {
    update,
    dispose() {
      wrapper.remove();
    },
  };
}
