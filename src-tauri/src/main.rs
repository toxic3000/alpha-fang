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
            .set("User-Agent", "AlphaFang/0.0.4")
            .timeout(std::time::Duration::from_secs(12))
            .call()
            .map_err(|e| e.to_string())?
            .into_string()
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Aviso de Windows (por ejemplo, cuando algo termina en la fundición).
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
        .invoke_handler(tauri::generate_handler![wfm_get, notify, copy_text])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Alpha Fang");
}
