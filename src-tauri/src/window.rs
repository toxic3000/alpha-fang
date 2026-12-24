// La ventana de Alfa Fang: dónde la dejaste, una sola a la vez, junto al reloj y la ventanita.
// Lo que recuerda está en %APPDATA%\AlphaFang\ventana.json. No toca nada del juego.
use serde_json::{json, Value};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WindowEvent};

static STATE: Mutex<Value> = Mutex::new(Value::Null);
static MINI: AtomicBool = AtomicBool::new(false);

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
    if MINI.load(Ordering::Relaxed) { if !big { put("mini", rect); } return; }
    put("max", json!(big));
    if !big { put("normal", rect); }
}

/// Al arrancar: la pone donde la dejaste y la muestra.
pub fn start(app: &AppHandle) {
    let old = file().and_then(|f| std::fs::read_to_string(f).ok()).and_then(|t| serde_json::from_str::<Value>(&t).ok());
    if let (Some(v), Ok(mut s)) = (old, STATE.lock()) { *s = v; }
    let Some(w) = main_window(app) else { return };
    if let Some(r) = saved_rect(&w, "normal") { place(&w, r); }
    listen(app.clone());
    if get("tray") == json!(true) { show_tray(app); }
    if get("sesion-wf") != json!(false) {   // una sola vez: quita la sesión de warframe.com que dejaban las versiones anteriores
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(5));
            if super::login::forget_old(&app) { put("sesion-wf", json!(false)); save(); }
        });
    }
    if background() {   // la abrió Windows: junto al reloj, o minimizada
        if get("tray") != json!(true) { let _ = w.minimize(); let _ = w.show(); }   // show: para que salga en la barra de tareas
        return;
    }
    if get("max") == json!(true) { let _ = w.maximize(); }
    let _ = w.show();
}

pub fn on_event(win: &tauri::Window, e: &WindowEvent) {
    if win.label() != "main" { return; }   // la ventana de iniciar sesión se cierra sola, sin tocar la principal
    // Cerrada de verdad, se termina el programa aunque siga abierta la de iniciar sesión: si no, volver a abrirlo no haría nada.
    if let WindowEvent::Destroyed = e { win.app_handle().exit(0); return; }
    let Some(w) = main_window(win.app_handle()) else { return };
    match e {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => remember(&w),
        WindowEvent::Focused(false) => save(),
        WindowEvent::CloseRequested { api, .. } => {
            save();
            if get("tray") == json!(true) {
                api.prevent_close();
                let _ = w.hide();
                let _ = w.emit("af-hidden", ());
            }
        }
        _ => {}
    }
}

// ---------- Una sola a la vez ----------
/// En las pruebas (ALPHAFANG_BACKUP_DIR) se usa otro nombre, para no mezclarse con la app instalada.
fn suffix() -> &'static str { if std::env::var("ALPHAFANG_BACKUP_DIR").is_ok() { " (prueba)" } else { "" } }
#[cfg(windows)]
static SIGNAL: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

/// false si Alfa Fang ya estaba abierta: en ese caso le avisa que se muestre.
pub fn only_one() -> bool {
    #[cfg(windows)]
    unsafe {
        use windows::{core::HSTRING, Win32::{Foundation::{GetLastError, ERROR_ALREADY_EXISTS}, System::Threading::{CreateEventW, SetEvent}, UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY}}};
        let Ok(h) = CreateEventW(None, false, false, &HSTRING::from(format!("Local\\AlphaFang-mostrar{}", suffix()))) else { return true };
        if GetLastError() == ERROR_ALREADY_EXISTS {
            if background() { return false; }
            let _ = AllowSetForegroundWindow(ASFW_ANY);
            let _ = SetEvent(h);
            return false;
        }
        SIGNAL.store(h.0 as isize, std::sync::atomic::Ordering::Relaxed);
    }
    true
}
fn listen(app: AppHandle) {
    #[cfg(windows)]
    std::thread::spawn(move || {
        use windows::Win32::{Foundation::{HANDLE, WAIT_OBJECT_0}, System::Threading::{WaitForSingleObject, INFINITE}};
        let h = SIGNAL.load(std::sync::atomic::Ordering::Relaxed);
        if h == 0 { return; }
        while unsafe { WaitForSingleObject(HANDLE(h as *mut _), INFINITE) } == WAIT_OBJECT_0 { reveal(&app); }
    });
    #[cfg(not(windows))]
    let _ = app;
}
fn reveal(app: &AppHandle) {
    let Some(w) = main_window(app) else { return };
    let _ = w.show();
    if w.is_minimized().unwrap_or(false) { let _ = w.unminimize(); }
    let _ = w.set_focus();
}

