import { useContext, useState } from "react";
import { createRoot } from "react-dom/client";
import { ParametersDialog } from "../../src/components/ParametersDialogDraggableCard";
import { WidgetContext } from "../../src/components/Widget.context";
import { Checkbox } from "../../src/components/ds/atoms/Checkbox";
import type { WidgetT } from "../../src/components/types";
import "../../src/index.css";

document.documentElement.classList.toggle(
  "dark",
  !new URLSearchParams(location.search).has("light"),
);
function Controls() {
  const defaults = useContext(WidgetContext),
    [open, setOpen] = useState(true),
    [checked, setChecked] = useState(false),
    [widget, setWidget] = useState({
      id: "controls",
      widgetId: "controls",
      name: "Parameters",
      type: "table",
      connectionType: "widgetMetadata",
      innerTab: "",
      storage: {},
      params: [
        { paramName: "symbol", label: "Symbol", type: "text" },
        { paramName: "sector", label: "Sector", type: "text" },
        { paramName: "date", label: "As of", type: "date" },
      ],
    } as unknown as WidgetT);
  return (
    <WidgetContext.Provider
      value={{
        ...defaults,
        widget,
        updateWidget: (update) =>
          setWidget((previous) =>
            typeof update === "function"
              ? update(previous)
              : { ...previous, ...update },
          ),
      }}
    >
      <button onClick={() => setOpen(true)}>Parameters</button>
      <div
        data-control="checkbox"
        className="body-xs-regular text-general-label"
      >
        <Checkbox
          checked={checked}
          onCheckedChange={(value) => setChecked(value === true)}
          label="Checkbox"
        />
      </div>
      {open && <ParametersDialog open={true} setOpen={setOpen} />}
      <output data-control="saved">{JSON.stringify(widget.params)}</output>
    </WidgetContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<Controls />);
