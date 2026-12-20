import { describe, expect, it } from "vitest";
import { isDuplicate } from "./dedupe";

describe("klavye + yerel menü tekilleştirme", () => {
  it("aynı komut farklı kaynaktan 250 ms içinde gelirse ikincisi yok sayılır", () => {
    expect(isDuplicate("save", "menu", 1000)).toBe(false);
    expect(isDuplicate("save", "key", 1100)).toBe(true);
  });
  it("aynı kaynaktan art arda basış (ör. ⌘Z ⌘Z) yok sayılmaz", () => {
    expect(isDuplicate("undo", "key", 5000)).toBe(false);
    expect(isDuplicate("undo", "key", 5050)).toBe(false);
  });
  it("süre dolunca veya başka komutta engellenmez", () => {
    expect(isDuplicate("redo", "menu", 9000)).toBe(false);
    expect(isDuplicate("redo", "key", 9400)).toBe(false);
    expect(isDuplicate("open", "menu", 9401)).toBe(false);
  });
});
