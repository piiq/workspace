import { expect, it } from "vitest";
import { serializeScene, type ChartScene, type Paint } from "~/lib/charts/scene";

function exportedScene(paint: Paint) {
  const scene: ChartScene = {
    width: 200,
    height: 120,
    plot: { x: 0, y: 0, width: 200, height: 120 },
    marks: [],
    nodes: [{ kind: "path", d: "M20,20h80v40h-80Z", paint }],
  };
  return new DOMParser().parseFromString(serializeScene(scene), "image/svg+xml");
}

it("exports fill shadows with their color, offset and blur without shadowing the stroke", () => {
  const svg = exportedScene({
    fill: "#abcdef",
    fillOpacity: 0.6,
    stroke: "#123456",
    strokeWidth: 3,
    strokeOpacity: 0.8,
    dash: [4, 2],
    dashOffset: 1,
    shadow: { color: "#10203080", blur: 8, x: -3, y: 5 },
  });
  const filter = svg.querySelector("filter")!;
  expect(filter.getAttribute("filterUnits")).toBe("userSpaceOnUse");
  expect(filter.getAttribute("width")).toBe("200");
  expect(filter.getAttribute("height")).toBe("120");
  const shadow = filter.querySelector("feDropShadow")!;
  expect(shadow.getAttribute("flood-color")).toBe("#10203080");
  expect(shadow.getAttribute("dx")).toBe("-3");
  expect(shadow.getAttribute("dy")).toBe("5");
  expect(shadow.getAttribute("stdDeviation")).toBe("4");
  const paths = [...svg.querySelectorAll("path")];
  expect(paths).toHaveLength(2);
  expect(paths[0].getAttribute("filter")).toBe(`url(#${filter.id})`);
  expect(paths[0].getAttribute("fill")).toBe("#abcdef");
  expect(paths[0].getAttribute("fill-opacity")).toBe("0.6");
  expect(paths[0].getAttribute("stroke")).toBe("none");
  expect(paths[1].getAttribute("filter")).toBeNull();
  expect(paths[1].getAttribute("fill")).toBe("none");
  expect(paths[1].getAttribute("stroke")).toBe("#123456");
  expect(paths[1].getAttribute("stroke-width")).toBe("3");
  expect(paths[1].getAttribute("stroke-opacity")).toBe("0.8");
  expect(paths[1].getAttribute("stroke-dasharray")).toBe("4 2");
  expect(paths[1].getAttribute("stroke-dashoffset")).toBe("1");
});

it("does not add shadows to an unfilled path", () => {
  const svg = exportedScene({
    stroke: "#123456",
    strokeWidth: 3,
    shadow: { color: "black", blur: 8, x: 3, y: 5 },
  });
  expect(svg.querySelector("filter")).toBeNull();
  expect(svg.querySelectorAll("path")).toHaveLength(1);
});

it("escapes the shadow color as XML attribute content", () => {
  const color = 'red" data-extra="<&',
    svg = exportedScene({
      fill: "#abcdef",
      shadow: { color, blur: 0, x: 0, y: 0 },
    });
  expect(svg.querySelector("parsererror")).toBeNull();
  const shadow = svg.querySelector("feDropShadow")!;
  expect(shadow.getAttribute("flood-color")).toBe(color);
  expect(shadow.hasAttribute("data-extra")).toBe(false);
});
