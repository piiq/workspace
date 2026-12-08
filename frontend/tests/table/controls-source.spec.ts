import { expect, test, type Locator } from "@playwright/test";
import { createRequire } from "node:module";
const { PNG } = createRequire(import.meta.url)(
  new URL(
    "../../node_modules/playwright-core/lib/utilsBundle.js",
    import.meta.url,
  ).pathname,
);

const sourceURL = process.env.WORKSPACE_REFERENCE_URL;
test.skip(
  !sourceURL,
  "Set WORKSPACE_REFERENCE_URL to the preserved original Workspace reference server for source comparisons.",
);
async function appearance(control: Locator) {
  return control.evaluate((element) => {
    const style = getComputedStyle(element),
      shape = getComputedStyle(element, "::after"),
      before = getComputedStyle(element, "::before"),
      bounds = element.getBoundingClientRect();
    return {
      outerWidth: bounds.width,
      outerHeight: bounds.height,
      width: style.width,
      height: style.height,
      border: style.border,
      borderRadius: style.borderRadius,
      background: style.backgroundColor,
      opacity: style.opacity,
      filter: style.filter,
      mask: shape.maskImage,
      shape: shape.backgroundColor,
      maskPosition: shape.maskPosition,
      maskRepeat: shape.maskRepeat,
      shapeBorder: shape.border,
      beforeContent: before.content,
    };
  });
}
for (const mode of ["dark", "light"] as const)
  for (const iconSet of [
    "iconSetAlpine",
    "iconSetQuartz",
    "iconSetMaterial",
  ] as const)
    test(`integrated ${mode} ${iconSet} pagination layout, icons, popup and keys match original Workspace`, async ({
      page,
      context,
    }, info) => {
      await page.goto("/tests/table/renderer.html");
      await page.waitForFunction(
        () => window["table"]?.engine?.total === 10000,
      );
      await page.evaluate(
        async ({ mode, iconSet }) => {
          const path = "/src/lib/table/theme.ts",
            { applyTableTheme, defaultTheme } = await import(path),
            theme = defaultTheme(mode);
          theme.iconSet = iconSet;
          applyTableTheme(document.querySelector(".perspective-table"), theme);
          const api = window["table"];
          api.setGridOption("pagination", true);
          api.setGridOption(
            "paginationPageSizeSelector",
            [100, 200, 500, 1000],
          );
          api.setGridOption("paginationPageSize", 100);
        },
        { mode, iconSet },
      );
      const source = await context.newPage();
      await source.goto(
        `${sourceURL}/tests/grid-pixel-reference.html?footer${mode === "light" ? "&light" : ""}`,
      );
      await source.waitForFunction(() => window["referenceGrid"]);
      await source.evaluate(async (iconSet) => {
        const path = "/node_modules/.vite/deps/ag-grid-community.js",
          components = await import(path),
          api = window["referenceGrid"];
        api.setGridOption(
          "theme",
          api
            .getGridOption("theme")
            .withPart(
              iconSet === "iconSetQuartz"
                ? components.iconSetQuartz()
                : components[iconSet],
            ),
        );
        api.setGridOption(
          "rowData",
          Array.from({ length: 10000 }, (_, id) => ({ id, active: true })),
        );
      }, iconSet);
      const metrics = (element: Locator) =>
        element.evaluate(async (el) => {
          getComputedStyle(el).backgroundColor;
          await Promise.all(
            el
              .getAnimations({ subtree: true })
              .map((animation) => animation.finished.catch(() => {})),
          );
          const s = getComputedStyle(el),
            r = el.getBoundingClientRect();
          return {
            width: r.width,
            height: r.height,
            padding: s.padding,
            gap: s.gap,
            font: s.font,
            color: s.color,
            background: s.backgroundColor,
            border: parseFloat(s.borderTopWidth) ? s.border : "0px",
            borderRadius: s.borderRadius,
          };
        });
      for (const [own, original] of [
        [".table-page-picker", ".ag-picker-field-wrapper"],
        [
          ".table-page-size > span:first-child",
          ".ag-paging-page-size .ag-label",
        ],
        [".table-page-navigation", ".ag-paging-page-summary-panel"],
      ]) {
        expect(await metrics(page.locator(own))).toEqual(
          await metrics(source.locator(`.ag-paging-panel ${original}`)),
        );
      }
      for (const name of ["first", "previous", "next", "last", "small-down"]) {
        const own = page.locator(`.table-pagination-icon-${name}`),
          original = source.locator(`.ag-paging-panel .ag-icon-${name}`);
        expect(
          (
            await own.screenshot({
              path: info.outputPath(`integrated-${name}.png`),
            })
          ).equals(
            await original.screenshot({
              path: info.outputPath(`original-${name}.png`),
            }),
          ),
        ).toBe(true);
      }
      const ownPicker = page.getByRole("combobox", {
          name: "Page Size",
          exact: true,
        }),
        sourcePicker = source.getByRole("combobox", {
          name: "Page Size",
          exact: true,
        });
      await ownPicker.click();
      await sourcePicker.click();
      expect(await metrics(page.getByRole("listbox"))).toEqual(
        await metrics(source.getByRole("listbox")),
      );
      expect(await metrics(page.getByRole("option").first())).toEqual(
        await metrics(source.getByRole("option").first()),
      );
      for (const target of [page, source]) {
        await target.keyboard.press("ArrowDown");
        await target.keyboard.press("Enter");
      }
      await expect
        .poll(() =>
          page.evaluate(() => window["table"].paginationGetPageSize()),
        )
        .toBe(200);
      await expect
        .poll(() =>
          source.evaluate(() =>
            window["referenceGrid"].paginationGetPageSize(),
          ),
        )
        .toBe(200);
      await expect(ownPicker).toContainText("200");
      await ownPicker.click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("listbox")).toHaveCount(0);
      await page
        .getByRole("button", { name: "Last Page", exact: true })
        .click();
      await expect
        .poll(() =>
          page.evaluate(() => window["table"].paginationGetCurrentPage()),
        )
        .toBe(49);
      await expect(
        page.getByRole("button", { name: "Next Page", exact: true }),
      ).toHaveAttribute("aria-disabled", "true");
      await source.close();
    });
