//! Otomatik güncelleme. Ağ erişimi YALNIZCA burada, YALNIZCA GitHub adreslerine ve YALNIZCA
//! sürüm denetimi/indirme için yapılır: düz GET, kimlik veya kullanım verisi yok.
//! İmza (minisign) doğrulanmadan hiçbir güncelleme kurulmaz.

use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};
use url::Url;

pub const DEFAULT_ENDPOINT: &str = "https://github.com/ozantekin/siddik-pdf/releases/latest/download/latest.json";
/// Güncelleme isteklerinin gidebileceği tek ana makineler.
pub const ALLOWED_HOSTS: [&str; 3] = ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"];

#[derive(Default)]
pub struct Pending {
  update: Mutex<Option<Update>>,
  bytes: Mutex<Option<Vec<u8>>>,
}

#[derive(Serialize, Clone)]
pub struct UpdateInfo {
  pub version: String,
  pub current: String,
  pub notes: String,
  pub date: String,
}

/// `dev_override`: yalnızca geliştirme (debug) derlemesinde ve SIDDIK_UPDATE_ENDPOINT verilmişse yerel sunucuya izin verir.
pub fn host_allowed(url: &Url, dev_override: bool) -> bool {
  let host = url.host_str().unwrap_or("");
  if url.scheme() == "https" && ALLOWED_HOSTS.contains(&host) {
    return true;
  }
  dev_override && (host == "127.0.0.1" || host == "localhost")
}

fn dev_endpoint() -> Option<Url> {
  if !cfg!(debug_assertions) {
    return None; // yayın sürümünde ortam değişkeni YOK SAYILIR
  }
  std::env::var("SIDDIK_UPDATE_ENDPOINT").ok().and_then(|v| v.parse().ok())
}

pub fn endpoint() -> Url {
  dev_endpoint().unwrap_or_else(|| DEFAULT_ENDPOINT.parse().expect("sabit adres"))
}

fn fmt_err(e: impl std::fmt::Display) -> String {
  // Ayrıntı günlüğe gider; arayüz sade Türkçe mesaj gösterir.
  e.to_string()
}

#[tauri::command]
pub async fn update_check(app: AppHandle, state: State<'_, Pending>) -> Result<Option<UpdateInfo>, String> {
  let dev = dev_endpoint().is_some();
  let ep = endpoint();
  if !host_allowed(&ep, dev) {
    return Err("güncelleme adresi izinli değil".into());
  }
  let updater = app.updater_builder().endpoints(vec![ep]).map_err(fmt_err)?.build().map_err(fmt_err)?;
  let found = updater.check().await.map_err(fmt_err)?;
  match found {
    None => {
      *state.update.lock().unwrap() = None;
      Ok(None)
    }
    Some(u) => {
      if !host_allowed(&u.download_url, dev) {
        return Err(format!("indirme adresi izinli değil: {}", u.download_url.host_str().unwrap_or("?")));
      }
      let info = UpdateInfo {
        version: u.version.clone(),
        current: u.current_version.clone(),
        notes: u.body.clone().unwrap_or_default(),
        date: u.date.map(|d| d.to_string()).unwrap_or_default(),
      };
      *state.update.lock().unwrap() = Some(u);
      *state.bytes.lock().unwrap() = None;
      Ok(Some(info))
    }
  }
}

/// İndirir ve imzayı doğrular (kurmaz). İlerleme "update-progress" olayıyla bildirilir.
#[tauri::command]
pub async fn update_download(app: AppHandle, state: State<'_, Pending>) -> Result<(), String> {
  let u = state.update.lock().unwrap().clone().ok_or("denetlenmiş güncelleme yok")?;
  let mut got: u64 = 0;
  let a = app.clone();
  let bytes = u
    .download(
      move |chunk, total| {
        got += chunk as u64;
        let _ = a.emit("update-progress", (got, total.unwrap_or(0)));
      },
      || {},
    )
    .await
    .map_err(fmt_err)?; // imza geçersizse burada hata verir; bytes dönmez
  *state.bytes.lock().unwrap() = Some(bytes);
  Ok(())
}

/// Kullanıcı onayından sonra kurar. Windows'ta kurulum başlayınca uygulama kapanır; macOS'ta uygulama paketi yerinde değişir.
#[tauri::command]
pub fn update_install(state: State<'_, Pending>) -> Result<(), String> {
  let u = state.update.lock().unwrap().clone().ok_or("güncelleme yok")?;
  let bytes = state.bytes.lock().unwrap().take().ok_or("güncelleme indirilmedi")?;
  u.install(bytes).map_err(fmt_err)
}

#[tauri::command]
pub fn restart_app(app: AppHandle) {
  app.restart();
}

/// macOS: uygulama /Uygulamalar dışındaysa güncelleme güvenilir değildir.
#[tauri::command]
pub fn install_location_ok() -> bool {
  #[cfg(target_os = "macos")]
  {
    let exe = std::env::current_exe().map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
    let home_apps = std::env::var("HOME").map(|h| format!("{h}/Applications/")).unwrap_or_default();
    return exe.starts_with("/Applications/") || (!home_apps.is_empty() && exe.starts_with(&home_apps));
  }
  #[cfg(not(target_os = "macos"))]
  true
}

/// Yalnızca debug derlemesi + SIDDIK_E2E_AUTOUPDATE: uçtan uca testte tıklamasız akış. Yayın derlemesinde her zaman false.
#[tauri::command]
pub fn e2e_auto() -> bool {
  cfg!(debug_assertions) && std::env::var("SIDDIK_E2E_AUTOUPDATE").is_ok()
}

#[cfg(test)]
mod tests {
  use super::*;
  fn u(s: &str) -> Url {
    s.parse().unwrap()
  }
  #[test]
  fn yalniz_github_adreslerine_izin_verir() {
    for ok in [
      "https://github.com/ozantekin/siddik-pdf/releases/latest/download/latest.json",
      "https://objects.githubusercontent.com/x/y",
      "https://release-assets.githubusercontent.com/x",
    ] {
      assert!(host_allowed(&u(ok), false), "{ok}");
    }
    for bad in [
      "https://evil.example.com/latest.json",
      "https://github.com.evil.com/x",
      "https://api.github.com/x",
      "https://raw.githubusercontent.com/x",
      "http://github.com/x", // https olmayan
      "https://127.0.0.1/x",
      "http://127.0.0.1:8080/latest.json",
    ] {
      assert!(!host_allowed(&u(bad), false), "{bad}");
    }
  }
  #[test]
  fn yerel_sunucu_yalniz_gelistirme_ayariyla() {
    assert!(host_allowed(&u("http://127.0.0.1:8123/latest.json"), true));
    assert!(!host_allowed(&u("http://example.com/latest.json"), true));
  }
  #[test]
  fn varsayilan_adres_izinli() {
    assert!(host_allowed(&u(DEFAULT_ENDPOINT), false));
  }
}
