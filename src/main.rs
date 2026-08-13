mod config;
mod hook;
mod hotkey;
mod paste;

use std::env;
use std::path::PathBuf;

use anyhow::Result;

use crate::config::{default_settings_dir, load_settings_dir};
use crate::hotkey::build_hotkey_map;

fn main() -> Result<()> {
    let settings_dir = settings_dir_from_args()?;
    let entries = load_settings_dir(&settings_dir)?;
    let shortcuts = build_hotkey_map(&entries)?;

    println!("Loaded {} shortcut(s) from {}", entries.len(), settings_dir.display());
    for entry in &entries {
        println!("  [{}] {} -> {}", entry.key, entry.name, entry.value);
    }

    hook::run(shortcuts)
}

fn settings_dir_from_args() -> Result<PathBuf> {
    let mut args = env::args().skip(1);
    if let Some(path) = args.next() {
        return Ok(PathBuf::from(path));
    }

    Ok(default_settings_dir())
}
