import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("yapışkan not: ekle, simgeden düzenle, sil, geri al", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync("tests/fixtures/subset-tr.pdf")];
  await page.evaluate((d) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "n.pdf", data: new Uint8Array(d) }), data);
  await page.getByRole("button", { name: "Not", exact: true }).click();
  const layer = page.getByTestId("nlayer");
  const b = (await layer.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.3);
  await page.getByTestId("notetext").fill("Şükrü'ye sor: İğdır");
  await page.getByTestId("notesave").click();
  await expect(page.getByTestId("note")).toHaveCount(1);
  await expect(page.getByTestId("note")).toHaveAttribute("title", "Şükrü'ye sor: İğdır");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "tests/out/note.png" });
  await page.getByTestId("note").click();
  await expect(page.getByTestId("notetext")).toHaveValue("Şükrü'ye sor: İğdır");
  await page.getByTestId("notetext").fill("Güncel ç");
  await page.getByTestId("notetext").press("ControlOrMeta+Enter");
  await expect(page.getByTestId("note")).toHaveAttribute("title", "Güncel ç");
  await page.getByTestId("note").click();
  await page.getByTestId("notedel").click();
  await expect(page.getByTestId("note")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("note")).toHaveCount(1);
});
