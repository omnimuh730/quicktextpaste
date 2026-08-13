use std::thread;
use std::time::Duration;

use anyhow::{anyhow, Result};
use arboard::Clipboard;
use core_graphics::event::{CGEvent, CGEventTapLocation, CGKeyCode};
use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

const PASTE_KEY_CODE: CGKeyCode = 9; // V

pub fn paste_text(text: &str) -> Result<()> {
    let mut clipboard = Clipboard::new().map_err(|error| anyhow!("Failed to access clipboard: {error}"))?;
    let original = clipboard.get_text().ok();

    clipboard
        .set_text(text)
        .map_err(|error| anyhow!("Failed to set clipboard text: {error}"))?;

    thread::sleep(Duration::from_millis(20));
    simulate_cmd_v()?;
    thread::sleep(Duration::from_millis(50));

    if let Some(original_text) = original {
        let _ = clipboard.set_text(original_text);
    }

    Ok(())
}

fn simulate_cmd_v() -> Result<()> {
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .map_err(|_| anyhow!("Failed to create event source"))?;

    let key_down = CGEvent::new_keyboard_event(source.clone(), PASTE_KEY_CODE, true)
        .map_err(|_| anyhow!("Failed to create key down event"))?;
    key_down.set_flags(core_graphics::event::CGEventFlags::CGEventFlagCommand);
    key_down.post(CGEventTapLocation::HID);

    let key_up = CGEvent::new_keyboard_event(source, PASTE_KEY_CODE, false)
        .map_err(|_| anyhow!("Failed to create key up event"))?;
    key_up.set_flags(core_graphics::event::CGEventFlags::CGEventFlagCommand);
    key_up.post(CGEventTapLocation::HID);

    Ok(())
}

pub fn paste_text_async(text: String) {
    thread::spawn(move || {
        if let Err(error) = paste_text(&text) {
            eprintln!("Paste failed: {error:#}");
        }
    });
}
