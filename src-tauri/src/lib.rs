use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{Emitter, Manager};
use tauri_plugin_fs::FsExt;

mod diag;
mod update;
#[cfg(target_os = "macos")]
mod menu;

/// Açılmayı bekleyen PDF yolları. Hem başlangıç argümanları (Windows/Linux)
/// hem de macOS `RunEvent::Opened` olayları buraya düşer; arayüz hazır olunca tek noktadan boşaltır.
#[derive(Default)]
struct OpenQueue(Mutex<Vec<String>>);

/// Uygulama durumu: kaydedilmemiş değişiklik var mı, çıkış onaylandı mı.
#[derive(Default)]
struct Flags {
  dirty: AtomicBool,
  quitting: AtomicBool,
}

fn is_pdf(p: &str) -> bool {
  p.to_lowercase().ends_with(".pdf")
}

/// Kuyruğu boşaltıp döndürür (her dosya bir kez teslim edilir).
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

/// Arayüz belge durumunu bildirir: çıkış korumasi ve (macOS) menü/başlık için.
#[tauri::command]
fn set_document_state(
  app: tauri::AppHandle,
  flags: tauri::State<Flags>,
  has_doc: bool,
  dirty: bool,
  can_undo: bool,
  can_redo: bool,
  title: String,
) {
  flags.dirty.store(dirty, Ordering::SeqCst);
  #[cfg(target_os = "macos")]
  {
    if let Some(w) = app.get_webview_window("main") {
      let t = if has_doc && dirty { format!("{title} — Düzenlendi") } else { title.clone() };
      let _ = w.set_title(&t);
    }
    if let Some(h) = app.try_state::<menu::MenuHandles>() {
      for i in &h.needs_doc {
        let _ = i.set_enabled(has_doc);
      }
      let _ = h.save.set_enabled(has_doc);
      let _ = h.undo.set_enabled(can_undo || has_doc);
      let _ = h.redo.set_enabled(can_redo || has_doc);
    }
  }
  #[cfg(not(target_os = "macos"))]
  let _ = (app, has_doc, can_undo, can_redo, title);
}

/// "Son Açılanlar" alt menüsünü yeniler (yalnızca macOS yerel menüsü). Öğe kimliği: `recent:<sıra>`.
#[tauri::command]
fn set_recent_menu(app: tauri::AppHandle, names: Vec<String>) {
  #[cfg(target_os = "macos")]
  if let Some(h) = app.try_state::<menu::MenuHandles>() {
    if let Ok(items) = h.recent.items() {
      for it in items {
        let _ = h.recent.remove(&it);
      }
    }
    if names.is_empty() {
      if let Ok(none) = tauri::menu::MenuItemBuilder::new("Yok").enabled(false).build(&app) {
        let _ = h.recent.append(&none);
      }
    }
    for (i, n) in names.iter().enumerate() {
      if let Ok(it) = tauri::menu::MenuItemBuilder::with_id(format!("recent:{i}"), n).build(&app) {
        let _ = h.recent.append(&it);
      }
    }
  }
  #[cfg(not(target_os = "macos"))]
  let _ = (app, names);
}

/// macOS: WKWebView'in yerel yazdırma penceresini açar. (Windows'ta arayüz `window.print()` çağırır.)
#[tauri::command]
fn print_webview(window: tauri::WebviewWindow) -> Result<(), String> {
  window.print().map_err(|e| e.to_string())
}

/// Kullanıcı kaydet/kaydetme dediyse uygulamayı gerçekten kapatır.
#[tauri::command]
fn quit_app(app: tauri::AppHandle, flags: tauri::State<Flags>) {
  flags.quitting.store(true, Ordering::SeqCst);
  app.exit(0);
}

/// ⌘Q: değişiklik varsa arayüze sorduran olay, yoksa doğrudan çıkış.
#[tauri::command]
fn request_quit(app: tauri::AppHandle, flags: tauri::State<Flags>) {
  if flags.dirty.load(Ordering::SeqCst) && !app.webview_windows().is_empty() {
    let _ = app.emit("quit-requested", ());
  } else {
    flags.quitting.store(true, Ordering::SeqCst);
    app.exit(0);
  }
}

