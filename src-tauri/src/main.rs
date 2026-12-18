// Sin consola negra detrás de la ventana en la versión final.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_notification::NotificationExt;

mod eelog;
mod login;
mod window;
#[cfg(windows)]
mod ocr;

/// Pide una dirección pública y devuelve el texto. ALPHAFANG_OFFLINE corta la red de verdad, para probar sin internet.
fn agent(secs: u64) -> Result<ureq::Agent, String> {
    let mut b = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(secs));
    if std::env::var("ALPHAFANG_OFFLINE").is_ok() { b = b.proxy(ureq::Proxy::new("127.0.0.1:9").map_err(|e| e.to_string())?); }
    Ok(b.build())
}
fn get(url: &str, secs: u64) -> Result<String, String> {
    agent(secs)?.get(url)
        .set("Accept", "application/json")
        .set("Platform", "pc")
        .set("User-Agent", "AlphaFang/1.1.3")
        .call()
        .map_err(|e| e.to_string())?
        .into_string()
        .map_err(|e| e.to_string())
}

/// Consulta de solo lectura a la API pública de warframe.market.
/// Se hace desde aquí porque su servidor no permite peticiones desde páginas web.
/// Solo acepta rutas `v2/...` con letras, números, `_`, `-` y `/`: nunca otra dirección.
#[tauri::command]
async fn wfm_get(path: String) -> Result<String, String> {
    let valid = path.starts_with("v2/")
        && path.chars().all(|c| c.is_ascii_alphanumeric() || "_-/".contains(c));
    if !valid {
        return Err("ruta no permitida".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        get(&format!("https://api.warframe.market/{path}"), 12)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Tu perfil público de Warframe: lo mismo que ve otro jugador al abrir tu perfil. Solo lectura.
/// El ID va únicamente a los servidores de Warframe. Errores: "id", "wait" (Warframe pide esperar), "noprofile", "net".
#[tauri::command]
async fn profile_get(id: String) -> Result<String, String> {
    if id.len() != 24 || !id.chars().all(|c| c.is_ascii_hexdigit()) { return Err("id".into()); }
    {   // nunca dos pedidos en menos de un minuto, pase lo que pase en la página: Warframe bloquea a quien pide seguido
        static LAST: std::sync::Mutex<Option<std::time::Instant>> = std::sync::Mutex::new(None);
        let mut last = LAST.lock().map_err(|e| e.to_string())?;
        if last.is_some_and(|t| t.elapsed().as_secs() < 60) { return Err("wait".into()); }
        *last = Some(std::time::Instant::now());
    }
    if let Ok(f) = std::env::var("ALPHAFANG_PROFILE_FILE") { return std::fs::read_to_string(f).map_err(|_| "noprofile".to_string()); }
    tauri::async_runtime::spawn_blocking(move || {
        let url = format!("https://api.warframe.com/cdn/getProfileViewingData.php?playerId={}", id.to_ascii_lowercase());
        match agent(25)?.get(&url).set("User-Agent", "AlphaFang/1.1.3").call() {
            Ok(r) => {
                use std::io::Read;
                let mut s = String::new();
                r.into_reader().take(40_000_000).read_to_string(&mut s).map_err(|_| "net".to_string())?;
                if s.trim().is_empty() { Err("noprofile".into()) } else { Ok(s) }
            }
            Err(ureq::Error::Status(403 | 409 | 429 | 503, _)) => Err("wait".into()),
            Err(ureq::Error::Status(_, _)) => Err("noprofile".into()),
            Err(_) => Err("net".into()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Abre en tu navegador una página fija de warframe.com. Nunca otra dirección.
#[tauri::command]
fn open_wf(page: String, id: Option<String>) -> Result<(), String> {
    let url = match (page.as_str(), id) {
        ("user-data", _) => "https://www.warframe.com/api/user-data".to_string(),
        ("profile", Some(id)) if id.len() == 24 && id.chars().all(|c| c.is_ascii_hexdigit()) =>
            format!("https://api.warframe.com/cdn/getProfileViewingData.php?playerId={}", id.to_ascii_lowercase()),
        _ => return Err("enlace no permitido".into()),
    };
    if let Ok(log) = std::env::var("ALPHAFANG_OPEN_LOG") { return std::fs::write(log, &url).map_err(|e| e.to_string()); }
    std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Carpeta de respaldos automáticos: %APPDATA%\AlphaFang\respaldos (ALPHAFANG_BACKUP_DIR para pruebas).
fn backup_dir() -> Result<std::path::PathBuf, String> {
    let dir = match std::env::var("ALPHAFANG_BACKUP_DIR") {
        Ok(p) => std::path::PathBuf::from(p),
        Err(_) => std::path::PathBuf::from(std::env::var("APPDATA").map_err(|e| e.to_string())?).join("AlphaFang").join("respaldos"),
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}
/// Solo nombres propios de respaldo: alpha-fang-<fecha>[...].json, sin rutas.
fn backup_name_ok(name: &str) -> bool {
    name.starts_with("alpha-fang-") && name.ends_with(".json") && name.len() <= 80
        && name.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '.')
        && !name.contains("..")
}
const BACKUP_KEEP: usize = 14;

/// Guarda un respaldo y deja solo los 14 más recientes.
#[tauri::command]
fn backup_write(name: String, text: String) -> Result<(), String> {
    if !backup_name_ok(&name) { return Err("nombre no permitido".into()); }
    if text.len() > 20_000_000 { return Err("respaldo demasiado grande".into()); }
    let dir = backup_dir()?;
    let tmp = dir.join(format!("{name}.tmp"));
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, dir.join(&name)).map_err(|e| e.to_string())?;
    let mut all: Vec<_> = backup_files(&dir);
    all.sort_by(|a, b| b.2.cmp(&a.2));
    for (n, _, _) in all.into_iter().skip(BACKUP_KEEP) { let _ = std::fs::remove_file(dir.join(n)); }
    Ok(())
}
fn backup_files(dir: &std::path::Path) -> Vec<(String, u64, u64)> {
    std::fs::read_dir(dir).map(|it| it.filter_map(|e| {
        let e = e.ok()?;
        let name = e.file_name().into_string().ok()?;
        if !backup_name_ok(&name) { return None; }
        let m = e.metadata().ok()?;
        let t = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as u64;
        Some((name, m.len(), t))
    }).collect()).unwrap_or_default()
}
/// Respaldos guardados: (nombre, tamaño, fecha en ms), del más nuevo al más viejo.
#[tauri::command]
fn backup_list() -> Result<Vec<(String, u64, u64)>, String> {
    let mut all = backup_files(&backup_dir()?);
    all.sort_by(|a, b| b.2.cmp(&a.2));
    Ok(all)
}
#[tauri::command]
fn backup_read(name: String) -> Result<String, String> {
    if !backup_name_ok(&name) { return Err("nombre no permitido".into()); }
    std::fs::read_to_string(backup_dir()?.join(name)).map_err(|e| e.to_string())
}
/// Abre la carpeta de respaldos en el Explorador.
#[tauri::command]
fn backup_open() -> Result<(), String> {
    let dir = backup_dir()?;
    std::process::Command::new("explorer").arg(dir).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Mundo en vivo (datos públicos de la comunidad, api.warframestat.us). Solo lectura.
/// Lo pide el programa porque el servicio rechaza pedidos que vienen de una página web (cabecera Origin).
#[tauri::command]
async fn world_get() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        get("https://api.warframestat.us/pc/?language=en", 15)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Abre un objeto de warframe.market en el navegador de la persona. Solo acepta slugs (letras, números, _ y -).
/// ALPHAFANG_OPEN_LOG permite probar sin abrir el navegador: escribe la dirección en ese archivo.
#[tauri::command]
fn open_market(slug: String) -> Result<(), String> {
    let ok = !slug.is_empty() && slug.len() <= 120
        && slug.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-');
    if !ok { return Err("enlace no permitido".into()); }
    let url = format!("https://warframe.market/items/{slug}");
    if let Ok(log) = std::env::var("ALPHAFANG_OPEN_LOG") {
        return std::fs::write(log, &url).map_err(|e| e.to_string());
    }
    std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", &url])
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Aviso de Windows (por ejemplo, cuando algo termina en la fundición).
/// Ruta de EE.log (el registro que el propio juego escribe). ALPHAFANG_EELOG permite probar con otro archivo.
fn ee_log_path() -> Option<std::path::PathBuf> {
    if let Ok(p) = std::env::var("ALPHAFANG_EELOG") { return Some(p.into()); }
    std::env::var("LOCALAPPDATA").ok().map(|d| std::path::PathBuf::from(d).join("Warframe").join("EE.log"))
}

/// Lee lo nuevo de EE.log desde `offset`, SOLO EN MODO LECTURA, y devuelve únicamente los eventos
/// que nos interesan (nunca el texto del registro): (encontrado, nuevo_offset, eventos).
/// Sin offset, empieza desde el final (ignora lo viejo).
#[tauri::command]
async fn eelog_poll(offset: Option<u64>) -> Result<(bool, u64, Vec<String>), String> {
    use std::io::{Read, Seek, SeekFrom};
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = ee_log_path() else { return Ok((false, 0, vec![])) };
        let Ok(mut f) = std::fs::File::open(&path) else { return Ok((false, 0, vec![])) };
        let len = f.metadata().map_err(|e| e.to_string())?.len();
        let start = match offset {
            None => return Ok((true, len, vec![])),
            Some(o) if o > len => 0, // el juego empezó un registro nuevo
            Some(o) => o,
        };
        let want = (len - start).min(8 * 1024 * 1024) as usize;
        let mut buf = vec![0u8; want];
        f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
        f.read_exact(&mut buf).map_err(|e| e.to_string())?;
        // Solo líneas completas; lo que quede a medias se lee en la siguiente vuelta.
        let Some(last) = buf.iter().rposition(|&b| b == b'\n') else { return Ok((true, start, vec![])) };
        let text = String::from_utf8_lossy(&buf[..=last]);
        let mut events = vec![];
        for line in text.lines() {
            if let Some(e) = eelog::classify(line) { events.push(e); }
        }
        Ok((true, start + last as u64 + 1, events))
    }).await.map_err(|e| e.to_string())?
}

/// Lee los nombres de la pantalla de recompensas (OCR de Windows sobre la ventana de Warframe).
#[tauri::command]
async fn reward_ocr() -> Result<Vec<(String, f32, f32, f32, f32)>, String> {
    #[cfg(windows)]
    { tauri::async_runtime::spawn_blocking(ocr::read_reward_screen).await.map_err(|e| e.to_string())? }
    #[cfg(not(windows))]
    { Err("solo en Windows".into()) }
}

/// Lee los nombres que se ven en la ventana de Warframe (carga rápida; solo mientras la persona la tiene encendida).
#[tauri::command]
async fn names_ocr() -> Result<Vec<(String, f32, f32, f32, f32)>, String> {
    #[cfg(windows)]
    { tauri::async_runtime::spawn_blocking(ocr::read_names).await.map_err(|e| e.to_string())? }
    #[cfg(not(windows))]
    { Err("solo en Windows".into()) }
}

/// Revisión previa a jugar: (¿existe EE.log?, qué impide ver el juego o "", tamaño de la ventana, idioma del OCR).
/// Con `look` toma además una captura de prueba, que no se guarda.
#[tauri::command]
async fn game_check(look: bool) -> Result<(bool, String, String, String), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let log = ee_log_path().is_some_and(|p| p.is_file());
        #[cfg(windows)]
        let (win, size, lang) = ocr::check(look);
        #[cfg(not(windows))]
        let (win, size, lang) = { let _ = look; ("solo en Windows".to_string(), String::new(), String::new()) };
        (log, win, size, lang)
    }).await.map_err(|e| e.to_string())
}

/// Copia texto al portapapeles de Windows (solo escribe; nunca lo lee). ALPHAFANG_COPY_LOG: en pruebas, a un archivo.
#[tauri::command]
async fn copy_text(text: String) -> Result<(), String> {
    if let Ok(log) = std::env::var("ALPHAFANG_COPY_LOG") { return std::fs::write(log, text).map_err(|e| e.to_string()); }
    tauri::async_runtime::spawn_blocking(move || {
        arboard::Clipboard::new().and_then(|mut c| c.set_text(text)).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
fn notify(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

fn main() {
    if !window::only_one() { return; }   // ya estaba abierta: se muestra esa
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| { window::start(app.handle()); Ok(()) })
        .on_window_event(window::on_event)
        .invoke_handler(tauri::generate_handler![wfm_get, world_get, profile_get, open_wf, login::wf_login, notify, copy_text, eelog_poll, open_market, backup_write, backup_list, backup_read, backup_open, reward_ocr, names_ocr, game_check, window::win_prefs, window::set_win_pref, window::tray_labels, window::set_mini, window::set_zoom])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Alpha Fang");
}
