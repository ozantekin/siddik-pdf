//! Tanılama: dönen yerel günlük ve "Sorun Bildir" paketi. Hiçbir şey ağa gönderilmez.

use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const MAX_FILE: u64 = 1_000_000; // 1 MB × (güncel + 4 eski) ≈ 5 MB
const KEEP: usize = 4;

fn log_dir(app: &AppHandle) -> Result<PathBuf, String> {
  let d = app.path().app_log_dir().map_err(|e| e.to_string())?;
  fs::create_dir_all(&d).map_err(|e| e.to_string())?;
  Ok(d)
}

/// Ev klasörü yolu ve kullanıcı adı satırda geçiyorsa silinir (arayüz zaten temizler; bu ikinci güvence).
fn redact(app: &AppHandle, line: &str) -> String {
  let mut out = line.replace('\n', " ").replace('\r', " ");
  if let Ok(home) = app.path().home_dir() {
    let h = home.to_string_lossy().to_string();
    if !h.is_empty() {
      out = out.replace(&h, "<ev>");
      if let Some(user) = home.file_name().map(|n| n.to_string_lossy().to_string()) {
        if user.len() >= 3 {
          out = out.replace(&user, "<kullanıcı>");
        }
      }
    }
  }
  out
}

fn rotate(dir: &Path) {
  let base = dir.join("siddik.log");
  if fs::metadata(&base).map(|m| m.len()).unwrap_or(0) < MAX_FILE {
    return;
  }
  let _ = fs::remove_file(dir.join(format!("siddik.log.{KEEP}")));
  for i in (1..KEEP).rev() {
    let _ = fs::rename(dir.join(format!("siddik.log.{i}")), dir.join(format!("siddik.log.{}", i + 1)));
  }
  let _ = fs::rename(&base, dir.join("siddik.log.1"));
}

#[tauri::command]
pub fn write_log(app: AppHandle, line: String) -> Result<(), String> {
  let dir = log_dir(&app)?;
  rotate(&dir);
  let mut f = OpenOptions::new().create(true).append(true).open(dir.join("siddik.log")).map_err(|e| e.to_string())?;
  writeln!(f, "{}", redact(&app, &line)).map_err(|e| e.to_string())
}

fn open_in_file_manager(path: &Path, select: bool) {
  #[cfg(target_os = "macos")]
  {
    let mut c = std::process::Command::new("open");
    if select {
      c.arg("-R");
    }
    let _ = c.arg(path).spawn();
  }
  #[cfg(target_os = "windows")]
  {
    let mut c = std::process::Command::new("explorer");
    if select {
      c.arg(format!("/select,{}", path.display()));
    } else {
      c.arg(path);
    }
    let _ = c.spawn();
  }
  #[cfg(not(any(target_os = "macos", target_os = "windows")))]
  {
    let _ = select;
    let _ = std::process::Command::new("xdg-open").arg(if select { path.parent().unwrap_or(path) } else { path }).spawn();
  }
}

#[tauri::command]
pub fn open_log_dir(app: AppHandle) -> Result<(), String> {
  open_in_file_manager(&log_dir(&app)?, false);
  Ok(())
}

#[tauri::command]
pub fn reveal_path(path: String) {
  open_in_file_manager(Path::new(&path), true);
}

#[tauri::command]
pub fn system_info() -> String {
  format!("işletim sistemi: {} {}\n", std::env::consts::OS, std::env::consts::ARCH)
}

/// Masaüstüne tanılama paketi (zip) yazar. `pdf_tmp`: AppData içindeki geçici PDF kopyası (isteğe bağlı), paketten sonra silinir.
#[tauri::command]
pub fn create_report(app: AppHandle, stamp: String, notes: String, info: String, pdf_tmp: Option<String>) -> Result<String, String> {
  let safe: String = stamp.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
  let desktop = app.path().desktop_dir().map_err(|e| e.to_string())?;
  let out = desktop.join(format!("SiddikPDF-Sorun-{safe}.zip"));
  let zf = File::create(&out).map_err(|e| e.to_string())?;
  let mut z = zip::ZipWriter::new(zf);
  let opt = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
  let mut add = |name: &str, data: &[u8]| -> Result<(), String> {
    z.start_file(name, opt).map_err(|e| e.to_string())?;
    z.write_all(data).map_err(|e| e.to_string())
  };
  add("notlar.txt", redact(&app, &notes).as_bytes())?;
  add("sistem.txt", format!("{}{}", redact(&app, &info), system_info()).as_bytes())?;
  if let Ok(dir) = log_dir(&app) {
    for name in std::iter::once("siddik.log".to_string()).chain((1..=KEEP).map(|i| format!("siddik.log.{i}"))) {
      if let Ok(mut f) = File::open(dir.join(&name)) {
        let mut buf = Vec::new();
        let _ = f.read_to_end(&mut buf);
        add(&format!("gunluk/{name}"), &buf)?;
      }
    }
  }
  if let Some(p) = pdf_tmp {
    let p = PathBuf::from(p);
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    if p.starts_with(&data_dir) {
      if let Ok(bytes) = fs::read(&p) {
        add("belge.pdf", &bytes)?;
      }
      let _ = fs::remove_file(&p);
    }
  }
  z.finish().map_err(|e| e.to_string())?;
  Ok(out.to_string_lossy().to_string())
}

/// Yalnızca sabit, güvenli adreslerde (README/Hakkında bağlantıları) varsayılan tarayıcıyı açar.
#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
  const OK: [&str; 2] = ["https://github.com/ozantekin/siddik-pdf", "https://github.com/ozantekin/siddik-pdf/"];
  if !OK.iter().any(|p| url == *p || url.starts_with(&format!("{}/", p.trim_end_matches('/')))) {
    return Err("izin verilmeyen adres".into());
  }
  #[cfg(target_os = "macos")]
  let _ = std::process::Command::new("open").arg(&url).spawn();
  #[cfg(target_os = "windows")]
  let _ = std::process::Command::new("explorer").arg(&url).spawn();
  #[cfg(not(any(target_os = "macos", target_os = "windows")))]
  let _ = std::process::Command::new("xdg-open").arg(&url).spawn();
  Ok(())
}
