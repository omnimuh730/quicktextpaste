use std::collections::HashMap;

use anyhow::{anyhow, Context, Result};
use core_graphics::event::CGEventFlags;

use crate::config::ShortcutEntry;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Hotkey {
    pub modifiers: CGEventFlags,
    pub key_code: u16,
}

const MODIFIER_MASK: u64 = CGEventFlags::CGEventFlagControl.bits()
    | CGEventFlags::CGEventFlagCommand.bits()
    | CGEventFlags::CGEventFlagAlternate.bits()
    | CGEventFlags::CGEventFlagShift.bits();

pub fn build_hotkey_map(entries: &[ShortcutEntry]) -> Result<HashMap<Hotkey, String>> {
    let mut map = HashMap::new();

    for entry in entries {
        let hotkey = parse_hotkey(&entry.key)
            .with_context(|| format!("Invalid hotkey for '{}': {}", entry.name, entry.key))?;

        for key_code in equivalent_key_codes(hotkey.key_code) {
            let aliased = Hotkey {
                modifiers: hotkey.modifiers,
                key_code,
            };

            if map.insert(aliased, entry.value.clone()).is_some() {
                anyhow::bail!(
                    "Duplicate hotkey '{}' used by more than one entry",
                    entry.key
                );
            }
        }
    }

    Ok(map)
}

pub fn parse_hotkey(raw: &str) -> Result<Hotkey> {
    let trimmed = raw.trim();
    let mut parts: Vec<&str> = trimmed
        .split('+')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .collect();

    let key_token = if parts.len() >= 2
        && parts.last().is_some_and(|part| part.eq_ignore_ascii_case("NUM"))
        && trimmed.ends_with('+')
    {
        parts.pop();
        "NUM +".to_string()
    } else {
        parts
            .pop()
            .ok_or_else(|| anyhow!("Missing key in hotkey: {raw}"))?
            .to_string()
    };

    let mut modifiers = CGEventFlags::empty();
    for part in parts {
        if let Some(flag) = parse_modifier(part) {
            modifiers.insert(flag);
        } else {
            return Err(anyhow!("Unknown modifier in hotkey: {raw}"));
        }
    }

    let key_code = parse_key_code(&key_token)?;

    Ok(Hotkey {
        modifiers,
        key_code,
    })
}

pub fn hotkey_matches(event_flags: CGEventFlags, event_key_code: u16, hotkey: Hotkey) -> bool {
    if event_key_code != hotkey.key_code {
        return false;
    }

    (event_flags.bits() & MODIFIER_MASK) == (hotkey.modifiers.bits() & MODIFIER_MASK)
}

fn parse_modifier(token: &str) -> Option<CGEventFlags> {
    match token.to_ascii_lowercase().as_str() {
        "ctrl" | "control" | "ctl" => Some(CGEventFlags::CGEventFlagControl),
        "cmd" | "command" | "meta" | "super" | "win" => Some(CGEventFlags::CGEventFlagCommand),
        "alt" | "option" | "opt" => Some(CGEventFlags::CGEventFlagAlternate),
        "shift" => Some(CGEventFlags::CGEventFlagShift),
        _ => None,
    }
}

fn parse_key_code(token: &str) -> Result<u16> {
    let normalized = token.trim().to_ascii_uppercase();

    if let Some(code) = parse_numpad_key(&normalized) {
        return Ok(code);
    }

    if normalized.len() == 1 {
        let ch = normalized.chars().next().unwrap();
        if ch.is_ascii_digit() {
            return Ok(digit_key_code(ch));
        }
        if ch.is_ascii_alphabetic() {
            return Ok(letter_key_code(ch));
        }
        if let Some(code) = punctuation_key_code(ch) {
            return Ok(code);
        }
    }

    if let Some(code) = named_key_code(&normalized) {
        return Ok(code);
    }

    Err(anyhow!("Unknown key: {token}"))
}

fn parse_numpad_key(normalized: &str) -> Option<u16> {
    let rest = normalized.strip_prefix("NUM")?.trim();

    if rest.is_empty() {
        return None;
    }

    if rest.len() == 1 {
        let ch = rest.chars().next()?;
        return numpad_key_code(ch);
    }

    match rest {
        "ENTER" | "RETURN" => Some(76),
        "CLEAR" => Some(71),
        _ => None,
    }
}

fn numpad_key_code(ch: char) -> Option<u16> {
    let code = match ch {
        '0' => 82,
        '1' => 83,
        '2' => 84,
        '3' => 85,
        '4' => 86,
        '5' => 87,
        '6' => 88,
        '7' => 89,
        '8' => 91,
        '9' => 92,
        '/' => 75,
        '*' => 67,
        '-' => 78,
        '+' => 69,
        '.' => 65,
        '=' => 81,
        _ => return None,
    };

    Some(code)
}

fn digit_key_code(ch: char) -> u16 {
    match ch {
        '0' => 29,
        '1' => 18,
        '2' => 19,
        '3' => 20,
        '4' => 21,
        '5' => 23,
        '6' => 22,
        '7' => 26,
        '8' => 28,
        '9' => 25,
        _ => unreachable!(),
    }
}

