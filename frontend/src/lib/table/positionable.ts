export function makePositionable(
  element: HTMLElement,
  handle: HTMLElement,
  { minWidth = 250, minHeight = 150 }: { minWidth?: number; minHeight?: number } = {},
) {
  const controller = new AbortController();
  const edges: HTMLElement[] = [];
  let active: AbortController | undefined;
  const begin = (event: PointerEvent, edge = "move") => {
    if (
      event.button !== 0 ||
      (edge === "move" && (event.target as Element).closest("button,input,select"))
    )
      return;
    event.preventDefault();
    const initial = element.getBoundingClientRect();
    const x = event.clientX;
    const y = event.clientY;
    active?.abort();
    active = new AbortController();
    const move = (next: PointerEvent) => {
      const dx = next.clientX - x;
      const dy = next.clientY - y;
      let left = initial.left;
      let top = initial.top;
      let width = initial.width;
      let height = initial.height;
      if (edge === "move") {
        left = Math.max(0, Math.min(innerWidth - width, left + dx));
        top = Math.max(0, Math.min(innerHeight - 32, top + dy));
      } else {
        if (edge.includes("e")) width = Math.max(minWidth, width + dx);
        if (edge.includes("s")) height = Math.max(minHeight, height + dy);
        if (edge.includes("w")) {
          width = Math.max(minWidth, width - dx);
          left = initial.right - width;
        }
        if (edge.includes("n")) {
          height = Math.max(minHeight, height - dy);
          top = initial.bottom - height;
        }
      }
      Object.assign(element.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        margin: "0",
      });
    };
    document.addEventListener("pointermove", move, { signal: active.signal });
    document.addEventListener("pointerup", () => active?.abort(), {
      once: true,
      signal: active.signal,
    });
  };
  handle.style.cursor = "move";
  handle.addEventListener("pointerdown", (event) => begin(event), {
    signal: controller.signal,
  });
  for (const edge of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
    const grip = document.createElement("div");
    grip.className = `table-dialog-resize table-dialog-resize-${edge}`;
    grip.style.cssText = `position:absolute;z-index:10;${edge.includes("n") ? "top:-4px;" : edge.includes("s") ? "bottom:-4px;" : "top:4px;bottom:4px;"}${edge.includes("w") ? "left:-4px;" : edge.includes("e") ? "right:-4px;" : "left:4px;right:4px;"}${/[ew]/.test(edge) ? "width:8px;" : ""}${/[ns]/.test(edge) ? "height:8px;" : ""}cursor:${edge}-resize`;
    grip.addEventListener("pointerdown", (event) => begin(event, edge), {
      signal: controller.signal,
    });
    element.append(grip);
    edges.push(grip);
  }
  return () => {
    active?.abort();
    controller.abort();
    for (const edge of edges) edge.remove();
  };
}
