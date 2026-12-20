// mupdf'e bağımlı değil: ana iş parçacığı da içe aktarabilir.
export class EngineError extends Error {
  code: "PASSWORD" | "INVALID" | "NO_DOC";
  constructor(code: "PASSWORD" | "INVALID" | "NO_DOC", message: string) {
    // Comlink hata nesnesinden yalnızca name/message/stack'i taşır; kodu ikisine de yazarız.
    super(message);
    this.code = code;
    this.name = `EngineError:${code}`;
  }
}

/** Worker sınırından geçmiş olsa bile hata kodunu çıkarır. */
export function errorCode(e: unknown): string | undefined {
  const x = e as { code?: string; name?: string };
  return x?.code ?? /^EngineError:(\w+)/.exec(x?.name ?? "")?.[1];
}
