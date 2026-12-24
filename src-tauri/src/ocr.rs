//! Lee con el OCR que trae Windows la pantalla de recompensas de fisura, los nombres de una cuadrícula y la carta de un Riven.
//! Solo mira los píxeles de la ventana de Warframe en ese momento (como una captura de pantalla):
//! no toca el juego, su memoria ni sus archivos. La imagen no se guarda ni sale de la PC.
use windows::core::w;
use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::{Buffer, DataReader, DataWriter};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, GetAncestor, GetClientRect, GetWindowThreadProcessId, IsIconic, SetWindowDisplayAffinity, WindowFromPoint, GA_ROOT, WDA_EXCLUDEFROMCAPTURE, WDA_NONE};

/// Una línea leída: texto y su caja, en fracciones de la ventana (0..1).
pub type Line = (String, f32, f32, f32, f32);

/// La ventana de Warframe, si se ve completa: dónde empieza en la pantalla, cuánto mide y qué ventana nuestra tiene encima.
fn find_warframe() -> Result<(POINT, i32, i32, Option<HWND>), String> {
    unsafe {
        let hwnd = FindWindowW(None, w!("Warframe")).map_err(|_| "Warframe no está abierto".to_string())?;
        if IsIconic(hwnd).as_bool() { return Err("Warframe está minimizado".into()); }
        let mut rc = RECT::default();
        GetClientRect(hwnd, &mut rc).map_err(|e| e.to_string())?;
        let mut tl = POINT { x: 0, y: 0 };
        let _ = ClientToScreen(hwnd, &mut tl);
        let (w, h) = (rc.right - rc.left, rc.bottom - rc.top);
        if w < 200 || h < 200 { return Err("ventana demasiado chica".into()); }
        // Lo que se copia es la pantalla: si otra ventana tapa el juego se leería esa ventana y se marcarían
        // piezas que no te salieron. La ventanita de Alfa Fang sí puede ir encima: se quita de la copia.
        let (mut other, n, mut ours) = (0, 8, None);
        for gy in 0..n { for gx in 0..n {
            let p = POINT { x: tl.x + w * (2 * gx + 1) / (2 * n), y: tl.y + h * (2 * gy + 1) / (2 * n) };
            let top = GetAncestor(WindowFromPoint(p), GA_ROOT);
            if top == hwnd { continue; }
            let mut pid = 0u32;
            GetWindowThreadProcessId(top, Some(&mut pid));
            if pid == std::process::id() { ours = Some(top); continue; }
            other += 1;
        } }
        if other > n * n / 8 { return Err("Otra ventana tapa a Warframe".into()); }
        Ok((tl, w, h, ours))
    }
}

/// Píxeles BGRA de la ventana de Warframe.
fn capture_warframe() -> Result<(i32, i32, Vec<u8>), String> {
    let (tl, w, h, ours) = find_warframe()?;
    unsafe {
        // Alfa Fang sale de la copia solo durante este instante; en tu pantalla no cambia nada.
        if let Some(o) = ours {
            SetWindowDisplayAffinity(o, WDA_EXCLUDEFROMCAPTURE).map_err(|_| "Otra ventana tapa a Warframe".to_string())?;
            std::thread::sleep(std::time::Duration::from_millis(80));   // lo que tarda Windows en redibujar
        }
        let screen = GetDC(None);
        let mem = CreateCompatibleDC(Some(screen));
        let bmp = CreateCompatibleBitmap(screen, w, h);
        let old = SelectObject(mem, bmp.into());
        let ok = BitBlt(mem, 0, 0, w, h, Some(screen), tl.x, tl.y, SRCCOPY);
        if let Some(o) = ours { let _ = SetWindowDisplayAffinity(o, WDA_NONE); }
        let mut bi = BITMAPINFO::default();
        bi.bmiHeader = BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h,
            biPlanes: 1, biBitCount: 32, biCompression: BI_RGB.0, ..Default::default()
        };
        let mut buf = vec![0u8; (w * h * 4) as usize];
        GetDIBits(mem, bmp, 0, h as u32, Some(buf.as_mut_ptr() as _), &mut bi, DIB_RGB_COLORS);
        SelectObject(mem, old);
        let _ = DeleteObject(bmp.into());
        let _ = DeleteDC(mem);
        ReleaseDC(None, screen);
        ok.map_err(|e| e.to_string())?;
        if is_black(&buf) { return Err("La captura salió negra. Pon Warframe en ventana sin bordes".into()); }
        Ok((w, h, buf))
    }
}