for (const mode of ["dark", "light"] as const)
  for (const editable of [false, true])
    test(`integrated ${mode} boolean boundaries, masks and editing match original Workspace (editable=${editable})`, async ({
      page,
      context,
    }, info) => {
      await page.goto("/tests/table/renderer.html");
      await page.waitForFunction(
        () => window["table"]?.engine?.total === 10000,
      );
      await page.evaluate(
        async ({ mode, editable }) => {
          const themePath = "/src/lib/table/theme.ts",
            { applyTableTheme, defaultTheme } = await import(themePath);
          document.documentElement.classList.toggle("dark", mode === "dark");
          applyTableTheme(
            document.querySelector(".perspective-table"),
            defaultTheme(mode),
          );
          const table = window["table"];
          table.setGridOption("columnDefs", [
            {
              field: "active",
              headerName: "Active",
              width: 180,
              cellDataType: "boolean",
              editable,
            },
          ]);
          table.setGridOption("rowData", [
            { active: false },
            { active: true },
            { active: null },
          ]);
        },
        { mode, editable },
      );
      const actual = page.locator(".table-checkbox-input-wrapper");
      await expect(actual).toHaveCount(3);
      const original = await context.newPage();
      await original.goto(
        `${sourceURL}/tests/grid-pixel-reference.html${mode === "light" ? "?light" : ""}`,
      );
      await original.waitForFunction(
        () => window["referenceGrid"]?.getDisplayedRowCount() > 0,
      );
      await expect(
        original.locator('.ag-header-cell[col-id="symbol"]'),
      ).toContainText("Symbol");
      await expect(
        original.locator(".ag-center-cols-container .ag-row").first(),
      ).toBeVisible();
      await original.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await original.evaluate((editable) => {
        const api = window["referenceGrid"];
        api.setGridOption("columnDefs", [
          {
            field: "active",
            headerName: "Active",
            width: 180,
            hide: false,
            cellDataType: "boolean",
            cellRenderer: "agCheckboxCellRenderer",
            editable,
          },
        ]);
        api.setColumnsVisible(["active"], true);
        api.setGridOption("rowData", [
          { active: false },
          { active: true },
          { active: null },
        ]);
      }, editable);
      const expected = original.locator(".ag-checkbox-input-wrapper");
      await expect(expected).toHaveCount(3);
      for (const index of [0, 1, 2]) {
        expect(await appearance(actual.nth(index))).toEqual(
          await appearance(expected.nth(index)),
        );
        const ownImage = await actual.nth(index).screenshot({
            path: info.outputPath(`integrated-checkbox-${index}.png`),
          }),
          sourceImage = await expected.nth(index).screenshot({
            path: info.outputPath(`original-checkbox-${index}.png`),
          });
        const ownPixels = PNG.sync.read(ownImage),
          sourcePixels = PNG.sync.read(sourceImage);
        expect([ownPixels.width, ownPixels.height]).toEqual([
          sourcePixels.width,
          sourcePixels.height,
        ]);
        const maxChannelDifference = ownPixels.data.reduce(
          (max: number, value: number, index: number) =>
            Math.max(max, Math.abs(value - sourcePixels.data[index])),
          0,
        );
        expect(maxChannelDifference).toBeLessThanOrEqual(1);
        if (editable)
          await expect(actual.nth(index).getByRole("checkbox")).toBeEnabled();
        else
          await expect(actual.nth(index).getByRole("checkbox")).toBeDisabled();
      }
      if (editable) {
        const checkbox = actual.first().getByRole("checkbox");
        await checkbox.click();
        await expect(checkbox).toBeChecked();
        await expect
          .poll(() =>
            page.evaluate(() => window["table"].engine.rows[0].active),
          )
          .toBe(true);
      }
      await original.close();
    });

