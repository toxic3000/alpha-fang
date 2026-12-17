// La ventana de Alpha Fang: dónde la dejaste, una sola a la vez, junto al reloj y la ventanita.
// Lo que recuerda está en %APPDATA%\AlphaFang\ventana.json. No toca nada del juego.
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WindowEvent};

static STATE: Mutex<Value> = Mutex::new(Value::Null);

fn file() -> Option<std::path::PathBuf> { Some(super::backup_dir().ok()?.parent()?.join("ventana.json")) }
fn get(key: &str) -> Value { STATE.lock().map(|s| s[key].clone()).unwrap_or(Value::Null) }
fn put(key: &str, v: Value) { if let Ok(mut s) = STATE.lock() { if !s.is_object() { *s = json!({}); } s[key] = v; } }
fn save() {
    let text = STATE.lock().map(|s| s.to_string()).unwrap_or_default();
    if let Some(f) = file() {
        let tmp = f.with_extension("tmp");
        if std::fs::write(&tmp, text).is_ok() { let _ = std::fs::rename(&tmp, f); }
    }
}
type Win = tauri::WebviewWindow;
fn main_window(app: &AppHandle) -> Option<Win> { app.get_webview_window("main") }

/// [x, y, ancho, alto] guardado, si sigue cayendo en algún monitor conectado.
fn saved_rect(w: &Win, key: &str) -> Option<[i32; 4]> {
    let v = get(key);
    let mut r = [0i32; 4];
    for (i, n) in r.iter_mut().enumerate() { *n = v[i].as_i64()? as i32; }
    let (px, py) = (r[0] + r[2] / 2, r[1] + 15);   // la barra de título tiene que quedar a la vista
    let seen = w.available_monitors().ok()?.iter().any(|m| {
        let (p, s) = (m.position(), m.size());
        px >= p.x && px < p.x + s.width as i32 && py >= p.y && py < p.y + s.height as i32
    });
    (seen && r[2] > 100 && r[3] > 100).then_some(r)
}
fn place(w: &Win, r: [i32; 4]) {
    let _ = w.set_position(PhysicalPosition::new(r[0], r[1]));
    let _ = w.set_size(PhysicalSize::new(r[2] as u32, r[3] as u32));
}
/// Apunta dónde está la ventana ahora (minimizada u oculta no cuenta).
fn remember(w: &Win) {
    if w.is_minimized().unwrap_or(true) || !w.is_visible().unwrap_or(false) { return; }
    let big = w.is_maximized().unwrap_or(false);
    let (Ok(p), Ok(s)) = (w.outer_position(), w.inner_size()) else { return };
    let rect = json!([p.x, p.y, s.width, s.height]);
    put("max", json!(big));
    if !big { put("normal", rect); }
}

/// Al arrancar: la pone donde la dejaste y la muestra.
pub fn start(app: &AppHandle) {
    let old = file().and_then(|f| std::fs::read_to_string(f).ok()).and_then(|t| serde_json::from_str::<Value>(&t).ok());
    if let (Some(v), Ok(mut s)) = (old, STATE.lock()) { *s = v; }
    let Some(w) = main_window(app) else { return };
    if let Some(r) = saved_rect(&w, "normal") { place(&w, r); }
    if get("max") == json!(true) { let _ = w.maximize(); }
    let _ = w.show();
}

pub fn on_event(win: &tauri::Window, e: &WindowEvent) {
    let Some(w) = main_window(win.app_handle()) else { return };
    match e {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => remember(&w),
        WindowEvent::Focused(false) => save(),
        WindowEvent::CloseRequested { .. } => save(),
        _ => {}
    }
}
