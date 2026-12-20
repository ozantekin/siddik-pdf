// mupdf'e bağımlı değil: ana iş parçacığı da içe aktarabilir.
export type EngineErrorCode = "PASSWORD" | "INVALID" | "NO_DOC" | "NOT_PDF" | "UNREADABLE" | "READONLY" | "TIMEOUT";

export class EngineError extends Error {
  code: EngineErrorCode;
  constructor(code: EngineErrorCode, message: string) {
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
