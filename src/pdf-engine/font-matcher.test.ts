import { expect, it } from "vitest";
import { fontFileName, matchFont } from "./font-matcher";
it("font eşleme", () => {
  expect(matchFont("ABCDEF+Arial-BoldMT")).toMatchObject({ key: "sans", bold: true, italic: false });
  expect(matchFont("TimesNewRomanPS-ItalicMT")).toMatchObject({ key: "serif", italic: true });
  expect(matchFont("CourierNew")).toMatchObject({ key: "mono" });
  expect(matchFont("Calibri").key).toBe("carlito");
  expect(matchFont("ABCDEF+Calibri-BoldItalic")).toMatchObject({ key: "carlito", bold: true, italic: true });
  expect(matchFont("Cambria-Bold")).toMatchObject({ key: "caladea", bold: true });
  expect(matchFont("CambriaMath").key).toBe("caladea");
  expect(matchFont("Bilinmeyen").key).toBe("sans");
  expect(fontFileName("serif", true, true)).toBe("LiberationSerif-BoldItalic.ttf");
  expect(fontFileName("carlito", false, true)).toBe("Carlito-Italic.ttf");
  expect(fontFileName("caladea", true, false)).toBe("Caladea-Bold.ttf");
});
