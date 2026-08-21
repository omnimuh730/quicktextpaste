const CODE_TO_KEY = {
  Space: "Space",
  Enter: "Return",
  Tab: "Tab",
  Escape: "Esc",
  Backspace: "Delete",
  Delete: "Delete",
  Period: ".",
  Comma: ",",
  Slash: "/",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  BracketLeft: "[",
  BracketRight: "]",
  NumpadDecimal: "Num .",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadEqual: "Num =",
  NumpadEnter: "Num Enter",
};

const MODIFIER_KEYS = new Set([
  "Control",
  "Shift",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
]);

const state = {
  profiles: [],
  selected: null,
  status: null,
  recordingIndex: null,
  recordingFrom: null,
  editor: null,
  saveTimer: null,
};

const WASHES = ["sand", "sage", "sky", "lilac"];

const els = {
  listenToggle: document.getElementById("listen-toggle"),
  listenCopy: document.getElementById("listen-copy"),
  banner: document.getElementById("banner"),
  profileList: document.getElementById("profile-list"),
  emptyState: document.getElementById("empty-state"),
  profileView: document.getElementById("profile-view"),
  profileName: document.getElementById("profile-name"),
  profileKicker: document.getElementById("profile-kicker"),
  shortcutList: document.getElementById("shortcut-list"),
  statusText: document.getElementById("status-text"),
  modal: document.getElementById("modal"),
  modalForm: document.getElementById("modal-form"),
  modalTitle: document.getElementById("modal-title"),
  modalCopy: document.getElementById("modal-copy"),
  modalInput: document.getElementById("modal-input"),
  editorModal: document.getElementById("editor-modal"),
  editorForm: document.getElementById("editor-form"),
  editorTitle: document.getElementById("editor-title"),
  editorName: document.getElementById("editor-name"),
  editorValue: document.getElementById("editor-value"),
  editorHotkey: document.getElementById("editor-hotkey"),
  editorDelete: document.getElementById("editor-delete"),
};

function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function washFor(id) {
  return WASHES[Math.abs(Number(id) || 0) % WASHES.length];
}

function selectedProfile() {
  return state.profiles.find((profile) => profile.id === state.selected) ?? null;
}

function registrationFor(snippet) {
  if (snippet.id == null) {
    return null;
  }
  return (state.status?.registrations || []).find(
    (item) => item.snippetId === snippet.id
  );
}

function keyFromCode(code, key, location) {
  const numpad = location === 3 || String(code || "").startsWith("Numpad");
  if (numpad) {
    if (/^Numpad[0-9]$/.test(code)) {
      return `Num ${code.slice(-1)}`;
    }
    if (/^[0-9]$/.test(key)) {
      return `Num ${key}`;
    }
    if (code === "NumpadDivide" || key === "/" || key === "÷" || key === "⁄") {
      return "Num /";
    }
    if (code === "NumpadMultiply" || key === "*") {
      return "Num *";
    }
    if (code === "NumpadSubtract" || key === "-") {
      return "Num -";
    }
    if (code === "NumpadAdd" || key === "+") {
      return "Num +";
    }
    if (code === "NumpadDecimal" || key === "." || key === ",") {
      return "Num .";
    }
    if (code === "NumpadEnter" || key === "Enter") {
      return "Num Enter";
    }
  }

  if (/^Numpad[0-9]$/.test(code)) {
    return `Num ${code.slice(-1)}`;
  }
  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(-1);
  }
  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(-1);
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }
  if (code in CODE_TO_KEY) {
    return CODE_TO_KEY[code];
  }
  if (key === "÷" || key === "⁄") {
    return "/";
  }
  if (typeof key === "string" && key.length === 1 && key !== " ") {
    if (/^[a-z]$/i.test(key)) {
      return key.toUpperCase();
    }
    if ("0123456789./\\,;'[]`*=+-".includes(key)) {
      return key;
    }
  }
  return null;
}

function hotkeyFromKeyboardEvent(event) {
  const keyName = event.key || "";
  if (MODIFIER_KEYS.has(keyName)) {
    return null;
  }

  const key = keyFromCode(event.code || "", keyName, event.location);
  if (!key) {
    return null;
  }

  const parts = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.metaKey) parts.push("Cmd");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join(" + ");
}