fn letter_key_code(ch: char) -> u16 {
    match ch {
        'A' => 0,
        'B' => 11,
        'C' => 8,
        'D' => 2,
        'E' => 14,
        'F' => 3,
        'G' => 5,
        'H' => 4,
        'I' => 34,
        'J' => 38,
        'K' => 40,
        'L' => 37,
        'M' => 46,
        'N' => 45,
        'O' => 31,
        'P' => 35,
        'Q' => 12,
        'R' => 15,
        'S' => 1,
        'T' => 17,
        'U' => 32,
        'V' => 9,
        'W' => 13,
        'X' => 7,
        'Y' => 16,
        'Z' => 6,
        _ => unreachable!(),
    }
}

fn punctuation_key_code(ch: char) -> Option<u16> {
    match ch {
        '.' => Some(47),
        '/' => Some(44),
        '-' => Some(27),
        '=' => Some(24),
        _ => None,
    }
}

fn equivalent_key_codes(key_code: u16) -> Vec<u16> {
    // Main-keyboard period, numpad decimal, JIS keypad comma, and numpad Delete
    // are the same physical key on many layouts. Bind all of them so Ctrl+.
    // works in password fields whether the event comes from Num . or ".".
    const PERIOD_KEYS: [u16; 4] = [47, 65, 95, 117];
    if PERIOD_KEYS.contains(&key_code) {
        return PERIOD_KEYS.to_vec();
    }

    vec![key_code]
}

fn named_key_code(name: &str) -> Option<u16> {
    let code = match name {
        "SPACE" => 49,
        "RETURN" | "ENTER" => 36,
        "TAB" => 48,
        "ESCAPE" | "ESC" => 53,
        "." | "PERIOD" | "DOT" => 47,
        "DELETE" | "BACKSPACE" => 51,
        "F1" => 122,
        "F2" => 120,
        "F3" => 99,
        "F4" => 118,
        "F5" => 96,
        "F6" => 97,
        "F7" => 98,
        "F8" => 100,
        "F9" => 101,
        "F10" => 109,
        "F11" => 103,
        "F12" => 111,
        _ => return None,
    };

    Some(code)
}

impl Hotkey {
    pub fn display(&self) -> String {
        let mut parts = Vec::new();

        if self.modifiers.contains(CGEventFlags::CGEventFlagControl) {
            parts.push("Ctrl".to_string());
        }
        if self.modifiers.contains(CGEventFlags::CGEventFlagCommand) {
            parts.push("Cmd".to_string());
        }
        if self.modifiers.contains(CGEventFlags::CGEventFlagAlternate) {
            parts.push("Alt".to_string());
        }
        if self.modifiers.contains(CGEventFlags::CGEventFlagShift) {
            parts.push("Shift".to_string());
        }

        parts.push(key_name(self.key_code));
        parts.join(" + ")
    }
}

fn key_name(key_code: u16) -> String {
    if let Ok(name) = key_code_to_name(key_code) {
        return name;
    }

    format!("Key({key_code})")
}

fn key_code_to_name(key_code: u16) -> Result<String> {
    for digit in '0'..='9' {
        if numpad_key_code(digit) == Some(key_code) {
            return Ok(format!("Num {digit}"));
        }
    }

    for ch in ['/', '*', '-', '+', '.', '='] {
        if numpad_key_code(ch) == Some(key_code) {
            return Ok(format!("Num {ch}"));
        }
    }

    for digit in '0'..='9' {
        if digit_key_code(digit) == key_code {
            return Ok(digit.to_string());
        }
    }

    for letter in 'A'..='Z' {
        if letter_key_code(letter) == key_code {
            return Ok(letter.to_string());
        }
    }

    match key_code {
        47 => return Ok(".".to_string()),
        95 => return Ok("Num ,".to_string()),
        117 => return Ok("Num Del".to_string()),
        _ => {}
    }

    Err(anyhow!("unknown key code"))
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;
    use crate::config::load_settings_dir;

    #[test]
    fn parses_ctrl_plus_one() {
        let hotkey = parse_hotkey("Ctrl + 1").unwrap();
        assert_eq!(hotkey.key_code, 18);
        assert!(hotkey.modifiers.contains(CGEventFlags::CGEventFlagControl));
    }

    #[test]
    fn parses_numpad_keys_from_settings() {
        assert_eq!(parse_hotkey("Ctrl + Num 1").unwrap().key_code, 83);
        assert_eq!(parse_hotkey("Ctrl + Num /").unwrap().key_code, 75);
        assert_eq!(parse_hotkey("Ctrl + NUM *").unwrap().key_code, 67);
        assert_eq!(parse_hotkey("Ctrl + NUM -").unwrap().key_code, 78);
        assert_eq!(parse_hotkey("Ctrl + NUM +").unwrap().key_code, 69);
        assert_eq!(parse_hotkey("Ctrl + Num .").unwrap().key_code, 65);
        assert_eq!(parse_hotkey("Ctrl + .").unwrap().key_code, 47);
    }

    #[test]
    fn period_hotkey_matches_main_and_numpad_keys() {
        let entries = [ShortcutEntry {
            name: "Password".to_string(),
            value: "secret".to_string(),
            key: "Ctrl + Num .".to_string(),
        }];
        let map = build_hotkey_map(&entries).unwrap();
        let modifiers = CGEventFlags::CGEventFlagControl;

        for key_code in [47, 65, 95, 117] {
            let hotkey = Hotkey {
                modifiers,
                key_code,
            };
            assert_eq!(map.get(&hotkey), Some(&"secret".to_string()));
        }
    }

    #[test]
    fn loads_eli_taylor_settings() {
        let settings_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("settings");
        let entries = load_settings_dir(&settings_dir).unwrap();
        assert_eq!(entries.len(), 14);
        build_hotkey_map(&entries).unwrap();
    }
}
