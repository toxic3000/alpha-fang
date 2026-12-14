// Sin consola negra detrás de la ventana en la versión final.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_notification::NotificationExt;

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
        ureq::get(&format!("https://api.warframe.market/{path}"))
            .set("Accept", "application/json")
            .set("Platform", "pc")
            .set("User-Agent", "AlphaFang/0.0.8")
            .timeout(std::time::Duration::from_secs(12))
            .call()
            .map_err(|e| e.to_string())?
            .into_string()
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Mundo en vivo (datos públicos de la comunidad, api.warframestat.us). Solo lectura.
/// Lo pide el programa porque el servicio rechaza pedidos que vienen de una página web (cabecera Origin).
#[tauri::command]
async fn world_get() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        ureq::get("https://api.warframestat.us/pc/?language=en")
            .set("Accept", "application/json")
            .set("User-Agent", "AlphaFang/0.0.8")
            .timeout(std::time::Duration::from_secs(15))
            .call()
            .map_err(|e| e.to_string())?
            .into_string()
            .map_err(|e| e.to_string())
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
            if line.contains("Relic rewards initialized") { events.push("screen".to_string()); }
            else if line.contains("ProjectionRewardChoice.lua: Got rewards") { events.push("picked".to_string()); }
        }
        Ok((true, start + last as u64 + 1, events))
    }).await.map_err(|e| e.to_string())?
}

/// Copia texto al portapapeles de Windows (solo escribe; nunca lo lee).
#[tauri::command]
async fn copy_text(text: String) -> Result<(), String> {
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
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![wfm_get, world_get, notify, copy_text, eelog_poll, open_market])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Alpha Fang");
}
