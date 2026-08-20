const { globalShortcut } = require("electron");
const { acceleratorsFor } = require("./hotkey");
const { pasteTextAsync } = require("./paste");

function registerShortcuts(entries, { shouldPaste } = {}) {
  globalShortcut.unregisterAll();

  const results = [];
  const claimed = new Map();

  for (const entry of entries) {
    if (!entry.key || !entry.key.trim()) {
      results.push({
        profile: entry.profile,
        name: entry.name,
        key: entry.key,
        ok: true,
        skipped: true,
      });
      continue;
    }

    let accelerators;
    try {
      accelerators = acceleratorsFor(entry.key);
    } catch (error) {
      results.push({
        profile: entry.profile,
        name: entry.name,
        key: entry.key,
        ok: false,
        error: error.message,
      });
      continue;
    }

    const conflict = accelerators
      .map((accelerator) => claimed.get(accelerator))
      .find(Boolean);
    if (conflict) {
      results.push({
        profile: entry.profile,
        name: entry.name,
        key: entry.key,
        ok: false,
        error: `Conflicts with ${conflict.name} in ${conflict.profile}`,
      });
      continue;
    }

    let registeredAny = false;
    const errors = [];

    for (const accelerator of accelerators) {
      try {
        const ok = globalShortcut.register(accelerator, () => {
          if (shouldPaste && !shouldPaste()) {
            return;
          }
          pasteTextAsync(entry.value);
        });
        if (ok) {
          registeredAny = true;
          claimed.set(accelerator, entry);
        } else {
          errors.push(`${accelerator} is already in use`);
        }
      } catch (error) {
        errors.push(error.message);
      }
    }

    results.push({
      profile: entry.profile,
      name: entry.name,
      key: entry.key,
      ok: registeredAny,
      error: registeredAny ? undefined : errors.join("; ") || "Could not register hotkey",
    });
  }

  return results;
}

function unregisterAll() {
  globalShortcut.unregisterAll();
}

module.exports = {
  registerShortcuts,
  unregisterAll,
};
