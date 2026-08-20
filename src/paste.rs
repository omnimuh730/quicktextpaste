use std::thread;
use std::time::Duration;

use anyhow::{anyhow, Result};
use arboard::Clipboard;
use core_graphics::event::{CGEvent, CGEventFlags, CGEventTapLocation, CGKeyCode};
use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

const PASTE_KEY_CODE: CGKeyCode = 9; // V
const COMMAND_KEY_CODE: CGKeyCode = 55;
const LEFT_CONTROL_KEY_CODE: CGKeyCode = 59;
const RIGHT_CONTROL_KEY_CODE: CGKeyCode = 62;
const LEFT_SHIFT_KEY_CODE: CGKeyCode = 56;
const RIGHT_SHIFT_KEY_CODE: CGKeyCode = 60;
const LEFT_OPTION_KEY_CODE: CGKeyCode = 58;
const RIGHT_OPTION_KEY_CODE: CGKeyCode = 61;

pub fn paste_text(text: &str) -> Result<()> {
    let mut clipboard = Clipboard::new().map_err(|error| anyhow!("Failed to access clipboard: {error}"))?;
    let original = clipboard.get_text().ok();

    clipboard
        .set_text(text)
        .map_err(|error| anyhow!("Failed to set clipboard text: {error}"))?;

    thread::sleep(Duration::from_millis(20));
    simulate_cmd_v()?;
    thread::sleep(Duration::from_millis(80));

    if let Some(original_text) = original {
        let _ = clipboard.set_text(original_text);
    }

    Ok(())
}

fn simulate_cmd_v() -> Result<()> {
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .map_err(|_| anyhow!("Failed to create event source"))?;

    // Password fields often ignore Ctrl+Cmd+V. Drop leftover modifiers from the
    // hotkey before sending a clean Cmd+V.
    for key_code in [
        LEFT_CONTROL_KEY_CODE,
        RIGHT_CONTROL_KEY_CODE,
        LEFT_SHIFT_KEY_CODE,
        RIGHT_SHIFT_KEY_CODE,
        LEFT_OPTION_KEY_CODE,
        RIGHT_OPTION_KEY_CODE,
    ] {
        post_key(&source, key_code, false, CGEventFlags::empty())?;
    }

    thread::sleep(Duration::from_millis(15));

    post_key(
        &source,
        COMMAND_KEY_CODE,
        true,
        CGEventFlags::CGEventFlagCommand,
    )?;
    post_key(
        &source,
        PASTE_KEY_CODE,
        true,
        CGEventFlags::CGEventFlagCommand,
    )?;
    post_key(
        &source,
        PASTE_KEY_CODE,
        false,
        CGEventFlags::CGEventFlagCommand,
    )?;
    post_key(&source, COMMAND_KEY_CODE, false, CGEventFlags::empty())?;

    Ok(())
}

fn post_key(
    source: &CGEventSource,
    key_code: CGKeyCode,
    key_down: bool,
    flags: CGEventFlags,
) -> Result<()> {
    let event = CGEvent::new_keyboard_event(source.clone(), key_code, key_down)
        .map_err(|_| anyhow!("Failed to create keyboard event"))?;
    event.set_flags(flags);
    event.post(CGEventTapLocation::HID);
    Ok(())
}

pub fn paste_text_async(text: String) {
    thread::spawn(move || {
        if let Err(error) = paste_text(&text) {
            eprintln!("Paste failed: {error:#}");
        }
    });
}