// ---------- Junto al reloj ----------
static LABELS: Mutex<Vec<String>> = Mutex::new(Vec::new());
fn label(i: usize, fallback: &str) -> String { LABELS.lock().ok().and_then(|l| l.get(i).cloned()).unwrap_or_else(|| fallback.into()) }
fn tray_menu(app: &AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem};
    let open = MenuItem::with_id(app, "open", label(0, "Abrir Alfa Fang"), true, None::<&str>)?;
    let mini = MenuItem::with_id(app, "mini", label(2, "Versión mini"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", label(1, "Salir"), true, None::<&str>)?;
    Menu::with_items(app, &[&open, &mini, &quit])
}
fn show_tray(app: &AppHandle) {
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    if app.tray_by_id("af").is_some() { return; }
    let Ok(menu) = tray_menu(app) else { return };
    let mut b = TrayIconBuilder::with_id("af").tooltip("Alfa Fang").menu(&menu).show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id().as_ref() {
            "open" => reveal(app),
            "mini" => { reveal(app); let _ = app.emit("af-mini", ()); }
            "quit" => { save(); app.exit(0); }
            _ => {}
        })
        .on_tray_icon_event(|t, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e { reveal(t.app_handle()); }
        });
    if let Some(i) = app.default_window_icon() { b = b.icon(i.clone()); }
    let _ = b.build(app);
}
/// Textos del menú del reloj, en el idioma de la app: abrir, salir y ventanita.
#[tauri::command]
pub fn tray_labels(app: AppHandle, labels: Vec<String>) {
    if let Ok(mut l) = LABELS.lock() { *l = labels; }
    if let (Some(t), Ok(m)) = (app.tray_by_id("af"), tray_menu(&app)) { let _ = t.set_menu(Some(m)); }
}

// ---------- Preferencias de la ventana ----------
#[tauri::command]
pub fn win_prefs() -> Value {
    json!({
        "tray": get("tray") == json!(true),
        "auto": autostart(),
        "top": get("top") != json!(false),
        "mini": MINI.load(Ordering::Relaxed),
    })
}
#[tauri::command]
pub fn set_win_pref(app: AppHandle, key: String, on: bool) -> Result<(), String> {
    match key.as_str() {
        "tray" => {
            put("tray", json!(on));
            if on { show_tray(&app); } else { let _ = app.remove_tray_by_id("af"); }
        }
        "auto" => return set_autostart(on),
        "top" => {
            put("top", json!(on));
            if let (true, Some(w)) = (MINI.load(Ordering::Relaxed), main_window(&app)) { let _ = w.set_always_on_top(on); }
        }
        _ => return Err("ajuste desconocido".into()),
    }
    save();
    Ok(())
}

// ---------- Arrancar con Windows (solo si la persona lo enciende) ----------
/// ¿La abrió Windows al iniciar sesión?
fn background() -> bool { std::env::args().any(|a| a == "--segundo-plano") }
#[cfg(windows)]
const RUN: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
#[cfg(windows)]
fn autostart() -> bool {
    use windows::{core::HSTRING, Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ}};
    unsafe { RegGetValueW(HKEY_CURRENT_USER, &HSTRING::from(RUN), &HSTRING::from(format!("Alfa Fang{}", suffix())), RRF_RT_REG_SZ, None, None, None).is_ok() }
}
#[cfg(windows)]
fn set_autostart(on: bool) -> Result<(), String> {
    use windows::{core::HSTRING, Win32::System::Registry::{RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ}};
    let (key, name) = (HSTRING::from(RUN), HSTRING::from(format!("Alfa Fang{}", suffix())));
    let r = if on {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let cmd: Vec<u16> = format!("\"{}\" --segundo-plano", exe.display()).encode_utf16().chain([0]).collect();
        unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, &key, &name, REG_SZ.0, Some(cmd.as_ptr() as *const _), (cmd.len() * 2) as u32) }
    } else if autostart() {
        unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, &key, &name) }
    } else { return Ok(()) };
    r.ok().map_err(|e| e.message())
}
#[cfg(not(windows))]
fn autostart() -> bool { false }
#[cfg(not(windows))]
fn set_autostart(_on: bool) -> Result<(), String> { Err("solo en Windows".into()) }

// ---------- Ventanita ----------
/// Cambia entre la ventana completa y la ventanita. Es la misma ventana: no gasta de más.
#[tauri::command]
pub async fn set_mini(app: AppHandle, on: bool) -> Result<(), String> {
    use tauri::LogicalSize;
    let w = main_window(&app).ok_or("sin ventana")?;
    if on == MINI.load(Ordering::Relaxed) { return Ok(()); }
    if on {
        remember(&w);
        let old = saved_rect(&w, "mini");
        MINI.store(true, Ordering::Relaxed);
        if w.is_maximized().unwrap_or(false) { let _ = w.unmaximize(); }
        let _ = w.set_min_size(Some(LogicalSize::new(300.0, 240.0)));
        let r = old.or_else(|| {   // la primera vez, arriba a la derecha del monitor donde está
            let m = w.current_monitor().ok()??;
            let k = m.scale_factor();
            let (wd, ht) = ((350.0 * k) as i32, (560.0 * k) as i32);
            Some([m.position().x + m.size().width as i32 - wd - (24.0 * k) as i32, m.position().y + (24.0 * k) as i32, wd, ht])
        });
        if let Some(r) = r { place(&w, r); }
        let _ = w.set_always_on_top(get("top") != json!(false));
    } else {
        let (r, big) = (saved_rect(&w, "normal"), get("max") == json!(true));
        MINI.store(false, Ordering::Relaxed);
        let _ = w.set_always_on_top(false);
        let _ = w.set_min_size(Some(LogicalSize::new(900.0, 600.0)));
        match r { Some(r) => place(&w, r), None => { let _ = w.set_size(LogicalSize::new(1280.0, 820.0)); } }
        if big { let _ = w.maximize(); }
    }
    save();
    Ok(())
}

/// Tamaño de la letra y de todo lo que se ve (1.0 es el normal).
#[tauri::command]
pub fn set_zoom(app: AppHandle, to: f64) -> Result<(), String> {
    let w = main_window(&app).ok_or("sin ventana")?;
    w.set_zoom(to.clamp(0.8, 1.6)).map_err(|e| e.to_string())
}
