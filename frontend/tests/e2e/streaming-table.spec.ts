import { expect, test, type WebSocketRoute } from "@playwright/test";
import { connectPluginBackend } from "./fixtures/pluginBackend";
import { waitForWorkspace } from "./helpers";

for (const rowIds of [true, false]) {
  test(`streaming tables ${rowIds ? "update matching IDs" : "append rows"} and release subscriptions`, async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const sockets: WebSocketRoute[] = [];
    const messages: { type: string; params: { symbol?: string } }[] = [];
    let closed = 0;
    await page.routeWebSocket(
      "ws://workspace-plugin.test/**/stream",
      (socket) => {
        sockets.push(socket);
        socket.onMessage((message) =>
          messages.push(JSON.parse(String(message))),
        );
        socket.onClose(() => {
          closed++;
        });
      },
    );
    const fixture = await connectPluginBackend(page, {
      plugin: false,
      live: true,
      liveRowIds: rowIds,
    });
    const widget = fixture.plugin;
    await expect(
      widget.getByRole("gridcell", { name: "AAPL", exact: true }),
    ).toBeVisible();
    await expect.poll(() => sockets.length).toBe(1);
    await expect
      .poll(() => messages.at(-1))
      .toMatchObject({ type: "params", params: { symbol: "AAPL" } });
    const originalCell = await widget
      .getByRole("gridcell", { name: "AAPL", exact: true })
      .elementHandle();
    sockets[0].send(
      JSON.stringify([
        { symbol: "AAPL", price: 456, frozen: 999 },
        { symbol: "NVDA", price: 789, frozen: 999 },
      ]),
    );
    await expect(
      widget.getByRole("gridcell", { name: "456", exact: true }),
    ).toBeVisible();
    if (rowIds) {
      await expect(
        widget.getByRole("gridcell", { name: "NVDA", exact: true }),
      ).toHaveCount(0);
      await expect(
        widget.getByRole("gridcell", { name: "100", exact: true }),
      ).toBeVisible();
      expect(await originalCell!.evaluate((cell) => cell.isConnected)).toBe(
        true,
      );
    } else {
      await expect(
        widget.getByRole("gridcell", { name: "NVDA", exact: true }),
      ).toBeVisible();
      await expect(widget.getByRole("row")).toHaveCount(4);
    }
    const widgetId = await widget.getAttribute("id");
    await expect
      .poll(() =>
        page.evaluate(async (id) => {
          const source = "/src/lib/widgetData.ts";
          const exported = await (await import(source)).exportWidgetData(id);
          return exported?.data?.some(
            (row) => row.symbol === "AAPL" && row.price === 456,
          );
        }, widgetId!),
      )
      .toBe(true);
    const symbol = widget.getByRole("textbox", {
      name: "Ticker symbol",
      exact: true,
    });
    await symbol.fill("MSFT");
    await symbol.press("Enter");
    await expect
      .poll(() => messages.at(-1))
      .toMatchObject({ type: "params", params: { symbol: "MSFT" } });
    await expect(
      widget.getByRole("gridcell", { name: "MSFT", exact: true }),
    ).toBeVisible();
    await page.goto("/app/widgets");
    await waitForWorkspace(page);
    await expect.poll(() => closed).toBe(1);
    expect(pageErrors).toEqual([]);
  });
}

test("streaming updates can bring an initially filtered-out row back into view", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let socket!: WebSocketRoute;
  await page.routeWebSocket("ws://workspace-plugin.test/**/stream", (route) => {
    socket = route;
  });
  const { plugin: widget } = await connectPluginBackend(page, {
    plugin: false,
    live: true,
    liveRowIds: true,
  });
  await expect(
    widget.getByRole("gridcell", { name: "AAPL", exact: true }),
  ).toBeVisible();
  await expect.poll(() => !!socket).toBe(true);
  const price = widget.getByRole("columnheader", {
    name: "Price",
    exact: true,
  });
  await price.hover();
  await price
    .getByRole("button", { name: "Price column menu", exact: true })
    .click();
  await page.getByRole("tab", { name: "filter", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Filtering operator", exact: true })
    .first()
    .click();
  await page
    .getByRole("listbox", { name: "Filtering operator options", exact: true })
    .getByRole("option", { name: "Greater than", exact: true })
    .click();
  await page
    .getByRole("spinbutton", { name: "Filter Value", exact: true })
    .first()
    .fill("200");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(
    widget.getByRole("gridcell", { name: "AAPL", exact: true }),
  ).toHaveCount(0);
  socket.send(JSON.stringify({ symbol: "AAPL", price: 456, frozen: 999 }));
  await expect(
    widget.getByRole("gridcell", { name: "AAPL", exact: true }),
  ).toBeVisible();
  await expect(
    widget.getByRole("gridcell", { name: "456", exact: true }),
  ).toBeVisible();
  await expect(
    widget.getByRole("gridcell", { name: "100", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
