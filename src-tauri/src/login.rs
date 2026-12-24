// «Iniciar sesión con Warframe»: una ventana con la página oficial de warframe.com.
// Tu contraseña la escribes en la página de Warframe, no en Alfa Fang: la app nunca la lee ni la guarda.
// Cuando ya entraste, warframe.com deja tu ID en la cookie «user-info» de esa ventana: la app la lee,
// se queda solo con el código de 24 letras y números y cierra la ventana. Lo demás (correo, nombre) se ignora.
// (La página vieja warframe.com/api/user-data ya no existe: responde 404.)
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "wflogin";
/// Dirección a la que salta la página cuando encontró tu ID. `.invalid` nunca existe: la app la detiene antes de salir.
const CATCH: &str = "alfafang.invalid";

/// warframe.com, o una página de prueba local con ALPHAFANG_WF_BASE (solo 127.0.0.1).
fn base() -> String {
    match std::env::var("ALPHAFANG_WF_BASE") {
        Ok(b) if b.starts_with("http://127.0.0.1:") => b.trim_end_matches('/').to_string(),
        _ => "https://www.warframe.com".into(),
    }
}

/// Corre dentro de la página de warframe.com: pregunta por tu ID y, si ya entraste, salta a CATCH con él.
/// No toca el formulario ni lee lo que escribes: solo pide /api/user-data, igual que si lo abrieras tú.
fn script(host: &str) -> String {
    format!(r#"(function () {{
  if (location.host !== {host:?} || window.top !== window) return;
  var n = 0, done = false;
  function look() {{
    if (done || n++ > 300) return;   // como mucho 10 minutos, cada 2 segundos
    var c = document.cookie.split(/;\s*/).filter(function (x) {{ return x.indexOf('user-info=') === 0; }})[0];
    if (!c) return;
    var v = c.slice(10); try {{ v = decodeURIComponent(v); }} catch (e) {{}}
    var m = /user_?id\W+([0-9a-f]{{24}})/i.exec(v);
    if (m) {{ done = true; location.replace('https://{CATCH}/id?v=' + m[1]); }}
  }}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', look); else look();
  setInterval(look, 2000);
}})();"#)
}

/// Saca tu ID del valor de la cookie «user-info» (JSON, a veces con %XX): el código tras «user_id».
pub(crate) fn id_from_cookie(raw: &str) -> Option<String> {
    let mut v = String::new();
    let b = raw.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Some(x) = raw.get(i + 1..i + 3).and_then(|h| u8::from_str_radix(h, 16).ok()) { v.push(x as char); i += 3; continue; }
        }
        v.push(b[i] as char); i += 1;
    }
    let low = v.to_ascii_lowercase();
    let at = low.find("user_id").or_else(|| low.find("userid"))?;
    let rest: Vec<char> = low[at..].chars().collect();
    let mut run = String::new();
    for c in rest.into_iter().skip(6) {
        if c.is_ascii_hexdigit() { run.push(c); if run.len() == 24 { return Some(run); } }
        else if !run.is_empty() { run.clear(); }
    }
    None
}

/// Lo que WebView2 recibe al arrancar, tomado de la ventana principal (tauri.conf.json): las ventanas que comparten
/// carpeta de datos deben llevar lo mismo, o la segunda no se puede crear.
fn browser_args(c: &tauri::Config) -> Option<&str> { c.app.windows.iter().find(|w| w.label == "main")?.additional_browser_args.as_deref() }

fn of_warframe(domain: &str) -> bool { let d = domain.trim_start_matches('.'); d == "warframe.com" || d.ends_with(".warframe.com") }
/// Hasta la 2.0 la sesión de warframe.com se quedaba guardada en la app: la borra. true si ya no queda nada.
/// Se llama desde un hilo aparte: en Windows, leer cookies en el principal lo traba.
pub fn forget_old(app: &AppHandle) -> bool {
    let Some(w) = app.get_webview_window("main") else { return false };
    let ours = || w.cookies().map(|cs| cs.into_iter().filter(|c| c.domain().is_some_and(of_warframe)).collect::<Vec<_>>());
    let Ok(old) = ours() else { return false };
    for c in old {
        let mut dotted = c.clone();   // Cookie quita un punto del dominio al leerlo; con dos, llega «.warframe.com», que es como se guardó
        dotted.set_domain(format!("..{}", c.domain().unwrap_or_default()));
        let _ = w.delete_cookie(dotted);
        let _ = w.delete_cookie(c);
    }
    ours().is_ok_and(|l| l.is_empty())
}

fn valid(id: &str) -> bool { id.len() == 24 && id.chars().all(|c| c.is_ascii_hexdigit()) }

