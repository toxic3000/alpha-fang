//! Qué significa cada línea de EE.log. Comprobado con registros reales de partidas (dic-2026).
//! Solo salen estos eventos; del texto del registro, nada más las líneas de «log:»:
//!   open            se abre la cuenta regresiva de las reliquias
//!   own:<id>:<obj>  lo que soltó una reliquia tuya (el id va recortado)
//!   info:<id>       llegó la recompensa de un jugador (para saber cuántos son)
//!   screen          ya se ven las recompensas; hay ~15 s para elegir
//!   closed          se cerró la pantalla de recompensas
//!   mission         se dieron las recompensas de la misión (sale la pantalla de fin de misión)
//!   failed          la misión falló o la abandonaste
//!   log:<línea>     tal cual, solo tres cosas: la hora en que abrió el juego, su idioma y la ventana de un intercambio
//!                   (qué diste, qué te dieron, con quién y si terminó). Las entiende app/js/ledger-core.js. El chat nunca sale.

fn short_id(id: &str) -> Option<&str> {
    (id.len() == 24 && id.bytes().all(|b| b.is_ascii_hexdigit())).then(|| &id[18..])
}

pub fn classify(line: &str) -> Option<String> {
    let line = line.trim_end();
    if let Some((_, rest)) = line.split_once("VoidProjections: ") {
        if rest.starts_with("OpenVoidProjectionRewardScreen") { return Some("open".into()); }
        if let Some((id, item)) = rest.split_once(" gets reward ") {
            let ok = item.starts_with("/Lotus/") && !item.contains(char::is_whitespace);
            return short_id(id).filter(|_| ok).map(|id| format!("own:{id}:{item}"));
        }
        if let Some((_, id)) = rest.split_once(" got reward info from ") {
            return short_id(id).map(|id| format!("info:{id}"));
        }
        return None;
    }
    let ends = |s: &str| line.ends_with(s);
    if ends("Got rewards") || ends("Relic rewards initialized") { return Some("screen".into()); }
    if ends("Relic reward screen shut down") { return Some("closed".into()); }
    if ends("GiveMissionRewards. success=true") { return Some("mission".into()); }
    if ends("EndOfMatch.lua: Mission Failed") { return Some("failed".into()); }
    // «Abort: in hub» sale al usar el menú fuera de una misión: no cuenta.
    if line.contains("TopMenu.lua: Abort") && !line.contains("in hub") { return Some("failed".into()); }
    None
}

/// Lo que dice el registro después de «123.456 Script [Info]: », o None si la línea no empieza así.
fn body(line: &str) -> Option<&str> {
    let (head, rest) = line.split_once("]: ")?;
    let mut w = head.split_whitespace();
    let time = w.next()?;
    let ok = time.contains('.') && time.bytes().all(|b| b.is_ascii_digit() || b == b'.') && w.next().is_some() && w.next()?.starts_with('[') && w.next().is_none();
    ok.then_some(rest)
}
const ASK: &str = "Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade?";
const SAID: &str = "Dialog.lua: Dialog::CreateOk(description=The trade ";
/// La ventana de un intercambio ocupa varias líneas; ninguna de verdad llega a tantas.
const MOST: usize = 120;
/// Donde acaba el texto de la ventana y siguen su título y sus botones.
fn last_part(line: &str) -> bool { ["title=", "leftItem=", "rightItem="].iter().any(|k| line.contains(k)) }

/// Recorre líneas completas y devuelve los eventos y cuántos bytes quedaron leídos.
/// Si la ventana de un intercambio está a medio escribir, se detiene donde empieza: se lee completa en la siguiente vuelta.
pub fn scan(buf: &[u8]) -> (Vec<String>, usize) {
    let (mut events, mut at) = (vec![], 0);
    let mut open: Option<(usize, Vec<String>)> = None;
    for raw in buf.split_inclusive(|&b| b == b'\n').filter(|r| r.ends_with(b"\n")) {
        let text = String::from_utf8_lossy(raw);
        let line = text.trim_end_matches(['\r', '\n']);
        let (from, said) = (at, body(line));
        at += raw.len();
        if let Some((_, l)) = &mut open {
            if said.is_none() && l.len() < MOST {
                l.push(format!("log:{line}"));
                if last_part(line) { events.append(l); open = None; }
                continue;
            }
            open = None;   // empezó otra cosa sin que la ventana terminara: esa no se entiende
        }
        match said {
            Some(s) if s.starts_with(ASK) && !last_part(s) => open = Some((from, vec![format!("log:{line}")])),
            Some(s) if s.starts_with(ASK) || s.starts_with(SAID) || s.starts_with("Current time: ") || s.starts_with("Using language: ") => events.push(format!("log:{line}")),
            _ => events.extend(classify(line)),
        }
    }
    (events, open.map_or(at, |(from, _)| from))
}
/// Del principio del registro, solo la hora en que abrió el juego y su idioma: sin eso no se sabe cuándo fue un intercambio.
pub fn head(buf: &[u8]) -> Vec<String> {
    scan(buf).0.into_iter().filter(|e| e.starts_with("log:") && (e.contains("]: Current time: ") || e.contains("]: Using language: "))).collect()
}

#[cfg(test)]
mod tests {
    use super::{classify, head, scan};
    fn c(l: &str) -> String { classify(l).unwrap_or_default() }

