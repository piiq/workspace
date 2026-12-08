import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { plotAxisHitBounds } from "~/lib/charts/axis-hit-bounds";
import { normalizeModel } from "~/lib/charts/model";

let context: CanvasRenderingContext2D;

beforeAll(() => {
  context = document.createElement("canvas").getContext("2d")!;
  vi.spyOn(context, "measureText");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
});

afterAll(() => vi.restoreAllMocks());

it.each([
  ["Revenue", "Revenue"],
  ["2 < 3", "2 < 3"],
  ["<b>Revenue <i>&amp; growth</i></b>", "Revenue & growth"],
  ["<b>Revenue <i>&amp; growth", "Revenue & growth"],
  ["<script>alert(1)</script><b>Revenue</b>", "Revenue"],
  ["<b>Revenue</b><script", "Revenue"],
  ["<<script>script>alert(1)</script><b>Revenue</b>", "<Revenue"],
])("measures the plain tick label for %s", (text, expected) => {
  const element = document.createElement("div");
  Object.assign(element, {
    _fullLayout: {
      xaxis: {
        _offset: 20,
        _length: 100,
        _vals: [{ x: 50, text }],
        l2p: (value: number) => value,
      },
      yaxis: { _offset: 20, _length: 100, _vals: [] },
    },
  });

  const bounds = plotAxisHitBounds(element, normalizeModel());

  expect(context.measureText).toHaveBeenLastCalledWith(expected);
  expect(bounds.x!.height).toBeGreaterThan(0);
});
