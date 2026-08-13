use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct ShortcutEntry {
    pub name: String,
    pub value: String,
    pub key: String,
}

pub fn load_settings_dir(settings_dir: &Path) -> Result<Vec<ShortcutEntry>> {
    let mut entries = Vec::new();

    if !settings_dir.exists() {
        anyhow::bail!(
            "Settings directory not found: {}",
            settings_dir.display()
        );
    }

    for dir_entry in fs::read_dir(settings_dir)
        .with_context(|| format!("Failed to read {}", settings_dir.display()))?
    {
        let dir_entry = dir_entry?;
        let path = dir_entry.path();

        if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
            continue;
        }

        entries.extend(load_settings_file(&path)?);
    }

    if entries.is_empty() {
        anyhow::bail!(
            "No shortcuts found in {}",
            settings_dir.display()
        );
    }

    Ok(entries)
}

fn load_settings_file(path: &Path) -> Result<Vec<ShortcutEntry>> {
    let contents = fs::read_to_string(path)
        .with_context(|| format!("Failed to read {}", path.display()))?;

    let file_entries: Vec<ShortcutEntry> = serde_json::from_str(&contents)
        .with_context(|| format!("Invalid JSON in {}", path.display()))?;

    Ok(file_entries)
}

pub fn default_settings_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("settings")
}