/// Abre (o trae al frente) la ventana para iniciar sesión, junto a la de Alfa Fang.
#[tauri::command]
pub async fn wf_login(app: AppHandle, title: String) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(LABEL) { let _ = w.unminimize(); return w.set_focus().map_err(|e| e.to_string()); }
    let b = base();
    let host = b.split("://").nth(1).unwrap_or("").to_string();
    let url = format!("{b}/login").parse().map_err(|_| "dirección".to_string())?;
    let handle = app.clone();
    let mut win = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::External(url))
        .title(title)
        .incognito(true)   // la sesión se olvida al cerrar la ventana: así «Desconectar» de verdad desconecta y puedes entrar con otra cuenta
        .inner_size(520.0, 760.0)
        .min_inner_size(420.0, 560.0)
        .initialization_script(&script(&host))
        .on_navigation(move |u| {
            if u.host_str() != Some(CATCH) { return true; }
            let id = u.query_pairs().find(|(k, _)| k == "v").map(|(_, v)| v.to_ascii_lowercase());
            if let Some(id) = id.filter(|i| valid(i)) {
                let _ = handle.emit_to("main", "wf-id", id);
            }
            let h = handle.clone();   // se cierra fuera de este aviso, para no trabar la ventana
            tauri::async_runtime::spawn(async move { if let Some(w) = h.get_webview_window(LABEL) { let _ = w.close(); } });
            false
        });
    if let Some(a) = browser_args(app.config()) { win = win.additional_browser_args(a); }
    // junto a la ventana principal, en el mismo monitor
    if let Some(m) = app.get_webview_window("main") {
        if let (Ok(p), Ok(f)) = (m.outer_position(), m.scale_factor()) {
            win = win.position(p.x as f64 / f + 60.0, p.y as f64 / f + 40.0);
        }
    }
    let w = win.build().map_err(|e| e.to_string())?;
    let h = app.clone();   // si la cierras sin entrar, Mi cuenta vuelve al botón de siempre
    w.on_window_event(move |e| if let tauri::WindowEvent::Destroyed = e { let _ = h.emit_to("main", "wf-login-closed", ()); });
    // Cada 2 segundos mira si ya entraste: la cookie «user-info» de warframe.com trae tu ID.
    // En su propio hilo, porque en Windows leer cookies desde un aviso traba la ventana.
    let h = app.clone();
    let site: tauri::Url = format!("{b}/").parse().map_err(|_| "dirección".to_string())?;
    std::thread::spawn(move || {
        for _ in 0..300 {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let Some(w) = h.get_webview_window(LABEL) else { return };
            let id = w.cookies_for_url(site.clone()).ok()
                .and_then(|cs| cs.iter().filter(|c| c.name() == "user-info").find_map(|c| id_from_cookie(c.value())));
            if let Some(id) = id.filter(|i| valid(i)) {
                let _ = h.emit_to("main", "wf-id", id);
                let _ = w.close();
                return;
            }
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn solo_ids_validos() {
        assert!(valid("5a1b2c3d4e5f60718293a4b5"));
        assert!(!valid("5a1b2c3d4e5f60718293a4b"));
        assert!(!valid("zz1b2c3d4e5f60718293a4b5"));
    }
    #[test]
    fn el_script_solo_corre_en_warframe() {
        let s = script("www.warframe.com");
        assert!(s.contains("location.host !== \"www.warframe.com\""));
        assert!(s.contains("https://alfafang.invalid/id?v="));
        assert!(s.contains("user-info="));
        assert!(!s.contains("password") && !s.contains("input"));
    }
    #[test]
    fn id_de_la_cookie() {
        let id = "5a1b2c3d4e5f60718293a4b5";
        assert_eq!(id_from_cookie(&format!(r#"{{"user_id":"{id}","name":"x"}}"#)).as_deref(), Some(id));
        assert_eq!(id_from_cookie(&format!("%7B%22user_id%22%3A%22{}%22%7D", id.to_uppercase())).as_deref(), Some(id));
        assert_eq!(id_from_cookie(r#"{"name":"5a1b2c3d4e5f60718293a4b5"}"#), None);
        assert_eq!(id_from_cookie(r#"{"user_id":"123"}"#), None);
        // un «%» suelto junto a una letra de varios bytes no debe cerrar la app
        assert_eq!(id_from_cookie("100%€"), None);
        assert_eq!(id_from_cookie(&format!(r#"{{"n":"5%añ","user_id":"{id}"}}"#)).as_deref(), Some(id));
    }
    #[test]
    fn solo_cookies_de_warframe() {
        for d in ["warframe.com", ".warframe.com", "www.warframe.com"] { assert!(of_warframe(d), "{d}"); }
        for d in ["warframe.market", "cdn.warframestat.us", "nowarframe.com", "warframe.com.mx", ""] { assert!(!of_warframe(d), "{d}"); }
        let mut c = tauri::webview::Cookie::new("a", "b");
        c.set_domain("..warframe.com");
        assert_eq!(c.domain(), Some(".warframe.com"));
    }
    /// Con la ventana tapada, minimizada o junto al reloj los avisos siguen a tiempo; y se conserva lo que wry pone de fábrica.
    #[test]
    fn argumentos_del_navegador() {
        let c: tauri::Config = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let a: Vec<&str> = browser_args(&c).unwrap().split(' ').collect();
        for f in ["--autoplay-policy=no-user-gesture-required", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"] { assert!(a.contains(&f), "falta {f}"); }
        let off: Vec<&str> = a.iter().filter_map(|x| x.strip_prefix("--disable-features=")).collect();
        assert_eq!(off.len(), 1, "si se repite, solo vale el último");
        for f in ["msWebOOUI", "msPdfOOUI", "msSmartScreenProtection", "IntensiveWakeUpThrottling"] { assert!(off[0].split(',').any(|x| x == f), "falta {f}"); }
    }
}
