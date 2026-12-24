import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fitName, siblingPath } from "./filename";

const bytes = (s: string) => Buffer.byteLength(s, "utf8");
const LONG = "Çiftçi Kayıt Sistemi Belgesi (ÇKS) - Barkodlu ".repeat(8) + "son.pdf";

describe("uzun dosya adları", () => {
  it("kısa adlar aynen kalır", () => {
    expect(fitName("Belge (1).pdf", 30)).toBe("Belge (1).pdf");
    expect(siblingPath("/a/b/Belge.pdf", ".siddik-tmp")).toBe("/a/b/Belge.pdf.siddik-tmp");
  });
  it("uzun adlar ek dahil 250 baytı aşmaz, uzantı kalır, farklı adlar karışmaz", () => {
    const a = fitName(LONG, 30), b = fitName(LONG.replace("son", "baş"), 30);
    expect(bytes(a)).toBeLessThanOrEqual(220);
    expect(a.endsWith(".pdf")).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain("�");
  });
  it("255 baytlık adlı dosyanın geçici eşi gerçek diskte oluşturulabilir", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uzun-"));
    const name = "ş".repeat(120) + "abcdefghij.pdf"; // 254 bayt
    expect(bytes(name)).toBeLessThanOrEqual(255);
    const file = path.join(dir, name);
    fs.writeFileSync(file, "x");
    const tmp = siblingPath(file, ".siddik-tmp");
    fs.writeFileSync(tmp, "y");
    fs.renameSync(tmp, file);
    expect(fs.readFileSync(file, "utf8")).toBe("y");
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
