import { t } from "../i18n";
import { isTauri } from "./fs";

export type UnsavedChoice = "save" | "discard" | "cancel";

/**
 * Kaydedilmemiş değişiklik sorusu. Tauri'de native iletişim kutusu (düğme sırası ve görünümü işletim sistemine ait),
 * tarayıcıda (geliştirme/test) window.confirm: Tamam = Kaydetme (at), İptal = Vazgeç.
 */
export async function askUnsaved(): Promise<UnsavedChoice> {
  if (!isTauri()) return window.confirm(t("unsaved")) ? "discard" : "cancel";
  const { message } = await import("@tauri-apps/plugin-dialog");
  const labels = { yes: t("dlg.save"), no: t("dlg.dontSave"), cancel: t("dlg.cancel") };
  const r = await message(t("dlg.unsavedText"), { title: t("app"), kind: "warning", buttons: labels });
  if (r === labels.yes || r === "Yes") return "save";
  if (r === labels.no || r === "No") return "discard";
  return "cancel";
}

export async function askYesNo(text: string): Promise<boolean> {
  if (!isTauri()) return window.confirm(text);
  const { ask } = await import("@tauri-apps/plugin-dialog");
  return await ask(text, { title: t("app"), kind: "info", okLabel: t("dlg.yes"), cancelLabel: t("dlg.no") });
}