function hotkeyFromElectronInput(input) {
  if (!input || input.type !== "keyDown" || input.isAutoRepeat) {
    return null;
  }
  return hotkeyFromKeyboardEvent({
    key: input.key,
    code: input.code,
    location: input.location,
    ctrlKey: Boolean(input.control),
    metaKey: Boolean(input.meta),
    altKey: Boolean(input.alt),
    shiftKey: Boolean(input.shift),
  });
}

function showModal() {
  els.modal.classList.remove("hidden");
  els.modalInput.value = "";
  els.modalInput.focus();
}

function hideModal() {
  els.modal.classList.add("hidden");
}

function openEditor(index = null) {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }

  stopRecording();

  if (index == null) {
    state.editor = {
      index: null,
      isNew: true,
      label: "",
      value: "",
      hotkey: "",
    };
    els.editorTitle.textContent = "New shortcut";
    els.editorDelete.classList.add("hidden");
  } else {
    const snippet = profile.snippets[index];
    state.editor = {
      index,
      isNew: false,
      label: snippet.label || "",
      value: snippet.value || "",
      hotkey: snippet.hotkey || "",
      kind: snippet.kind,
    };
    els.editorTitle.textContent = "Edit shortcut";
    els.editorDelete.classList.remove("hidden");
  }

  els.editorName.value = state.editor.label;
  els.editorValue.value = state.editor.value;
  syncEditorHotkeyButton();
  els.editorModal.classList.remove("hidden");
  els.editorName.focus();
}

function hideEditor() {
  stopRecording();
  state.editor = null;
  els.editorModal.classList.add("hidden");
}

function syncEditorHotkeyButton() {
  const recording = state.recordingFrom === "modal";
  els.editorHotkey.classList.toggle("recording", recording);
  els.editorHotkey.textContent = recording
    ? "Press keys"
    : state.editor?.hotkey || "Set hotkey";
}

function stopRecording() {
  state.recordingIndex = null;
  state.recordingFrom = null;
  window.quickPaste.setHotkeyCapture(false);
}

function startTileRecording(index) {
  state.recordingIndex = index;
  state.recordingFrom = "tile";
  window.quickPaste.setHotkeyCapture(true);
  syncRecordingTiles();
}

function startModalRecording() {
  state.recordingIndex = null;
  state.recordingFrom = "modal";
  window.quickPaste.setHotkeyCapture(true);
  syncEditorHotkeyButton();
}

function cancelRecording() {
  stopRecording();
  if (state.editor) {
    syncEditorHotkeyButton();
  } else {
    syncRecordingTiles();
  }
}

function applyRecordedHotkey(hotkey) {
  if (!hotkey || !state.recordingFrom) {
    return false;
  }

  if (state.recordingFrom === "modal" && state.editor) {
    state.editor.hotkey = hotkey;
    stopRecording();
    syncEditorHotkeyButton();
    return true;
  }

  const profile = selectedProfile();
  if (profile?.snippets[state.recordingIndex]) {
    profile.snippets[state.recordingIndex].hotkey = hotkey;
    stopRecording();
    scheduleSave();
    render();
    return true;
  }

  return false;
}

function syncRecordingTiles() {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }

  els.shortcutList.querySelectorAll(".tile").forEach((card, index) => {
    const recording = state.recordingFrom === "tile" && state.recordingIndex === index;
    card.classList.toggle("is-recording", recording);
    const button = card.querySelector(".tile-hotkey");
    if (!button) {
      return;
    }
    button.classList.toggle("recording", recording);
    button.textContent = recording
      ? "Press keys"
      : profile.snippets[index]?.hotkey || "Set hotkey";
  });
}

function mergeIncomingProfiles(incoming) {
  const incomingById = new Map(incoming.map((profile) => [profile.id, profile]));
  const selected = selectedProfile();

  state.profiles = incoming.map((profile) => {
    const local = state.profiles.find((item) => item.id === profile.id);
    if (local && selected && local.id === selected.id) {
      return {
        ...profile,
        name: local.name,
        snippets: local.snippets,
      };
    }
    if (local) {
      return {
        ...profile,
        snippets: local.snippets,
      };
    }
    return profile;
  });

  if (state.selected && !incomingById.has(state.selected)) {
    state.selected = state.profiles[0]?.id ?? null;
  }
}

function applySavedIds(savedProfiles) {
  const profile = selectedProfile();
  const saved = savedProfiles.find((item) => item.id === profile?.id);
  if (!profile || !saved) {
    return;
  }

  profile.name = saved.name;
  profile.enabled = saved.enabled;
  profile.snippets.forEach((snippet, index) => {
    if (saved.snippets[index]) {
      snippet.id = saved.snippets[index].id;
      snippet.kind = saved.snippets[index].kind;
    }
  });
}

