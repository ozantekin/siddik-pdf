import { createEngine } from "./pdf-engine/api";

type CrashHandler = (e: unknown) => void;
let handler: CrashHandler | null = null;
/** PDF Worker'ı çökünce çağrılacak işlevi kaydeder (App başlarken). */
export const onEngineCrash = (h: CrashHandler): void => { handler = h; };
export const engine = createEngine((e) => handler?.(e));
