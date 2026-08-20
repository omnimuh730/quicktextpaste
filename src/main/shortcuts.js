const { globalShortcut } = require("electron");
const { acceleratorsFor } = require("./hotkey");
const { pasteTextAsync } = require("./paste");

function registerShortcuts(snippets, { shouldPaste, getSnippetValue } = {}) {
  globalShortcut.unregisterAll();

  const results = [];
  const claimed = new Map();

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

    let accelerators;
    try {
      accelerators = acceleratorsFor(hotkey);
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

    const conflict = accelerators
      .map((accelerator) => claimed.get(accelerator))
      .find(Boolean);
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

    let registeredAny = false;
    const errors = [];
    const snippetId = snippet.id;

    for (const accelerator of accelerators) {
      try {
        const ok = globalShortcut.register(accelerator, () => {
          if (shouldPaste && !shouldPaste()) {
            return;
          }
          const value = getSnippetValue
            ? getSnippetValue(snippetId)
            : snippet.value;
          if (value != null) {
            pasteTextAsync(value);
          }
        });
        if (ok) {
          registeredAny = true;
          claimed.set(accelerator, snippet);
        } else {
          errors.push(`${accelerator} is already in use`);
        }
      } catch (error) {
        errors.push(error.message);
      }
    }

    results.push({
      snippetId: snippet.id,
      profileId: snippet.profileId,
      profile: snippet.profileName,
      name: snippet.label,
      key: hotkey,
      ok: registeredAny,
      error: registeredAny
        ? undefined
        : errors.join("; ") || "Could not register hotkey",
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
