//! Lee la pantalla de recompensas de fisura con el OCR que trae Windows.
//! Solo mira los píxeles de la ventana de Warframe en ese momento (como una captura de pantalla):
//! no toca el juego, su memoria ni sus archivos. La imagen no se guarda ni sale de la PC.
use windows::core::w;
use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::DataWriter;
use windows::Win32::Foundation::{POINT, RECT};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, GetAncestor, GetClientRect, GetWindowThreadProcessId, IsIconic, WindowFromPoint, GA_ROOT};

/// Una línea leída: texto y su caja, en fracciones de la ventana (0..1).
pub type Line = (String, f32, f32, f32, f32);

/// Píxeles BGRA de la parte de la ventana de Warframe donde salen los nombres de las recompensas.
fn capture_warframe() -> Result<(i32, i32, Vec<u8>), String> {
    unsafe {
        let hwnd = FindWindowW(None, w!("Warframe")).map_err(|_| "Warframe no está abierto".to_string())?;
        if IsIconic(hwnd).as_bool() { return Err("Warframe está minimizado".into()); }
        let mut rc = RECT::default();
        GetClientRect(hwnd, &mut rc).map_err(|e| e.to_string())?;
        let mut tl = POINT { x: 0, y: 0 };
        let _ = ClientToScreen(hwnd, &mut tl);
        let (w, h) = (rc.right - rc.left, rc.bottom - rc.top);
        if w < 200 || h < 200 { return Err("ventana demasiado chica".into()); }
        // Lo que se copia es la pantalla: si otra ventana tapa el juego se leería esa ventana (por ejemplo, tu
        // propia lista en Alpha Fang) y se marcarían piezas que no te salieron.
        let (mut other, n) = (0, 8);
        for gy in 0..n { for gx in 0..n {
            let p = POINT { x: tl.x + w * (2 * gx + 1) / (2 * n), y: tl.y + h * (2 * gy + 1) / (2 * n) };
            let top = GetAncestor(WindowFromPoint(p), GA_ROOT);
            if top == hwnd { continue; }
            let mut pid = 0u32;
            GetWindowThreadProcessId(top, Some(&mut pid));
            if pid == std::process::id() { return Err("Otra ventana tapa a Warframe".into()); }
            other += 1;
        } }
        if other > n * n / 8 { return Err("Otra ventana tapa a Warframe".into()); }
        let screen = GetDC(None);
        let mem = CreateCompatibleDC(Some(screen));
        let bmp = CreateCompatibleBitmap(screen, w, h);
        let old = SelectObject(mem, bmp.into());
        let ok = BitBlt(mem, 0, 0, w, h, Some(screen), tl.x, tl.y, SRCCOPY);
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
        Ok((w, h, buf))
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

/// Captura la ventana de Warframe (o la imagen de ALPHAFANG_OCR_IMAGE) y devuelve las líneas de texto.
pub fn read_reward_screen() -> Result<Vec<Line>, String> {
    unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
    let bmp = match std::env::var("ALPHAFANG_OCR_IMAGE") {
        Ok(p) => bitmap_from_file(&p).map_err(|e| e.to_string())?,
        Err(_) => { let (w, h, buf) = capture_warframe()?; bitmap_from_bgra(w, h, &buf).map_err(|e| e.to_string())? }
    };
    let (w, h) = (bmp.PixelWidth().map_err(|e| e.to_string())? as f32, bmp.PixelHeight().map_err(|e| e.to_string())? as f32);
    let engine = OcrEngine::TryCreateFromUserProfileLanguages().map_err(|_| "Windows no tiene OCR para tu idioma".to_string())?;
    let res = engine.RecognizeAsync(&bmp).map_err(|e| e.to_string())?.join().map_err(|e| e.to_string())?;
    let mut out = vec![];
    for line in res.Lines().map_err(|e| e.to_string())? {
        let text = line.Text().map_err(|e| e.to_string())?.to_string();
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, 0f32, 0f32);
        for word in line.Words().map_err(|e| e.to_string())? {
            let r = word.BoundingRect().map_err(|e| e.to_string())?;
            x0 = x0.min(r.X); y0 = y0.min(r.Y); x1 = x1.max(r.X + r.Width); y1 = y1.max(r.Y + r.Height);
        }
        if x1 > 0.0 { out.push((text, x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h)); }
    }
    Ok(out)
}
