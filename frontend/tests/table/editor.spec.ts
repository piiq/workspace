import { expect, test } from "@playwright/test";

test("Monaco uses language workers for JSON and JavaScript diagnostics", async ({
  page,
}) => {
  await page.goto("/tests/table/editor.html");
  await page.waitForFunction(() => window["monaco"] && window["editor"]);
  for (const [language, invalid, valid] of [
    ["json", '{"price": }', '{"price": 42}'],
    ["javascript", "const value = ;", "const value = 42;"],
  ]) {
    await page.evaluate(
      ({ language, invalid }) => {
        const model = window["monaco"].editor.createModel(invalid, language);
        window["editor"].setModel(model);
      },
      { language, invalid },
    );
    const errorCount = () =>
      page.evaluate(() => {
        const monaco = window["monaco"],
          model = window["editor"].getModel();
        return monaco.editor
          .getModelMarkers({ resource: model.uri })
          .filter((marker) => marker.severity === monaco.MarkerSeverity.Error)
          .length;
      });
    await expect.poll(errorCount, { timeout: 15000 }).toBeGreaterThan(0);
    await page.evaluate((valid) => window["editor"].setValue(valid), valid);
    await expect.poll(errorCount).toBe(0);
    await page.evaluate(() => {
      const editor = window["editor"],
        model = editor.getModel();
      editor.setModel(null);
      model.dispose();
    });
  }
});

for (const [language, value] of [
  ["css", "a{color:red}"],
  ["html", "<div><p>Hello</p></div>"],
])
  test(`Monaco formats ${language} through its language worker`, async ({
    page,
  }) => {
    await page.goto("/tests/table/editor.html");
    await page.waitForFunction(() => window["monaco"] && window["editor"]);
    await page.evaluate(
      ({ language, value }) => {
        const model = window["monaco"].editor.createModel(value, language);
        window["editor"].setModel(model);
      },
      { language, value },
    );
    await expect
      .poll(async () => {
        await page.evaluate(() =>
          window["editor"].getAction("editor.action.formatDocument").run(),
        );
        return page.evaluate(() => window["editor"].getValue());
      })
      .toContain("\n");
  });
