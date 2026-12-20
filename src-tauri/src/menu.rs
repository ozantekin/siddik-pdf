//! macOS yerel menü çubuğu (Türkçe). Windows'ta kullanılmaz; orada uygulama içi HTML menü var.
//! Özel öğeler `menu` olayıyla (yük: öğe kimliği) arayüze iletilir; kısayol/komut mantığı tek yerde (src/commands.ts).

use tauri::menu::{Menu, MenuBuilder, MenuItem, MenuItemBuilder, PredefinedMenuItem, Submenu, SubmenuBuilder};
use tauri::{AppHandle, Wry};

pub struct MenuHandles {
  pub recent: Submenu<Wry>,
  /// Belge gerektiren öğeler (belge yokken pasif).
  pub needs_doc: Vec<MenuItem<Wry>>,
  pub save: MenuItem<Wry>,
  pub undo: MenuItem<Wry>,
  pub redo: MenuItem<Wry>,
}

fn item(app: &AppHandle, id: &str, text: &str, accel: Option<&str>) -> tauri::Result<MenuItem<Wry>> {
  let mut b = MenuItemBuilder::with_id(id, text);
  if let Some(a) = accel {
    b = b.accelerator(a);
  }
  b.build(app)
}

pub fn build(app: &AppHandle) -> tauri::Result<(Menu<Wry>, MenuHandles)> {
  let name = "Sıddık PDF";
  let open = item(app, "open", "Aç…", Some("CmdOrCtrl+O"))?;
  let save = item(app, "save", "Kaydet", Some("CmdOrCtrl+S"))?;
  let save_as = item(app, "saveAs", "Farklı Kaydet…", Some("CmdOrCtrl+Shift+S"))?;
  let print = item(app, "print", "Yazdır…", Some("CmdOrCtrl+P"))?;
  let close = item(app, "closeDoc", "Kapat", Some("CmdOrCtrl+W"))?;
  let quit = item(app, "quit", &format!("{name} Uygulamasından Çık"), Some("CmdOrCtrl+Q"))?;
  let recent = SubmenuBuilder::new(app, "Son Açılanlar").build()?;

  let undo = item(app, "undo", "Geri Al", Some("CmdOrCtrl+Z"))?;
  let redo = item(app, "redo", "Yinele", Some("CmdOrCtrl+Shift+Z"))?;
  let find = item(app, "find", "Bul…", Some("CmdOrCtrl+F"))?;
  let find_next = item(app, "findNext", "Sonrakini Bul", Some("CmdOrCtrl+G"))?;
  let find_prev = item(app, "findPrev", "Öncekini Bul", Some("CmdOrCtrl+Shift+G"))?;

  let zoom_in = item(app, "zoomIn", "Yakınlaştır", Some("CmdOrCtrl+="))?;
  let zoom_out = item(app, "zoomOut", "Uzaklaştır", Some("CmdOrCtrl+-"))?;
  let fit_width = item(app, "fitWidth", "Genişliğe Sığdır", Some("CmdOrCtrl+0"))?;
  let fit_page = item(app, "fitPage", "Sayfaya Sığdır", None)?;
  let sidebar = item(app, "sidebar", "Kenar Çubuğunu Göster/Gizle", None)?;

  let m_view = item(app, "mode:view", "Görüntüle", None)?;
  let m_edit = item(app, "mode:edit-text", "Metni Düzenle", None)?;
  let m_pages = item(app, "mode:pages", "Sayfaları Düzenle", None)?;

  let app_menu = SubmenuBuilder::new(app, name)
    .item(&item(app, "about", &format!("{name} Hakkında"), None)?)
    .item(&item(app, "checkUpdate", "Güncellemeleri Denetle…", None)?)
    .separator()
    .item(&item(app, "settings", "Ayarlar…", Some("CmdOrCtrl+,"))?)
    .separator()
    .item(&PredefinedMenuItem::services(app, Some("Hizmetler"))?)
    .separator()
    .item(&PredefinedMenuItem::hide(app, Some(&format!("{name} Uygulamasını Gizle")))?)
    .item(&PredefinedMenuItem::hide_others(app, Some("Diğerlerini Gizle"))?)
    .item(&PredefinedMenuItem::show_all(app, Some("Tümünü Göster"))?)
    .separator()
    .item(&quit)
    .build()?;

  let file_menu = SubmenuBuilder::new(app, "Dosya")
    .item(&open)
    .item(&recent)
    .separator()
    .item(&close)
    .item(&save)
    .item(&save_as)
    .separator()
    .item(&print)
    .build()?;

  let edit_menu = SubmenuBuilder::new(app, "Düzen")
    .item(&undo)
    .item(&redo)
    .separator()
    .item(&PredefinedMenuItem::cut(app, Some("Kes"))?)
    .item(&PredefinedMenuItem::copy(app, Some("Kopyala"))?)
    .item(&PredefinedMenuItem::paste(app, Some("Yapıştır"))?)
    .item(&PredefinedMenuItem::select_all(app, Some("Tümünü Seç"))?)
    .separator()
    .item(&find)
    .item(&find_next)
    .item(&find_prev)
    .build()?;

  let view_menu = SubmenuBuilder::new(app, "Görünüm")
    .item(&zoom_in)
    .item(&zoom_out)
    .item(&fit_width)
    .item(&fit_page)
    .separator()
    .item(&sidebar)
    .separator()
    .item(&PredefinedMenuItem::fullscreen(app, Some("Tam Ekran"))?)
    .build()?;

  let mode_menu = SubmenuBuilder::new(app, "Mod").item(&m_view).item(&m_edit).item(&m_pages).build()?;

  let help_menu = SubmenuBuilder::new(app, "Yardım")
    .item(&item(app, "report", "Sorun Bildir…", None)?)
    .item(&item(app, "openLogs", "Sorun Kaydı Klasörünü Aç", None)?)
    .build()?;

  let window_menu = SubmenuBuilder::new(app, "Pencere")
    .item(&PredefinedMenuItem::minimize(app, Some("Küçült"))?)
    .item(&PredefinedMenuItem::maximize(app, Some("Yakınlaştır"))?)
    .build()?;

  let menu = MenuBuilder::new(app)
    .item(&app_menu)
    .item(&file_menu)
    .item(&edit_menu)
    .item(&view_menu)
    .item(&mode_menu)
    .item(&window_menu)
    .item(&help_menu)
    .build()?;

  let needs_doc = vec![save_as, close, find, find_next, find_prev, zoom_in, zoom_out, fit_width, fit_page, sidebar, m_view, m_edit, m_pages];
  Ok((menu, MenuHandles { recent, needs_doc, save, undo, redo }))
}
