import { expect, it } from "vitest";
import { trLower, trUpper } from "./turkish";
it("Türkçe büyük/küçük harf", () => {
  expect(trLower("IİıiÇĞÖŞÜ")).toBe("ıiıiçğöşü");
  expect(trUpper("iıçğöşü")).toBe("İIÇĞÖŞÜ");
});
