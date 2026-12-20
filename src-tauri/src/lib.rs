use std::sync::Mutex;
use tauri::{Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// Açılmayı bekleyen PDF yolları. Hem başlangıç argümanları (Windows/Linux, Finder dışı açılış)
/// hem de macOS `RunEvent::Opened` olayları buraya düşer; arayüz hazır olunca tek noktadan boşaltır.
#[derive(Default)]
struct OpenQueue(Mutex<Vec<String>>);

fn is_pdf(p: &str) -> bool {
  p.to_lowercase().ends_with(".pdf")
}

/// Kuyruğu boşaltıp döndürür (çağrı başına bir kez teslim edilir).
#[tauri::command]
fn take_launch_files(state: tauri::State<OpenQueue>) -> Vec<String> {
  std::mem::take(&mut *state.0.lock().unwrap())
}

/// Kullanıcının seçtiği/sürüklediği dosyaya (ve atomik kayıt için `.siddik-tmp` eşine) okuma-yazma izni verir.
/// Genel `fs` kapsamı yalnızca uygulama veri klasörüdür; diğer yollar bu komutla tek tek eklenir.
#[tauri::command]
fn grant_path(app: tauri::AppHandle, path: String) -> Result<(), String> {
  let scope = app.fs_scope();
  scope.allow_file(&path).map_err(|e| e.to_string())?;
  scope.allow_file(format!("{path}.siddik-tmp")).map_err(|e| e.to_string())?;
  Ok(())
}

fn queue_paths(app: &tauri::AppHandle, paths: Vec<String>) {
  let paths: Vec<String> = paths.into_iter().filter(|p| is_pdf(p)).collect();
  if paths.is_empty() {
    return;
  }
  app.state::<OpenQueue>().0.lock().unwrap().extend(paths);
  let _ = app.emit("open-files", ());
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let app = tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .manage(OpenQueue::default())
    .invoke_handler(tauri::generate_handler![take_launch_files, grant_path])
    .setup(|app| {
      // Başlangıç argümanları: Windows "Birlikte aç" / çift tıklama.
      let args: Vec<String> = std::env::args().skip(1).filter(|a| is_pdf(a)).collect();
      app.state::<OpenQueue>().0.lock().unwrap().extend(args);
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application");

  app.run(|_app, _event| {
    // macOS: Finder "Birlikte Aç", Dock'a bırakma, kapalıyken çift tıklama.
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    if let tauri::RunEvent::Opened { urls } = &_event {
      let paths = urls
        .iter()
        .filter_map(|u| u.to_file_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
      queue_paths(_app, paths);
    }
  });
}
