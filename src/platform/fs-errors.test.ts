import { describe, expect, it } from "vitest";
import { classifyFsError } from "./fs-errors";

const cases: [string, RegExp][] = [
  ["failed to open file at path: C:\\a.pdf with error: The process cannot access the file because it is being used by another process. (os error 32)", /başka bir programda açık/],
  ["failed to write file: No space left on device (os error 28)", /Diskte yeterli yer yok/],
  ["There is not enough space on the disk. (os error 112)", /Diskte yeterli yer yok/],
  ["The filename or extension is too long. (os error 206)", /yolu çok uzun/],
  ["Read-only file system (os error 30)", /salt okunur/],
  ["Permission denied (os error 13)", /izniniz yok/],
  ["Access is denied. (os error 5)", /izniniz yok/],
  ["No such file or directory (os error 2)", /ulaşılamıyor/],
  ["The device is not ready. (os error 21)", /ulaşılamıyor/],
  ["The network path was not found. (os error 53)", /ulaşılamıyor/],
];
describe("dosya sistemi hata sınıflandırma", () => {
  for (const [msg, re] of cases) it(msg.slice(0, 50), () => expect(classifyFsError(new Error(msg))).toMatch(re));
  it("bilinmeyen hata null döner", () => expect(classifyFsError(new Error("beklenmedik"))).toBeNull());
});