function scheduleSave() {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => {
    saveSelected().catch((error) => {
      els.statusText.textContent = error.message;
    });
  }, 350);
}

async function saveSelected() {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }

  const nextName = els.profileName.value.trim();
  if (!nextName) {
    els.profileName.value = profile.name;
  } else {
    profile.name = nextName;
  }

  const saved = await window.quickPaste.saveProfile({
    id: Number(profile.id ?? state.selected),
    name: profile.name,
    snippets: profile.snippets.map((snippet) => ({
      id: snippet.id ?? null,
      label: snippet.label ?? "",
      value: snippet.value ?? "",
      hotkey: snippet.hotkey ?? "",
      kind: snippet.kind ?? "text",
    })),
  });
  applySavedIds(saved);
  renderSidebar();
}

function renderBanner() {
  if (state.status && !state.status.accessibilityTrusted) {
    els.banner.classList.remove("hidden");
    els.banner.innerHTML = "";
    const text = document.createElement("span");
    text.textContent =
      "macOS Accessibility permission is required to paste into other apps.";
    const button = document.createElement("button");
    button.className = "btn btn-secondary";
    button.textContent = "Request access";
    button.addEventListener("click", async () => {
      state.status = await window.quickPaste.promptAccessibility();
      render();
    });
    els.banner.append(text, button);
    return;
  }

  if (state.status?.tapError) {
    els.banner.classList.remove("hidden");
    els.banner.innerHTML = "";
    const text = document.createElement("span");
    text.textContent = state.status.tapError;
    els.banner.append(text);
    return;
  }

  els.banner.classList.add("hidden");
  els.banner.innerHTML = "";
}

function renderSidebar() {
  els.profileList.innerHTML = "";
  for (const profile of state.profiles) {
    const row = document.createElement("div");
    row.className = `profile-row${profile.id === state.selected ? " active" : ""}${
      profile.enabled ? "" : " disabled"
    }`;

    const enable = document.createElement("label");
    enable.className = "switch switch-sm";
    enable.title = profile.enabled ? "Disable shortcuts" : "Enable shortcuts";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(profile.enabled);
    checkbox.addEventListener("click", (event) => event.stopPropagation());
    checkbox.addEventListener("change", async () => {
      try {
        const profiles = await window.quickPaste.setEnabled(
          profile.id,
          checkbox.checked
        );
        mergeIncomingProfiles(profiles);
        renderSidebar();
        renderStatus();
      } catch (error) {
        checkbox.checked = profile.enabled;
        els.statusText.textContent = error.message;
      }
    });
    const track = document.createElement("span");
    track.className = "switch-track";
    enable.append(checkbox, track);

    const avatar = document.createElement("div");
    avatar.className = `avatar wash-${washFor(profile.id)}`;
    avatar.textContent = initials(profile.name) || "P";
    avatar.title = profile.name;

    const button = document.createElement("button");
    button.className = "profile-item";
    button.innerHTML = `<strong></strong><small></small>`;
    button.querySelector("strong").textContent = profile.name;
    const count = profile.snippets.length;
    button.querySelector("small").textContent = `${count} shortcut${
      count === 1 ? "" : "s"
    } · ${profile.enabled ? "On" : "Off"}`;
    button.addEventListener("click", () => {
      state.selected = profile.id;
      render();
    });

    row.addEventListener("click", (event) => {
      if (event.target.closest(".switch")) {
        return;
      }
      state.selected = profile.id;
      render();
    });

    row.append(enable, avatar, button);
    els.profileList.append(row);
  }
}