#[cfg_attr(not(any(target_os = "macos", target_os = "ios")), allow(dead_code))]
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
  let builder = tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .manage(OpenQueue::default())
    .manage(Flags::default())
    .manage(update::Pending::default())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .invoke_handler(tauri::generate_handler![
      take_launch_files,
      grant_path,
      set_document_state,
      set_recent_menu,
      quit_app,
      print_webview,
      request_quit,
      diag::write_log,
      diag::open_log_dir,
      diag::reveal_path,
      diag::system_info,
      diag::create_report,
      diag::open_url,
      update::update_check,
      update::update_download,
      update::update_install,
      update::restart_app,
      update::install_location_ok,
      update::e2e_auto
    ]);

  // Pencere boyutu/konumu yalnızca macOS'ta hatırlanır (Windows davranışı değişmesin).
  #[cfg(target_os = "macos")]
  let builder = builder.plugin(tauri_plugin_window_state::Builder::default().build());

  let app = builder
    .setup(|app| {
      // Başlangıç argümanları: Windows "Birlikte aç" / çift tıklama.
      let args: Vec<String> = std::env::args().skip(1).filter(|a| is_pdf(a)).collect();
      app.state::<OpenQueue>().0.lock().unwrap().extend(args);

      #[cfg(target_os = "macos")]
      {
        let (m, handles) = menu::build(app.handle())?;
        app.set_menu(m)?;
        for i in &handles.needs_doc {
          let _ = i.set_enabled(false);
        }
        let _ = handles.save.set_enabled(false);
        app.manage(handles);
        app.on_menu_event(|app, event| {
          let id = event.id().as_ref().to_string();
          // Pencere yokken (Dock'ta açık) yalnızca çıkış çalışır.
          if id == "quit" && app.webview_windows().is_empty() {
            app.state::<Flags>().quitting.store(true, Ordering::SeqCst);
            app.exit(0);
            return;
          }
          let _ = app.emit("menu", id);
        });
      }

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

  app.run(|_app, _event| match &_event {
    // macOS: Finder "Birlikte Aç", Dock'a bırakma, kapalıyken çift tıklama.
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    tauri::RunEvent::Opened { urls } => {
      let paths = urls
        .iter()
        .filter_map(|u| u.to_file_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
      queue_paths(_app, paths);
    }
    // Pencere kapanınca değişiklik durumu sıfırlanır (kaydetmeden kapatma onaylandı).
    tauri::RunEvent::WindowEvent { event: tauri::WindowEvent::Destroyed, .. } => {
      if _app.webview_windows().is_empty() {
        _app.state::<Flags>().dirty.store(false, Ordering::SeqCst);
      }
    }
    // macOS: son pencere kapanınca uygulama Dock'ta açık kalır; sistem çıkışında değişiklik varsa sorulur.
    #[cfg(target_os = "macos")]
    tauri::RunEvent::ExitRequested { code, api, .. } => {
      let flags = _app.state::<Flags>();
      if flags.quitting.load(Ordering::SeqCst) {
        return;
      }
      if code.is_none() {
        api.prevent_exit();
        if flags.dirty.load(Ordering::SeqCst) && !_app.webview_windows().is_empty() {
          let _ = _app.emit("quit-requested", ());
        }
      }
    }
    // macOS: Dock simgesine tıklayınca pencere yoksa boş pencere açılır.
    #[cfg(target_os = "macos")]
    tauri::RunEvent::Reopen { has_visible_windows, .. } => {
      if !has_visible_windows && _app.webview_windows().is_empty() {
        if let Some(cfg) = _app.config().app.windows.first() {
          if let Ok(b) = tauri::WebviewWindowBuilder::from_config(_app, cfg) {
            let _ = b.build();
          }
        }
      }
    }
    _ => {}
  });
}