    #[test]
    fn fisura() {
        assert_eq!(c("8470.970 Sys [Info]: VoidProjections: OpenVoidProjectionRewardScreenRMI"), "open");
        assert_eq!(c("8471.136 Sys [Info]: VoidProjections: 0123456789abcdef01abcdef gets reward /Lotus/StoreItems/Types/Recipes/Weapons/PrimeDaikyuBlueprint\r"),
            "own:abcdef:/Lotus/StoreItems/Types/Recipes/Weapons/PrimeDaikyuBlueprint");
        assert_eq!(c("8471.246 Sys [Info]: VoidProjections: Client got reward info from 0123456789abcdef01abcdef"), "info:abcdef");
        assert_eq!(c("8471.388 Script [Info]: ProjectionRewardChoice.lua: Got rewards"), "screen");
        assert_eq!(c("859.832 Script [Info]: Relic rewards initialized"), "screen");
        assert_eq!(c("8471.388 Sys [Info]: VoidProjections: Client has reward info for all players now"), "");
        assert_eq!(c("8471.388 Script [Info]: ProjectionsCountdown.lua: Relic timer closed"), "");
    }

    #[test]
    fn mision() {
        assert_eq!(c("460.620 Script [Info]: EndOfMatch.lua: EndOfMatch.lua: GiveMissionRewards. success=true"), "mission");
        assert_eq!(c("460.620 Script [Info]: EndOfMatch.lua: Mission Succeeded"), "");
        assert_eq!(c("16751.039 Script [Info]: EndOfMatch.lua: Initialize"), "");
        assert_eq!(c("1.0 Script [Info]: EndOfMatch.lua: Mission Failed"), "failed");
        assert_eq!(c("4933.392 Script [Info]: TopMenu.lua: Abort: client/session/PVP"), "failed");
        assert_eq!(c("3790.477 Script [Info]: TopMenu.lua: Abort: in hub (1)"), "");
    }

    const HEAD: &str = "0.101 Sys [Diag]: Current time: Wed Sep 23 15:19:26 2026 [UTC: Wed Sep 23 21:19:26 2026]\r\n2.785 Sys [Info]: Using language: _en\r\n";
    const TRADE: &str = "793.432 Script [Info]: Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade? You are offering:\r\n\r\nLex Prime Barrel\r\n\r\nand will receive from Alguien the following:\r\n\r\nPlatinum x 25, title= leftItem=/Menu/Confirm_Item_Ok)\r\n";
    const DONE: &str = "797.879 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was successful!, title= leftItem=/Menu/Confirm_Item_Ok)\r\n";

    #[test]
    fn intercambio() {
        let all = format!("{HEAD}{TRADE}{DONE}");
        let (e, n) = scan(all.as_bytes());
        assert_eq!(n, all.len());
        assert_eq!(e.len(), 2 + 7 + 1);
        assert!(e.iter().all(|x| x.starts_with("log:")) && e[8].starts_with("log:Platinum x 25"));
        assert_eq!(head(all.as_bytes()).len(), 2);
        // A medio escribir: se detiene donde empieza la ventana, sin repetir lo de antes, y a la siguiente sale completa.
        let cut = HEAD.len() + TRADE.find("Lex").unwrap();
        let (e, n) = scan(&all.as_bytes()[..cut]);
        assert_eq!((e.len(), n), (2, HEAD.len()));
        assert_eq!(scan(&all.as_bytes()[n..]).0.len(), 8);
        // Nunca terminó: empezó otra línea del registro y lo demás se lee igual.
        let bad = format!("{}460.620 Script [Info]: EndOfMatch.lua: EndOfMatch.lua: GiveMissionRewards. success=true\r\n", &TRADE[..TRADE.find("Platinum").unwrap()]);
        assert_eq!(scan(bad.as_bytes()), (vec!["mission".to_string()], bad.len()));
        // Texto sin fin: se suelta, no se queda atorado.
        let long = format!("{}{}", &TRADE[..TRADE.find("Lex").unwrap()], "x\n".repeat(200));
        assert_eq!(scan(long.as_bytes()), (vec![], long.len()));
    }

    #[test]
    fn nada_mas_sale_del_registro() {
        for l in ["12.1 Net [Info]: IRC in: :Otro PRIVMSG #T :Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade?\n",
            "12.1 Net [Info]: IRC out: PRIVMSG #T :The trade was successful! ]: Using language: _en\n", "Platinum x 25, title=\n", "12.1 Script [Info]: Dialog.lua: Dialog::CreateOk(description=Otra cosa, title=)\n",
            "12.1 Sys [Info]: Logged in Alguien (0123456789abcdef01abcdef)\n"] { assert_eq!(scan(l.as_bytes()), (vec![], l.len()), "{l}"); }
        assert_eq!(scan(b"12.1 Sys [Info]: a medias"), (vec![], 0));
    }

    /// Cuenta los eventos de un registro real completo: ALPHAFANG_REAL_LOG=<ruta> cargo test -- --nocapture
    #[test]
    fn registro_real() {
        let Ok(p) = std::env::var("ALPHAFANG_REAL_LOG") else { return };
        for e in scan(&std::fs::read(p).unwrap()).0 { println!("EV {e}"); }
    }
}
