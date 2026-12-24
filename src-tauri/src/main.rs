// Sin consola negra detrás de la ventana en la versión final.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_notification::NotificationExt;

mod eelog;
mod hotkey;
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
        .set("User-Agent", "AlfaFang/2.0.0")
        .call()
        .map_err(|e| e.to_string())?
        .into_string()
        .map_err(|e| e.to_string())
}

fn wfm_slug(s: &str) -> bool {
    !s.is_empty() && s.len() <= 120 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}
/// Cada parámetro permitido trae su propia regla; ninguno se repite ni va vacío. `need` son los obligatorios.
fn wfm_query(q: &str, need: &[&str], rule: fn(&str, &str) -> bool) -> bool {
    let mut seen: Vec<&str> = vec![];
    for pair in q.split('&') {
        let Some((k, v)) = pair.split_once('=') else { return false };
        if seen.contains(&k) || !rule(k, v) { return false; }
        seen.push(k);
    }
    need.iter().all(|k| seen.contains(k))
}
/// Lista cerrada de lo que se puede pedir a warframe.market. Nunca otra dirección ni otro parámetro:
/// `v2/...`, `v2/orders/item/<slug>/top?rank=&subtype=&amberStars=&cyanStars=`, `v1/items/<slug>/statistics` y `v1/auctions/search` (solo Rivens).
/// tools/dev_server.py sigue las mismas reglas; los ejemplos están en tools/fixtures/wfm-paths.json.
fn wfm_path_ok(path: &str) -> bool {
    fn num(v: &str, max: usize) -> bool { !v.is_empty() && v.len() <= max && v.chars().all(|c| c.is_ascii_digit()) }
    fn word(v: &str, extra: &str) -> bool {
        !v.is_empty() && v.len() <= 120 && v.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || extra.contains(c))
    }
    // Hay atributos con una diagonal en su nombre: solo así, entre guiones bajos («base_damage_/_melee_damage»).
    fn stats(v: &str) -> bool { v.split(',').count() <= 3 && v.split(',').all(|s| s.len() <= 120 && s.split("_/_").all(|w| word(w, ""))) }
    let (route, query) = match path.split_once('?') { Some((r, q)) => (r, Some(q)), None => (path, None) };
    let seg: Vec<&str> = route.split('/').collect();
    match (seg.as_slice(), query) {
        (["v2", rest @ ..], None) => !rest.is_empty() && rest.iter().all(|s| wfm_slug(s)),
        (["v2", "orders", "item", slug, "top"], Some(q)) => wfm_slug(slug)
            && wfm_query(q, &[], |k, v| match k { "rank" | "amberStars" | "cyanStars" => num(v, 2), "subtype" => word(v, ""), _ => false }),
        (["v1", "items", slug, "statistics"], None) => wfm_slug(slug),
        (["v1", "auctions", "search"], Some(q)) => wfm_query(q, &["type", "weapon_url_name"], |k, v| match k {
            "type" => v == "riven",
            "weapon_url_name" => word(v, "()-"),
            "positive_stats" | "negative_stats" => stats(v),
            "sort_by" => ["price_asc", "price_desc", "positive_attr_asc", "positive_attr_desc"].contains(&v),
            "buyout_policy" => ["direct", "with"].contains(&v),
            "polarity" => ["any", "madurai", "vazarin", "naramon", "zenurik"].contains(&v),
            "re_rolls_min" | "re_rolls_max" => num(v, 4),
            "mastery_rank_max" => num(v, 2),
            _ => false,
        }),
        _ => false,
    }
}

