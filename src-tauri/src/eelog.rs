//! Qué significa cada línea de EE.log. Comprobado con registros reales de partidas (dic-2026).
//! Solo salen estos eventos, nunca el texto del registro:
//!   open            se abre la cuenta regresiva de las reliquias
//!   own:<id>:<obj>  lo que soltó una reliquia tuya (el id va recortado)
//!   info:<id>       llegó la recompensa de un jugador (para saber cuántos son)
//!   screen          ya se ven las recompensas; hay ~15 s para elegir
//!   closed          se cerró la pantalla de recompensas
//!   mission         se dieron las recompensas de la misión (sale la pantalla de fin de misión)
//!   failed          la misión falló o la abandonaste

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

#[cfg(test)]
mod tests {
    use super::classify;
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

    /// Cuenta los eventos de un registro real completo: ALPHAFANG_REAL_LOG=<ruta> cargo test -- --nocapture
    #[test]
    fn registro_real() {
        let Ok(p) = std::env::var("ALPHAFANG_REAL_LOG") else { return };
        let text = String::from_utf8_lossy(&std::fs::read(p).unwrap()).into_owned();
        for e in text.lines().filter_map(classify) { println!("EV {e}"); }
    }
}
