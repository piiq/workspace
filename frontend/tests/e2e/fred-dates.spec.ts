import { expect, test } from "@playwright/test";
import { connectPluginBackend } from "./fixtures/pluginBackend";

test("FRED full-text and release search schemas render across parameter changes and reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { plugin, url } = await connectPluginBackend(page, { plugin: false });
  const series = [
    {
      series_id: "JCXFECTH",
      title: "Core PCE inflation projection",
      observation_start: "2026-01-01",
      observation_end: "2029-01-01",
      last_updated: "2026-09-16T14:09:27-05:00",
      realtime_start: "2026-12-07",
      realtime_end: "9999-12-31",
    },
  ];
  const releases = [
    {
      release_id: "1",
      name: "Small Business Credit Survey",
      realtime_start: "2026-12-06",
      realtime_end: "2026-12-06",
      notes: null,
      press_release: true,
    },
  ];
  await page.route(`${url}/prices**`, async (route) => {
    const symbol = new URL(route.request().url()).searchParams.get("symbol");
    await route.fulfill({
      json: symbol === "GOOG" ? releases : series,
    });
  });
  const symbol = plugin.getByRole("textbox", {
    name: "Ticker symbol",
    exact: true,
  });
  await symbol.fill("MSFT");
  await symbol.press("Enter");
  await expect(
    plugin.getByRole("gridcell", { name: "JCXFECTH", exact: true }),
  ).toBeVisible();
  await expect(
    plugin.getByText("Abort(): Could not coerce to date", { exact: true }),
  ).toHaveCount(0);
  await symbol.fill("GOOG");
  await symbol.press("Enter");
  await expect(
    plugin.getByRole("gridcell", {
      name: "Small Business Credit Survey",
      exact: true,
    }),
  ).toBeVisible();
  await symbol.fill("MSFT");
  await symbol.press("Enter");
  await expect(
    plugin.getByRole("gridcell", { name: "JCXFECTH", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    plugin.getByRole("gridcell", { name: "JCXFECTH", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
