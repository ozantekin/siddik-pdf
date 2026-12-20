import { describe, expect, it } from "vitest";
// @ts-expect-error — saf JS betik
import { isAllowed } from "../scripts/notices.mjs";

describe("lisans izin listesi", () => {
  it("izinli lisanslar", () => {
    for (const l of ["MIT", "Apache-2.0", "ISC", "BSD-3-Clause", "MPL-2.0", "AGPL-3.0-or-later", "Zlib", "Unicode-3.0", "0BSD", "CC0-1.0", "MIT OR Apache-2.0", "MIT/Apache-2.0", "(MIT OR Apache-2.0) AND Unicode-3.0", "Apache-2.0 WITH LLVM-exception"])
      expect(isAllowed(l), l).toBe(true);
  });
  it("OR içinde biri izinliyse yeter (LGPL seçeneği olan çift lisans)", () => expect(isAllowed("MIT OR Apache-2.0 OR LGPL-2.1-or-later")).toBe(true));
  it("izin dışı lisanslar reddedilir", () => {
    for (const l of ["GPL-3.0-only", "LGPL-2.1", "SSPL-1.0", "BELİRSİZ", "UNLICENSED", "CC-BY-NC-4.0", "MIT AND GPL-2.0-only"])
      expect(isAllowed(l), l).toBe(false);
  });
});