/// En pantalla completa exclusiva Windows puede entregar la captura toda negra.
fn is_black(bgra: &[u8]) -> bool {
    bgra.chunks_exact(4).step_by(97).all(|p| p[0] < 6 && p[1] < 6 && p[2] < 6)
}
/// Para la revisión previa: (qué impide leer el juego o "", tamaño de la ventana, idioma del OCR o "").
pub fn check(look: bool) -> (String, String, String) {
    unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
    let lang = OcrEngine::TryCreateFromUserProfileLanguages().and_then(|e| e.RecognizerLanguage()).and_then(|l| l.LanguageTag())
        .map(|t| t.to_string()).unwrap_or_default();
    let seen = find_warframe().and_then(|(_, w, h, _)| if look { capture_warframe().map(|_| (w, h)) } else { Ok((w, h)) });
    match seen {
        Ok((w, h)) => (String::new(), format!("{w} × {h}"), lang),
        Err(e) => (e, String::new(), lang),
    }
}

fn bitmap_from_bgra(w: i32, h: i32, buf: &[u8]) -> windows::core::Result<SoftwareBitmap> {
    let writer = DataWriter::new()?;
    writer.WriteBytes(buf)?;
    SoftwareBitmap::CreateCopyWithAlphaFromBuffer(&writer.DetachBuffer()?, BitmapPixelFormat::Bgra8, w, h, BitmapAlphaMode::Ignore)
}

/// Para pruebas sin el juego: lee una imagen (PNG/JPG) en vez de capturar la ventana.
fn bitmap_from_file(path: &str) -> windows::core::Result<SoftwareBitmap> {
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Storage::{FileAccessMode, StorageFile};
    let file = StorageFile::GetFileFromPathAsync(&windows::core::HSTRING::from(path))?.join()?;
    let stream = file.OpenAsync(FileAccessMode::Read)?.join()?;
    let dec = BitmapDecoder::CreateAsync(&stream)?.join()?;
    let bmp = dec.GetSoftwareBitmapAsync()?.join()?;
    SoftwareBitmap::ConvertWithAlpha(&bmp, BitmapPixelFormat::Bgra8, BitmapAlphaMode::Ignore)
}

/// Los píxeles de una imagen ya abierta.
fn bgra_of(bmp: &SoftwareBitmap) -> windows::core::Result<(i32, i32, Vec<u8>)> {
    let (w, h) = (bmp.PixelWidth()?, bmp.PixelHeight()?);
    let mut px = vec![0u8; (w * h * 4) as usize];
    let buf = Buffer::Create(px.len() as u32)?;
    bmp.CopyToBuffer(&buf)?;
    DataReader::FromBuffer(&buf)?.ReadBytes(&mut px)?;
    Ok((w, h, px))
}

/// Todo lo que se lee en la ventana, para la carga rápida de la colección. Las cuadrículas traen varios nombres
/// a la misma altura y el OCR los junta en una línea: aquí se separan donde hay un hueco grande.
pub fn read_names() -> Result<Vec<Line>, String> { read(true) }
/// Los nombres de la pantalla de recompensas.
pub fn read_reward_screen() -> Result<Vec<Line>, String> { read(false) }

/// Captura la ventana de Warframe (o la imagen de ALPHAFANG_OCR_IMAGE) y devuelve las líneas de texto.
fn read(split: bool) -> Result<Vec<Line>, String> {
    unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
    let bmp = match std::env::var("ALPHAFANG_OCR_IMAGE") {
        Ok(p) => bitmap_from_file(&p).map_err(|e| e.to_string())?,
        Err(_) => { let (w, h, buf) = capture_warframe()?; bitmap_from_bgra(w, h, &buf).map_err(|e| e.to_string())? }
    };
    recognize(&bmp, split)
}

/// La ventana de Warframe para leer un Riven: dos lecturas de la misma captura, tal cual y ampliada en blanco y negro.
/// La página compara las dos: donde no coinciden, el dato queda marcado como dudoso.
pub fn read_riven() -> Result<Vec<Vec<Line>>, String> {
    unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
    let (w, h, buf) = match std::env::var("ALPHAFANG_OCR_IMAGE") {
        Ok(p) => bitmap_from_file(&p).and_then(|b| bgra_of(&b)).map_err(|e| e.to_string())?,
        Err(_) => capture_warframe()?,
    };
    let max = OcrEngine::MaxImageDimension().unwrap_or(2600) as i32;
    if w.max(h) > max { return Err("ventana demasiado grande para el OCR".into()); }
    let see = |w: i32, h: i32, px: &[u8]| recognize(&bitmap_from_bgra(w, h, px).map_err(|e| e.to_string())?, true);
    let first = see(w, h, &buf)?;
    let k = if h <= 1600 && w.max(h) * 2 <= max { 2 } else { 1 };   // en 4K la letra ya es grande
    let second = see(w * k, h * k, &ink(w, h, &buf, k))?;
    Ok(vec![first, second])
}

