import { expect, it } from "vitest";
import { fontFileName, matchFont } from "./font-matcher";
it("font eşleme", () => {
  expect(matchFont("ABCDEF+Arial-BoldMT")).toMatchObject({ key: "sans", bold: true, italic: false });
  expect(matchFont("TimesNewRomanPS-ItalicMT")).toMatchObject({ key: "serif", italic: true });
  expect(matchFont("CourierNew")).toMatchObject({ key: "mono" });
  expect(matchFont("Calibri").key).toBe("sans");
  expect(matchFont("Bilinmeyen").key).toBe("sans");
  expect(fontFileName("serif", true, true)).toBe("LiberationSerif-BoldItalic.ttf");
});