for (const mode of ["dark", "light"] as const)
  test(`integrated ${mode} Parameters geometry, toggles, save and shared checkboxes match original root styles`, async ({
    page,
    context,
  }, info) => {
    await page.goto(
      `/tests/table/controls.html${mode === "light" ? "?light" : ""}`,
    );
    const original = await context.newPage();
    await original.goto(
      `${sourceURL}/tests/source-control-styles-reference.html?parameters${mode === "light" ? "&light" : ""}`,
    );
    const dialog = page.getByRole("dialog"),
      sourceDialog = original.getByRole("dialog");
    const geometry = (element: Locator) =>
      element.evaluate(async (el) => {
        getComputedStyle(el).backgroundColor;
        await Promise.all(
          el
            .getAnimations({ subtree: true })
            .map((animation) => animation.finished.catch(() => {})),
        );
        const r = el.getBoundingClientRect(),
          s = getComputedStyle(el);
        return {
          width: r.width,
          height: r.height,
          padding: s.padding,
          font: s.font,
          color: s.color,
          background: s.backgroundColor,
        };
      });
    await expect(dialog).toBeVisible();
    await expect(sourceDialog).toBeVisible();
    expect((await geometry(dialog)).width).toBe(448);
    expect(await geometry(dialog)).toEqual(await geometry(sourceDialog));
    for (const checked of [false, true]) {
      const own = dialog.getByRole("switch").first(),
        source = sourceDialog.getByRole("switch").first();
      await own.setChecked(checked);
      await source.setChecked(checked);
      const toggle = (element: Locator) =>
        element.evaluate(async (el) => {
          getComputedStyle(el).backgroundColor;
          await Promise.all(
            el
              .getAnimations({ subtree: true })
              .map((a) => a.finished.catch(() => {})),
          );
          const r = el.getBoundingClientRect(),
            t = el.querySelector("span")!.getBoundingClientRect(),
            s = getComputedStyle(el);
          return {
            width: r.width,
            height: r.height,
            thumbX: t.x - r.x,
            thumbY: t.y - r.y,
            thumbWidth: t.width,
            thumbHeight: t.height,
            border: s.border,
            background: s.backgroundColor,
          };
        });
      const ownMetrics = await toggle(own);
      expect(ownMetrics.thumbY + ownMetrics.thumbHeight / 2).toBe(
        ownMetrics.height / 2,
      );
      expect(ownMetrics).toEqual(await toggle(source));
    }
    expect(
      (
        await dialog.screenshot({
          path: info.outputPath("integrated-parameters.png"),
        })
      ).equals(
        await sourceDialog.screenshot({
          path: info.outputPath("original-parameters.png"),
        }),
      ),
    ).toBe(true);
    await dialog.getByRole("switch").first().setChecked(false);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator('[data-control="saved"]')).toContainText(
      '"show":false,"hidden":true',
    );
    await page.getByRole("button", { name: "Parameters", exact: true }).click();
    await expect(
      page.getByRole("dialog").getByRole("switch").first(),
    ).not.toBeChecked();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await original.goto(
      `${sourceURL}/tests/source-control-styles-reference.html${mode === "light" ? "?light" : ""}`,
    );
    const ownCheckbox = page
        .locator('[data-control="checkbox"]')
        .getByRole("checkbox"),
      sourceCheckbox = original.getByRole("checkbox").first();
    for (const checked of [false, true]) {
      await ownCheckbox.setChecked(checked);
      await sourceCheckbox.setChecked(checked);
      for (const disabled of [false, true]) {
        await ownCheckbox.evaluate(
          (el, disabled) => ((el as HTMLButtonElement).disabled = disabled),
          disabled,
        );
        await sourceCheckbox.evaluate(
          (el, disabled) => ((el as HTMLButtonElement).disabled = disabled),
          disabled,
        );
        expect(await geometry(ownCheckbox)).toEqual(
          await geometry(sourceCheckbox),
        );
      }
      await ownCheckbox.evaluate(
        (el) => ((el as HTMLButtonElement).disabled = false),
      );
      await sourceCheckbox.evaluate(
        (el) => ((el as HTMLButtonElement).disabled = false),
      );
    }
    await original.close();
  });

