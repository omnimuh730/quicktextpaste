use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use anyhow::Result;
use core_foundation::runloop::{CFRunLoop, kCFRunLoopCommonModes};
use core_graphics::event::{
    CGEvent, CGEventTap, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement,
    CGEventTapProxy, CGEventType, EventField,
};

use crate::hotkey::{hotkey_matches, Hotkey};
use crate::paste::paste_text_async;

struct HookState {
    shortcuts: HashMap<Hotkey, String>,
}

pub fn run(shortcuts: HashMap<Hotkey, String>) -> Result<()> {
    let state = Arc::new(Mutex::new(HookState { shortcuts }));
    let state_for_callback = state.clone();

    let tap = CGEventTap::new(
        CGEventTapLocation::HID,
        CGEventTapPlacement::HeadInsertEventTap,
        CGEventTapOptions::Default,
        vec![CGEventType::KeyDown],
        move |_proxy: CGEventTapProxy, event_type: CGEventType, event: &CGEvent| {
            handle_event(&state_for_callback, event_type, event)
        },
    )
    .map_err(|_| {
        anyhow::anyhow!(
            "Failed to create keyboard event tap. Grant Accessibility permission in \
             System Settings > Privacy & Security > Accessibility, then restart the app."
        )
    })?;

    tap.enable();

    let run_loop_source = tap
        .mach_port
        .create_runloop_source(0)
        .map_err(|_| anyhow::anyhow!("Failed to create run loop source"))?;

    let run_loop = CFRunLoop::get_current();
    run_loop.add_source(&run_loop_source, unsafe { kCFRunLoopCommonModes });

    println!("QuickTextPaste is running. Press Ctrl+C to quit.");
    for hotkey in state.lock().unwrap().shortcuts.keys() {
        println!("  {} -> configured shortcut", hotkey.display());
    }

    CFRunLoop::run_current();

    run_loop.remove_source(&run_loop_source, unsafe { kCFRunLoopCommonModes });

    Ok(())
}

fn handle_event(
    state: &Arc<Mutex<HookState>>,
    event_type: CGEventType,
    event: &CGEvent,
) -> Option<CGEvent> {
    if event_type as u32 != CGEventType::KeyDown as u32 {
        return Some(event.clone());
    }

    let guard = state.lock().ok()?;
    let flags = event.get_flags();
    let key_code = event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE) as u16;

    for (hotkey, value) in &guard.shortcuts {
        if hotkey_matches(flags, key_code, *hotkey) {
            let text = value.clone();
            drop(guard);
            paste_text_async(text);
            return None;
        }
    }

    Some(event.clone())
}
