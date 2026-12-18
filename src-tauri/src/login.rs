// «Iniciar sesión con Warframe»: una ventana con la página oficial de warframe.com.
// Tu contraseña la escribes en la página de Warframe, no en Alfa Fang: la app nunca la lee ni la guarda.
// Cuando ya entraste, la misma página pide tu ID (warframe.com/api/user-data, como si lo abrieras tú)
// y la app se queda solo con ese código de 24 letras y números. Lo demás (correo, nombre) se ignora.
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
    if (done || n++ > 120) return;   // como mucho 10 minutos, cada 5 segundos
    fetch('/api/user-data', {{ credentials: 'include', headers: {{ Accept: 'application/json' }} }})
      .then(function (r) {{ return r.ok ? r.json() : null; }})
      .then(function (j) {{
        var id = j && (j.user_id || j.userId || j.accountId || j.id);
        if (typeof id === 'string' && /^[0-9a-f]{{24}}$/i.test(id)) {{ done = true; location.replace('https://{CATCH}/id?v=' + id); }}
      }}).catch(function () {{}});
  }}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', look); else look();
  setInterval(look, 5000);
}})();"#)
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
    // junto a la ventana principal, en el mismo monitor
    if let Some(m) = app.get_webview_window("main") {
        if let (Ok(p), Ok(f)) = (m.outer_position(), m.scale_factor()) {
            win = win.position(p.x as f64 / f + 60.0, p.y as f64 / f + 40.0);
        }
    }
    let w = win.build().map_err(|e| e.to_string())?;
    let h = app.clone();   // si la cierras sin entrar, Mi cuenta vuelve al botón de siempre
    w.on_window_event(move |e| if let tauri::WindowEvent::Destroyed = e { let _ = h.emit_to("main", "wf-login-closed", ()); });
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
        assert!(!s.contains("password") && !s.contains("input"));
    }
}
