import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const roboto = readFileSync(
  new URL(
    "../../public/assets/fonts/Roboto-VariableFont_wdth,wght.ttf",
    import.meta.url,
  ),
).toString("base64");
export async function loadSourceApplicationFonts(page: Page) {
  await page.evaluate(async (font) => {
    const face = new FontFace("Roboto", `url(data:font/ttf;base64,${font})`, {
      weight: "1 999",
    });
    document.fonts.add(await face.load());
    await document.fonts.ready;
  }, roboto);
  await page.addStyleTag({
    content:
      ":root { font-synthesis: none; text-rendering: optimizeLegibility; -webkit-font-smoothing: antialiased; -webkit-text-size-adjust: 100%; }",
  });
}