/// Copia en grises, invertida (letra oscura en fondo claro) y ampliada k veces con suavizado: al OCR le cuesta la letra chica y clara.
fn ink(w: i32, h: i32, bgra: &[u8], k: i32) -> Vec<u8> {
    let (w, h, k) = (w as usize, h as usize, k as usize);
    let gray: Vec<u32> = bgra.chunks_exact(4).map(|p| 255 - (p[0] as u32 * 29 + p[1] as u32 * 150 + p[2] as u32 * 77) / 256).collect();
    let mut out = Vec::with_capacity(w * h * k * k * 4);
    for y in 0..h * k {
        let (y0, fy) = (y / k, (y % k) as u32);
        let y1 = (y0 + 1).min(h - 1);
        for x in 0..w * k {
            let (x0, fx, n) = (x / k, (x % k) as u32, k as u32);
            let x1 = (x0 + 1).min(w - 1);
            let top = gray[y0 * w + x0] * (n - fx) + gray[y0 * w + x1] * fx;
            let low = gray[y1 * w + x0] * (n - fx) + gray[y1 * w + x1] * fx;
            let v = ((top * (n - fy) + low * fy) / (n * n)) as u8;
            out.extend_from_slice(&[v, v, v, 255]);
        }
    }
    out
}

/// Lo que se lee en una imagen, línea por línea.
fn recognize(bmp: &SoftwareBitmap, split: bool) -> Result<Vec<Line>, String> {
    let (w, h) = (bmp.PixelWidth().map_err(|e| e.to_string())? as f32, bmp.PixelHeight().map_err(|e| e.to_string())? as f32);
    let engine = OcrEngine::TryCreateFromUserProfileLanguages().map_err(|_| "Windows no tiene OCR para tu idioma".to_string())?;
    let res = engine.RecognizeAsync(bmp).map_err(|e| e.to_string())?.join().map_err(|e| e.to_string())?;
    let mut out = vec![];
    for line in res.Lines().map_err(|e| e.to_string())? {
        let empty = || (String::new(), f32::MAX, f32::MAX, 0f32, 0f32);
        let mut cur = empty();
        let mut push = |c: (String, f32, f32, f32, f32)| if c.3 > 0.0 { out.push((c.0, c.1 / w, c.2 / h, (c.3 - c.1) / w, (c.4 - c.2) / h)); };
        for word in line.Words().map_err(|e| e.to_string())? {
            let r = word.BoundingRect().map_err(|e| e.to_string())?;
            if split && cur.3 > 0.0 && r.X - cur.3 > r.Height.max(cur.4 - cur.2) * 1.1 { push(std::mem::replace(&mut cur, empty())); }
            if !cur.0.is_empty() { cur.0.push(' '); }
            cur.0.push_str(&word.Text().map_err(|e| e.to_string())?.to_string());
            cur.1 = cur.1.min(r.X); cur.2 = cur.2.min(r.Y); cur.3 = cur.3.max(r.X + r.Width); cur.4 = cur.4.max(r.Y + r.Height);
        }
        push(cur);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    #[test]
    fn negro() {
        assert!(super::is_black(&vec![0u8; 4 * 1000]));
        assert!(super::is_black(&[2, 3, 1, 255].repeat(1000)));
        assert!(!super::is_black(&[40, 30, 20, 255].repeat(1000)));
    }
    /// Imprime lo que se lee de ALPHAFANG_OCR_IMAGE (sin esa variable no hace nada).
    #[test]
    fn imagen() {
        if std::env::var("ALPHAFANG_OCR_IMAGE").is_err() { return; }
        for (t, x, y, w, h) in super::read_names().unwrap() { println!("LINEA\t{t}\t{x}\t{y}\t{w}\t{h}"); }
    }
    #[test]
    fn tinta() {
        let px = [[0u8, 0, 0, 255], [255, 255, 255, 255]].concat();
        let g = |k| super::ink(2, 1, &px, k).chunks_exact(4).map(|p| p[0]).collect::<Vec<_>>();
        assert_eq!(g(1), [255, 0]);
        assert_eq!(g(2), [255, 127, 0, 0, 255, 127, 0, 0]);
    }
    /// Lee cada imagen de la carpeta ALPHAFANG_OCR_DIR como si fuera la ventana del juego y escribe ahí lecturas.json
    /// (lo usa tools/riven_cards.py; sin esa variable no hace nada). No captura la pantalla.
    #[test]
    fn rivens() {
        let Ok(dir) = std::env::var("ALPHAFANG_OCR_DIR") else { return };
        let mut all = serde_json::Map::new();
        let mut files: Vec<_> = std::fs::read_dir(&dir).unwrap().map(|f| f.unwrap().path()).filter(|p| p.extension().is_some_and(|e| e == "png")).collect();
        files.sort();
        for f in files {
            std::env::set_var("ALPHAFANG_OCR_IMAGE", f.to_str().unwrap().replace('/', "\\"));
            all.insert(f.file_stem().unwrap().to_str().unwrap().into(), serde_json::json!(super::read_riven().unwrap()));
        }
        std::env::remove_var("ALPHAFANG_OCR_IMAGE");
        std::fs::write(std::path::Path::new(&dir).join("lecturas.json"), serde_json::Value::Object(all).to_string()).unwrap();
    }
}