for (const mode of ["dark", "light"] as const)
  for (const iconSet of [
    "iconSetAlpine",
    "iconSetQuartz",
    "iconSetMaterial",
  ] as const)
    test(`integrated ${mode} ${iconSet} table glyphs match all original theme vectors`, async ({
      page,
      context,
    }, info) => {
      const names = [
        "pin",
        "menu",
        "filter",
        "columns",
        "grip",
        "tree-open",
        "tree-closed",
        "tree-indeterminate",
        "small-right",
        "small-down",
        "small-left",
        "tick",
        "copy",
        "csv",
        "excel",
        "group",
        "aggregation",
        "cross",
        "expanded",
        "contracted",
        "none",
        "asc",
        "desc",
        "cut",
        "paste",
        "save",
        "chart",
        "settings",
        "linked",
        "unlinked",
        "plus",
        "cancel",
      ];
      await page.goto("/tests/table/renderer.html");
      await page.waitForFunction(
        () => window["table"]?.engine?.total === 10000,
      );
      await page.evaluate(
        async ({ mode, iconSet, names }) => {
          const themePath = "/src/lib/table/theme.ts",
            iconPath = "/src/lib/table/grid-icons.ts",
            { applyTableTheme, defaultTheme } = await import(themePath),
            { gridIcon } = await import(iconPath),
            theme = defaultTheme(mode),
            root = document.querySelector<HTMLElement>(".perspective-table")!;
          theme.iconSet = iconSet;
          applyTableTheme(root, theme);
          const probe = document.createElement("div");
          probe.id = "glyph-probe";
          probe.style.cssText =
            "position:fixed;top:100px;left:100px;z-index:999;display:flex;align-items:flex-start;background:var(--table-background-color);color:var(--table-icon-color);width:max-content";
          probe.innerHTML = names.map(gridIcon).join("");
          root.append(probe);
        },
        { mode, iconSet, names },
      );
      const source = await context.newPage();
      await source.goto(
        `${sourceURL}/tests/grid-pixel-reference.html${mode === "light" ? "?light" : ""}`,
      );
      await source.waitForFunction(() => window["referenceGrid"]);
      await source.evaluate(
        async ({ iconSet, names }) => {
          const path = "/node_modules/.vite/deps/ag-grid-community.js",
            components = await import(path),
            api = window["referenceGrid"];
          api.setGridOption(
            "theme",
            api
              .getGridOption("theme")
              .withPart(
                iconSet === "iconSetQuartz"
                  ? components.iconSetQuartz()
                  : components[iconSet],
              ),
          );
          const probe = document.createElement("div");
          probe.id = "glyph-probe";
          probe.style.cssText =
            "position:fixed;top:100px;left:100px;z-index:999;display:flex;align-items:flex-start;background:var(--ag-background-color);color:var(--ag-icon-color);width:max-content";
          probe.innerHTML = names
            .map((name) => `<span class="ag-icon ag-icon-${name}"></span>`)
            .join("");
          document.querySelector(".ag-root-wrapper")!.append(probe);
        },
        { iconSet, names },
      );
      for (const name of names) {
        const own = page.locator(`#glyph-probe .table-icon-${name}`),
          native = source.locator(`#glyph-probe .ag-icon-${name}`);
        const mask = await own.evaluate(
            (el) => getComputedStyle(el, "::before").maskImage,
          ),
          sourceMask = await native.evaluate(
            (el) => getComputedStyle(el, "::before").maskImage,
          );
        expect(mask).toBe(sourceMask);
        expect(
          (
            await own.screenshot({
              path: info.outputPath(`integrated-${name}.png`),
            })
          ).equals(
            await native.screenshot({
              path: info.outputPath(`original-${name}.png`),
            }),
          ),
          name,
        ).toBe(true);
      }
      await page
        .locator("#glyph-probe")
        .screenshot({ path: info.outputPath("integrated-glyphs.png") });
      await source
        .locator("#glyph-probe")
        .screenshot({ path: info.outputPath("original-glyphs.png") });
      await source.close();
    });