function renderShortcuts(profile) {
  els.shortcutList.innerHTML = "";

  profile.snippets.forEach((snippet, index) => {
    const card = document.createElement("article");
    const recording = state.recordingFrom === "tile" && state.recordingIndex === index;
    card.className = `card tile${recording ? " is-recording" : ""}`;

    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "tool tile-edit";
    edit.title = "Edit shortcut";
    edit.setAttribute("aria-label", "Edit shortcut");
    edit.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M11.5 2.5 13.5 4.5 5.75 12.25 3.5 12.5l.25-2.25L11.5 2.5Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>`;
    edit.addEventListener("click", (event) => {
      event.stopPropagation();
      openEditor(index);
    });

    const nameRegion = document.createElement("div");
    nameRegion.className = "tile-name-region";
    nameRegion.title = "Edit shortcut";
    const name = document.createElement("p");
    name.className = "tile-name";
    name.textContent = snippet.label || "Untitled";
    nameRegion.append(name);
    nameRegion.addEventListener("click", () => openEditor(index));

    const hotkeyButton = document.createElement("button");
    hotkeyButton.type = "button";
    hotkeyButton.className = `tile-hotkey${recording ? " recording" : ""}`;
    hotkeyButton.textContent = recording
      ? "Press keys"
      : snippet.hotkey || "Set hotkey";
    const registration = registrationFor(snippet);
    if (!profile.enabled && snippet.hotkey) {
      hotkeyButton.title = "This profile is off";
    } else if (registration && !registration.ok) {
      hotkeyButton.classList.add("has-error");
      hotkeyButton.title = registration.error;
    } else {
      hotkeyButton.title = snippet.hotkey
        ? "Click to change hotkey"
        : "Click, then press a key combo";
    }
    hotkeyButton.addEventListener("click", (event) => {
      event.stopPropagation();
      startTileRecording(index);
    });

    card.append(edit, nameRegion, hotkeyButton);
    els.shortcutList.append(card);
  });
}

function updateHotkeyErrors() {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }

  const buttons = els.shortcutList.querySelectorAll(".tile-hotkey");
  profile.snippets.forEach((snippet, index) => {
    if (!buttons[index] || buttons[index].classList.contains("recording")) {
      return;
    }
    if (!profile.enabled && snippet.hotkey) {
      buttons[index].title = "This profile is off";
      return;
    }
    const registration = registrationFor(snippet);
    if (registration && !registration.ok) {
      buttons[index].title = registration.error;
      return;
    }
    buttons[index].title = snippet.hotkey
      ? "Click to change hotkey"
      : "Click, then press a key combo";
  });
}

function renderStatus() {
  if (!state.status) {
    els.statusText.textContent = "Loading…";
    return;
  }

  const count = (state.status.registrations || []).filter(
    (item) => item.ok && !item.skipped
  ).length;
  const listening = state.status.listening ? "Listening" : "Paused";
  const enabled = state.status.enabledProfileCount ?? 0;
  els.listenToggle.checked = state.status.listening;
  if (els.listenCopy) {
    els.listenCopy.textContent = listening;
  }
  els.statusText.textContent = `${listening} · ${count} live hotkey${
    count === 1 ? "" : "s"
  } from ${enabled} profile${enabled === 1 ? "" : "s"}`;

  const profile = selectedProfile();
  if (els.profileKicker && profile) {
    const bound = profile.snippets.filter((snippet) => snippet.hotkey).length;
    els.profileKicker.textContent = profile.enabled
      ? `${bound} hotkey${bound === 1 ? "" : "s"} ready`
      : "This profile is off";
  }
}

function render() {
  if (!state.selected && state.profiles[0]) {
    state.selected = state.profiles[0].id;
  }
  if (state.selected && !selectedProfile()) {
    state.selected = state.profiles[0]?.id ?? null;
  }

  renderBanner();
  renderSidebar();
  renderStatus();

  const profile = selectedProfile();
  if (!profile) {
    els.emptyState.classList.remove("hidden");
    els.profileView.classList.add("hidden");
    return;
  }

  els.emptyState.classList.add("hidden");
  els.profileView.classList.remove("hidden");
  if (document.activeElement !== els.profileName) {
    els.profileName.value = profile.name;
  }
  renderShortcuts(profile);
}

async function load() {
  applySidebar();
  state.profiles = await window.quickPaste.listProfiles();
  state.status = await window.quickPaste.getStatus();
  render();
}

document.getElementById("add-profile").addEventListener("click", showModal);
document.getElementById("empty-add-profile").addEventListener("click", showModal);
document.getElementById("modal-cancel").addEventListener("click", hideModal);
document.getElementById("toggle-sidebar").addEventListener("click", () => {
  const collapsed = !document.getElementById("app").classList.contains("is-collapsed");
  localStorage.setItem("qtp-sidebar-collapsed", collapsed ? "1" : "0");
  applySidebar();
});

function applySidebar() {
  const collapsed = localStorage.getItem("qtp-sidebar-collapsed") === "1";
  document.getElementById("app").classList.toggle("is-collapsed", collapsed);
  const button = document.getElementById("toggle-sidebar");
  button.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
  button.setAttribute("aria-label", button.title);
}

els.modalForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = els.modalInput.value.trim();
  if (!name) {
    return;
  }
  try {
    const result = await window.quickPaste.createProfile(name);
    state.profiles = result.profiles;
    state.selected = result.createdId;
    hideModal();
    render();
  } catch (error) {
    els.statusText.textContent = error.message;
  }
});

document.getElementById("add-shortcut").addEventListener("click", () => {
  openEditor();
});

els.editorHotkey.addEventListener("click", () => {
  startModalRecording();
});

els.editorName.addEventListener("focus", () => {
  if (state.recordingFrom === "modal") {
    stopRecording();
    syncEditorHotkeyButton();
  }
});

els.editorValue.addEventListener("focus", () => {
  if (state.recordingFrom === "modal") {
    stopRecording();
    syncEditorHotkeyButton();
  }
});

els.editorModal.addEventListener("click", (event) => {
  if (event.target === els.editorModal) {
    hideEditor();
  }
});

document.getElementById("editor-cancel").addEventListener("click", hideEditor);

els.editorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const profile = selectedProfile();
  if (!profile || !state.editor) {
    return;
  }

  const label = els.editorName.value.trim() || "Untitled";
  const value = els.editorValue.value;
  const snippet = {
    label,
    value,
    hotkey: state.editor.hotkey || "",
    kind: value.includes("\n") ? "multiline" : "text",
  };

  if (state.editor.isNew) {
    profile.snippets.push(snippet);
  } else if (profile.snippets[state.editor.index]) {
    Object.assign(profile.snippets[state.editor.index], snippet);
  }

  hideEditor();
  scheduleSave();
  render();
});

els.editorDelete.addEventListener("click", () => {
  const profile = selectedProfile();
  if (!profile || !state.editor || state.editor.isNew) {
    return;
  }
  if (!window.confirm(`Delete “${profile.snippets[state.editor.index]?.label || "this shortcut"}”?`)) {
    return;
  }
  profile.snippets.splice(state.editor.index, 1);
  hideEditor();
  scheduleSave();
  render();
});

document.getElementById("enable-only").addEventListener("click", async () => {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }
  try {
    const profiles = await window.quickPaste.enableOnly(profile.id);
    mergeIncomingProfiles(profiles);
    renderSidebar();
    renderStatus();
    updateHotkeyErrors();
  } catch (error) {
    els.statusText.textContent = error.message;
  }
});

document.getElementById("delete-profile").addEventListener("click", async () => {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }
  if (!window.confirm(`Delete profile “${profile.name}”?`)) {
    return;
  }
  state.profiles = await window.quickPaste.deleteProfile(profile.id);
  state.selected = state.profiles[0]?.id ?? null;
  render();
});

els.profileName.addEventListener("change", () => {
  saveSelected().catch((error) => {
    els.statusText.textContent = error.message;
  });
});

els.listenToggle.addEventListener("change", async () => {
  state.status = await window.quickPaste.setListening(els.listenToggle.checked);
  renderStatus();
});

document.getElementById("open-data").addEventListener("click", () => {
  window.quickPaste.openDataFolder();
});

window.addEventListener("click", (event) => {
  if (state.recordingFrom !== "tile") {
    return;
  }
  if (event.target.closest(".tile-hotkey")) {
    return;
  }
  stopRecording();
  syncRecordingTiles();
});

window.addEventListener(
  "keydown",
  (event) => {
    if (!state.recordingFrom) {
      if (event.key === "Escape" && state.editor) {
        event.preventDefault();
        hideEditor();
      }
      return;
    }

    if (MODIFIER_KEYS.has(event.key)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") {
      cancelRecording();
      return;
    }

    applyRecordedHotkey(hotkeyFromKeyboardEvent(event));
  },
  true
);

window.quickPaste.onHotkeyInput((input) => {
  if (!state.recordingFrom) {
    return;
  }
  if (input?.key === "Escape") {
    cancelRecording();
    return;
  }
  applyRecordedHotkey(hotkeyFromElectronInput(input));
});

window.quickPaste.onStatus((status) => {
  state.status = status;
  renderBanner();
  renderStatus();
  updateHotkeyErrors();
});

window.quickPaste.onProfiles((profiles) => {
  mergeIncomingProfiles(profiles);
  renderSidebar();
  updateHotkeyErrors();
});

load().catch((error) => {
  els.statusText.textContent = error.message;
});