/// Consulta de solo lectura a la API pública de warframe.market, con la lista cerrada de `wfm_path_ok`.
/// Se hace desde aquí porque su servidor no permite peticiones desde páginas web.
#[tauri::command]
async fn wfm_get(path: String) -> Result<String, String> {
    if !wfm_path_ok(&path) { return Err("ruta no permitida".into()); }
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
        match agent(25)?.get(&url).set("User-Agent", "AlfaFang/2.0.0").call() {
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
        ("home", _) => "https://www.warframe.com/".to_string(),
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

/// La página de un objeto (letras, números, _ y -) o, sin objeto, la portada. Nunca otra dirección.
fn market_url(slug: &str) -> Option<String> {
    if slug.is_empty() { return Some("https://warframe.market/".into()); }
    // Un anuncio de Riven («auction/» y su número) o una búsqueda de Rivens, con las mismas reglas que la consulta.
    if let Some(id) = slug.strip_prefix("auction/") {
        let ok = id.len() == 24 && id.chars().all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c));
        return ok.then(|| format!("https://warframe.market/{slug}"));
    }
    if slug.starts_with("auctions/search?") { return wfm_path_ok(&format!("v1/{slug}")).then(|| format!("https://warframe.market/{slug}")); }
    let ok = wfm_slug(slug) && !slug.chars().any(|c| c.is_ascii_uppercase());
    ok.then(|| format!("https://warframe.market/items/{slug}"))
}
/// Abre warframe.market en el navegador de la persona.
/// ALPHAFANG_OPEN_LOG permite probar sin abrir el navegador: escribe la dirección en ese archivo.
#[tauri::command]
fn open_market(slug: String) -> Result<(), String> {
    let url = market_url(&slug).ok_or("enlace no permitido")?;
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
/// que nos interesan (cuáles son está en eelog.rs): (encontrado, nuevo_offset, eventos).
/// Sin offset, empieza desde el final (ignora lo viejo); del principio solo toma la hora en que abrió el juego y su idioma.
#[tauri::command]
async fn eelog_poll(offset: Option<u64>) -> Result<(bool, u64, Vec<String>), String> {
    use std::io::{Read, Seek, SeekFrom};
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = ee_log_path() else { return Ok((false, 0, vec![])) };
        let Ok(mut f) = std::fs::File::open(&path) else { return Ok((false, 0, vec![])) };
        let len = f.metadata().map_err(|e| e.to_string())?.len();
        let start = match offset {
            None => {
                let mut top = vec![];
                f.take(64 * 1024).read_to_end(&mut top).map_err(|e| e.to_string())?;
                return Ok((true, len, eelog::head(&top)));
            }
            Some(o) if o > len => 0, // el juego empezó un registro nuevo
            Some(o) => o,
        };
        let want = (len - start).min(8 * 1024 * 1024) as usize;
        let mut buf = vec![0u8; want];
        f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
        f.read_exact(&mut buf).map_err(|e| e.to_string())?;
        // Solo líneas completas; lo que quede a medias se lee en la siguiente vuelta.
        let Some(last) = buf.iter().rposition(|&b| b == b'\n') else { return Ok((true, start, vec![])) };
        let (events, read) = eelog::scan(&buf[..=last]);
        Ok((true, start + read as u64, events))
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

/// Lee la carta de un Riven (o las dos de la pantalla de ciclar): una sola captura de la ventana de Warframe, cuando la persona lo pide.
/// Devuelve dos lecturas de la misma captura; app/js/riven-read.js las compara y dice qué quedó dudoso.
#[tauri::command]
async fn riven_ocr() -> Result<Vec<Vec<(String, f32, f32, f32, f32)>>, String> {
    #[cfg(windows)]
    { tauri::async_runtime::spawn_blocking(ocr::read_riven).await.map_err(|e| e.to_string())? }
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
        .invoke_handler(tauri::generate_handler![wfm_get, world_get, profile_get, open_wf, login::wf_login, notify, copy_text, eelog_poll, open_market, backup_write, backup_list, backup_read, backup_open, reward_ocr, names_ocr, riven_ocr, hotkey::riven_key, game_check, window::win_prefs, window::set_win_pref, window::tray_labels, window::set_mini, window::set_zoom])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Alfa Fang");
}

#[cfg(test)]
mod tests {
    use super::*;
    fn cases() -> serde_json::Value { serde_json::from_str(include_str!("../../tools/fixtures/wfm-paths.json")).unwrap() }
    fn list(v: &serde_json::Value) -> Vec<String> { v.as_array().unwrap().iter().map(|x| x.as_str().unwrap().to_string()).collect() }

    #[test]
    fn rutas_de_warframe_market() {
        let c = cases();
        for p in list(&c["ok"]) { assert!(wfm_path_ok(&p), "debía pasar: {p}"); }
        for p in list(&c["bad"]) { assert!(!wfm_path_ok(&p), "no debía pasar: {p}"); }
        assert!(!wfm_path_ok(&format!("v2/{}", "a".repeat(121))));
    }
    #[test]
    fn enlaces_de_warframe_market() {
        let c = cases();
        for (slug, url) in c["open"].as_object().unwrap() { assert_eq!(market_url(slug).as_deref(), url.as_str()); }
        for s in list(&c["openBad"]) { assert_eq!(market_url(&s), None, "no debía pasar: {s}"); }
    }
}
