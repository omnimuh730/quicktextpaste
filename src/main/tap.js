const koffi = require("koffi");
const { matcherFor, MODIFIER_FLAG_MASK } = require("./hotkey");
const { pasteTextAsync } = require("./paste");

const KEY_DOWN = 10;
const TAP_DISABLED_TIMEOUT = 0xfffffffe;
const TAP_DISABLED_USER = 0xffffffff;
const KEYCODE_FIELD = 9;

let api = null;
let callback = null;
let tap = null;
let runLoopSource = null;
let bindings = [];
let options = {};
let lastError = null;

function loadApi() {
  if (api) {
    return api;
  }

  const cg = koffi.load(
    "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"
  );
  const cf = koffi.load(
    "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
  );

  const EventTapCallback = koffi.proto(
    "void *EventTapCallback(void *proxy, uint32_t type, void *event, void *refcon)"
  );

  api = {
    EventTapCallback,
    CGEventTapCreate: cg.func(
      "void *CGEventTapCreate(uint32_t tap, uint32_t place, uint32_t options, uint64_t mask, EventTapCallback *callback, void *userInfo)"
    ),
    CGEventTapEnable: cg.func("void CGEventTapEnable(void *tap, uint8_t enable)"),
    CGEventGetFlags: cg.func("uint64_t CGEventGetFlags(void *event)"),
    CGEventGetIntegerValueField: cg.func(
      "int64_t CGEventGetIntegerValueField(void *event, uint32_t field)"
    ),
    CFMachPortCreateRunLoopSource: cf.func(
      "void *CFMachPortCreateRunLoopSource(void *allocator, void *port, int64_t order)"
    ),
    CFRunLoopGetCurrent: cf.func("void *CFRunLoopGetCurrent()"),
    CFRunLoopAddSource: cf.func(
      "void CFRunLoopAddSource(void *rl, void *source, void *mode)"
    ),
    CFRunLoopRemoveSource: cf.func(
      "void CFRunLoopRemoveSource(void *rl, void *source, void *mode)"
    ),
    CFRelease: cf.func("void CFRelease(void *cf)"),
    kCFRunLoopCommonModes: readCfMode(cf),
  };
  return api;
}

function readCfMode(cf) {
  for (const name of ["kCFRunLoopCommonModes", "kCFRunLoopDefaultMode"]) {
    try {
      const symbol = cf.symbol(name, "void *");
      const value = koffi.decode(symbol, "void *");
      if (value) {
        return value;
      }
    } catch {
      // Keep trying the next exported run-loop mode.
    }
  }
  throw new Error("Could not load CoreFoundation run loop mode");
}

function flagsOf(event) {
  const raw = api.CGEventGetFlags(event);
  if (typeof raw === "bigint") {
    return Number(raw & BigInt(MODIFIER_FLAG_MASK));
  }
  return Number(raw) & MODIFIER_FLAG_MASK;
}

function keyCodeOf(event) {
  const raw = api.CGEventGetIntegerValueField(event, KEYCODE_FIELD);
  return Number(raw);
}

function onTap(_proxy, type, event) {
  try {
    if (type === TAP_DISABLED_TIMEOUT || type === TAP_DISABLED_USER) {
      if (tap) {
        api.CGEventTapEnable(tap, 1);
      }
      return event;
    }

    if (type !== KEY_DOWN || !event) {
      return event;
    }

    if (options.shouldPaste && !options.shouldPaste()) {
      return event;
    }

    const flags = flagsOf(event);
    const keyCode = keyCodeOf(event);

    for (const binding of bindings) {
      if (binding.flags !== flags || !binding.keyCodes.has(keyCode)) {
        continue;
      }
      const value = options.getSnippetValue
        ? options.getSnippetValue(binding.snippetId)
        : binding.value;
      if (value != null) {
        pasteTextAsync(value);
      }
      return null;
    }
  } catch (error) {
    console.error("Event tap error:", error);
  }

  return event;
}

function ensureTap() {
  if (tap) {
    api.CGEventTapEnable(tap, 1);
    return true;
  }

  const loaded = loadApi();
  try {
    callback = koffi.register(onTap, koffi.pointer(loaded.EventTapCallback));
    tap = loaded.CGEventTapCreate(0, 0, 0, 1n << 10n, callback, null);
  } catch (error) {
    lastError = String(error && error.message);
    tap = null;
  }

  if (!tap) {
    lastError =
      lastError ||
      "Failed to listen for hotkeys. Grant Accessibility permission in System Settings > Privacy & Security > Accessibility, then restart the app.";
    if (callback) {
      koffi.unregister(callback);
      callback = null;
    }
    return false;
  }

  runLoopSource = loaded.CFMachPortCreateRunLoopSource(null, tap, 0);
  loaded.CFRunLoopAddSource(
    loaded.CFRunLoopGetCurrent(),
    runLoopSource,
    loaded.kCFRunLoopCommonModes
  );
  loaded.CGEventTapEnable(tap, 1);
  lastError = null;
  return true;
}

function setBindings(snippets, nextOptions = {}) {
  options = nextOptions;
  bindings = [];
  const results = [];
  const claimed = new Map();

  if (!ensureTap()) {
    return snippets.map((snippet) => ({
      snippetId: snippet.id,
      profileId: snippet.profileId,
      profile: snippet.profileName,
      name: snippet.label,
      key: snippet.hotkey,
      ok: false,
      error: lastError,
    }));
  }

  for (const snippet of snippets) {
    const hotkey = (snippet.hotkey || "").trim();
    if (!hotkey) {
      results.push({
        snippetId: snippet.id,
        profileId: snippet.profileId,
        profile: snippet.profileName,
        name: snippet.label,
        key: snippet.hotkey,
        ok: true,
        skipped: true,
      });
      continue;
    }

    let matcher;
    try {
      matcher = matcherFor(hotkey);
    } catch (error) {
      results.push({
        snippetId: snippet.id,
        profileId: snippet.profileId,
        profile: snippet.profileName,
        name: snippet.label,
        key: hotkey,
        ok: false,
        error: error.message,
      });
      continue;
    }

    const claimKey = `${matcher.flags}:${[...matcher.keyCodes].sort().join(",")}`;
    const conflict = claimed.get(claimKey);
    if (conflict) {
      results.push({
        snippetId: snippet.id,
        profileId: snippet.profileId,
        profile: snippet.profileName,
        name: snippet.label,
        key: hotkey,
        ok: false,
        error: `Conflicts with ${conflict.label} in ${conflict.profileName}`,
      });
      continue;
    }

    claimed.set(claimKey, snippet);
    bindings.push({
      snippetId: snippet.id,
      flags: matcher.flags,
      keyCodes: new Set(matcher.keyCodes),
      value: snippet.value,
    });
    results.push({
      snippetId: snippet.id,
      profileId: snippet.profileId,
      profile: snippet.profileName,
      name: snippet.label,
      key: hotkey,
      ok: true,
    });
  }

  return results;
}

function unregisterAll() {
  bindings = [];
  if (tap && api) {
    api.CGEventTapEnable(tap, 0);
  }
}

function isActive() {
  return Boolean(tap);
}

function errorMessage() {
  return lastError;
}

module.exports = {
  setBindings,
  unregisterAll,
  isActive,
  errorMessage,
};
