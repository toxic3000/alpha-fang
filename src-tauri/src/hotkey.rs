//! Atajo de teclado para leer un Riven sin salir del juego. Apagado hasta que la persona lo enciende.
//! Windows avisa cuando se oprime esa combinación y ninguna otra: aquí no se lee el teclado ni se mandan teclas.
//! Se piden Ctrl y Alt juntas porque Windows no le pasa al juego la combinación apartada: así nunca le quita una tecla suya.
use tauri::{AppHandle, Emitter};

const ALT: u32 = 1;
const CTRL: u32 = 2;
const SHIFT: u32 = 4;
const NOREPEAT: u32 = 0x4000;

/// «Ctrl+Alt+R» → (modificadores, tecla). Solo Ctrl+Alt (con o sin Shift) y una letra o F1 a F11.
/// Fuera: Q y E (Ctrl+Alt es AltGr: @ y €), F4 (cierra ventanas) y F12 (Windows la aparta).
fn parse(combo: &str) -> Option<(u32, u32)> {
    let (mut mods, mut key) = (0, None);
    for part in combo.split('+').map(|p| p.trim().to_ascii_uppercase()) {
        let m = match part.as_str() { "CTRL" => CTRL, "ALT" => ALT, "SHIFT" => SHIFT, _ => 0 };
        if m != 0 { if mods & m != 0 || key.is_some() { return None; } mods |= m; continue; }
        if key.is_some() { return None; }
        let b = part.as_bytes();
        key = Some(match b {
            [c] if c.is_ascii_uppercase() && !b"QE".contains(c) => *c as u32,
            [b'F', n @ ..] if !n.is_empty() && n[0] != b'0' => match part[1..].parse::<u32>().ok()? { f @ (1..=3 | 5..=11) => 0x6F + f, _ => return None },
            _ => return None,
        });
    }
    (mods & (CTRL | ALT) == CTRL | ALT).then_some((mods, key?))
}

#[cfg(windows)]
mod win {
    use std::sync::{mpsc, Mutex};
    use windows::Win32::{Foundation::{LPARAM, WPARAM}, System::Threading::GetCurrentThreadId, UI::WindowsAndMessaging::{GetMessageW, PostThreadMessageW, MSG, WM_HOTKEY, WM_QUIT}};
    #[link(name = "user32")]
    extern "system" {
        fn RegisterHotKey(hwnd: *mut core::ffi::c_void, id: i32, mods: u32, vk: u32) -> i32;
        fn UnregisterHotKey(hwnd: *mut core::ffi::c_void, id: i32) -> i32;
    }
    /// El hilo que espera el atajo, si hay uno encendido.
    static ON: Mutex<Option<(u32, std::thread::JoinHandle<()>)>> = Mutex::new(None);

    pub fn set(key: Option<(u32, u32)>, hit: impl Fn() + Send + 'static) -> Result<(), String> {
        let mut on = ON.lock().map_err(|e| e.to_string())?;
        if let Some((id, h)) = on.take() {   // primero se suelta el anterior
            let _ = unsafe { PostThreadMessageW(id, WM_QUIT, WPARAM(0), LPARAM(0)) };
            let _ = h.join();
        }
        let Some((mods, vk)) = key else { return Ok(()) };
        let (tx, rx) = mpsc::channel();
        let h = std::thread::spawn(move || unsafe {
            let ok = RegisterHotKey(std::ptr::null_mut(), 1, mods | super::NOREPEAT, vk) != 0;
            let _ = tx.send(ok.then(|| GetCurrentThreadId()));
            if !ok { return; }
            let mut m = MSG::default();
            while GetMessageW(&mut m, None, 0, 0).0 > 0 { if m.message == WM_HOTKEY { hit(); } }
            UnregisterHotKey(std::ptr::null_mut(), 1);
        });
        match rx.recv() {
            Ok(Some(id)) => { *on = Some((id, h)); Ok(()) }
            _ => Err("Otro programa ya usa ese atajo".into()),
        }
    }
}

/// Enciende el atajo («Ctrl+Alt+R»), lo cambia o, con texto vacío, lo apaga. Al oprimirlo, la página recibe «af-riven-key».
/// No se guarda aquí: la app lo vuelve a pedir al abrir si la persona lo tiene encendido.
#[tauri::command]
pub async fn riven_key(app: AppHandle, combo: String) -> Result<(), String> {
    let key = if combo.is_empty() { None } else { Some(parse(&combo).ok_or("Usa Ctrl + Alt y una letra (menos Q y E) o una tecla F")?) };
    #[cfg(windows)]
    { tauri::async_runtime::spawn_blocking(move || win::set(key, move || { let _ = app.emit("af-riven-key", ()); })).await.map_err(|e| e.to_string())? }
    #[cfg(not(windows))]
    { let _ = (app, key); Err("solo en Windows".into()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn combinaciones() {
        assert_eq!(parse("Ctrl+Alt+R"), Some((CTRL | ALT, 'R' as u32)));
        assert_eq!(parse("ctrl + alt + shift + f11"), Some((CTRL | ALT | SHIFT, 0x7A)));
        assert_eq!(parse("Ctrl+Alt+F1"), Some((CTRL | ALT, 0x70)));
        for bad in ["", "R", "Ctrl+R", "Alt+R", "Ctrl+Shift+W", "Ctrl+Alt", "Ctrl+Alt+Q", "Ctrl+Alt+E", "Ctrl+Alt+1", "Ctrl+Alt+F4", "Ctrl+Alt+F12", "Ctrl+Alt+F01",
            "Ctrl+Alt+F+1", "Ctrl+Ctrl+Alt+R", "Ctrl+R+Alt", "Ctrl+Alt+R+T", "Ctrl+Alt+Ñ", "Ctrl+Alt+Del", "Ctrl+Alt+F-1"] {
            assert_eq!(parse(bad), None, "no debía pasar: {bad}");
        }
    }
    /// Aparta y suelta la combinación de ALPHAFANG_HOTKEY un instante (sin esa variable no hace nada). No oprime nada.
    #[cfg(windows)]
    #[test]
    fn aparta_y_suelta() {
        let Ok(c) = std::env::var("ALPHAFANG_HOTKEY") else { return };
        let k = parse(&c);
        assert!(k.is_some());
        for _ in 0..3 { win::set(k, || {}).unwrap(); }   // cambiarlo por el mismo: el anterior ya se soltó
        win::set(None, || {}).unwrap();
        win::set(None, || {}).unwrap();
    }
}
