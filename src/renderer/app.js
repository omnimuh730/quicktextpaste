const CODE_TO_KEY = {
  Space: "Space",
  Enter: "Return",
  Tab: "Tab",
  Escape: "Esc",
  Backspace: "Delete",
  Period: ".",
  Slash: "/",
  Minus: "-",
  Equal: "=",
  NumpadDecimal: "Num .",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadEnter: "Num Enter",
};

const state = {
  profiles: [],
  selected: null,
  status: null,
  recordingIndex: null,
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

function hotkeyFromKeyboardEvent(event) {
  if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) {
    return null;
  }

  const parts = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.metaKey) parts.push("Cmd");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");

  let key;
  if (/^Numpad[0-9]$/.test(event.code)) {
    key = `Num ${event.code.slice(-1)}`;
  } else if (/^Digit[0-9]$/.test(event.code)) {
    key = event.code.slice(-1);
  } else if (/^Key[A-Z]$/.test(event.code)) {
    key = event.code.slice(-1);
  } else if (/^F([1-9]|1[0-2])$/.test(event.code)) {
    key = event.code;
  } else if (event.code in CODE_TO_KEY) {
    key = CODE_TO_KEY[event.code];
  } else {
    return null;
  }

  parts.push(key);
  return parts.join(" + ");
}

function showModal() {
  els.modal.classList.remove("hidden");
  els.modalInput.value = "";
  els.modalInput.focus();
}

function hideModal() {
  els.modal.classList.add("hidden");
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
    id: profile.id,
    name: profile.name,
    snippets: profile.snippets,
  });
  applySavedIds(saved);
  renderSidebar();
}

function renderBanner() {
  if (!state.status || state.status.accessibilityTrusted) {
    els.banner.classList.add("hidden");
    els.banner.innerHTML = "";
    return;
  }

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
    card.className = "card tile";

    const face = document.createElement("div");
    face.className = "tile-face";

    const nameRegion = document.createElement("div");
    nameRegion.className = "tile-name-region";
    const nameInput = document.createElement("textarea");
    nameInput.className = "tile-name";
    nameInput.rows = 2;
    nameInput.placeholder = "Name";
    nameInput.value = snippet.label;
    nameInput.addEventListener("input", () => {
      snippet.label = nameInput.value;
      scheduleSave();
    });
    nameRegion.append(nameInput);

    const hotkeyButton = document.createElement("button");
    hotkeyButton.type = "button";
    hotkeyButton.className = `tile-hotkey${
      state.recordingIndex === index ? " recording" : ""
    }`;
    hotkeyButton.textContent =
      state.recordingIndex === index
        ? "Press keys"
        : snippet.hotkey || "Set hotkey";
    hotkeyButton.addEventListener("click", (event) => {
      event.stopPropagation();
      state.recordingIndex = index;
      render();
    });

    face.append(nameRegion, hotkeyButton);

    const reveal = document.createElement("div");
    reveal.className = "tile-reveal";

    const value = document.createElement("textarea");
    value.className = "tile-value";
    value.placeholder = "Text to paste";
    value.value = snippet.value;
    value.addEventListener("input", () => {
      snippet.value = value.value;
      if (value.value.includes("\n")) {
        snippet.kind = "multiline";
      }
      scheduleSave();
    });

    const foot = document.createElement("div");
    foot.className = "tile-reveal-foot";
    const hotkeyError = document.createElement("div");
    hotkeyError.className = "hotkey-error";
    const registration = registrationFor(snippet);
    if (!profile.enabled && snippet.hotkey) {
      hotkeyError.textContent = "Off";
    } else if (registration && !registration.ok) {
      hotkeyError.textContent = registration.error;
    }

    const remove = document.createElement("button");
    remove.className = "btn btn-danger btn-sm";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      profile.snippets.splice(index, 1);
      scheduleSave();
      render();
    });

    foot.append(hotkeyError, remove);
    reveal.append(value, foot);
    card.append(face, reveal);
    els.shortcutList.append(card);
  });
}

function textInput(value, onInput) {
  const input = document.createElement("input");
  input.className = "input input-compact";
  input.value = value;
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

function valueInput(snippet) {
  const isLong =
    snippet.kind === "multiline" || (snippet.value || "").includes("\n");
  if (!isLong) {
    const input = document.createElement("input");
    input.className = "input input-compact";
    input.value = snippet.value;
    input.addEventListener("input", () => {
      snippet.value = input.value;
      scheduleSave();
    });
    return input;
  }

  const textarea = document.createElement("textarea");
  textarea.className = "input-area input-compact";
  textarea.rows = 2;
  textarea.value = snippet.value;
  textarea.addEventListener("focus", () => {
    textarea.rows = 5;
  });
  textarea.addEventListener("blur", () => {
    textarea.rows = 2;
  });
  textarea.addEventListener("input", () => {
    snippet.value = textarea.value;
    if (textarea.value.includes("\n")) {
      snippet.kind = "multiline";
    }
    scheduleSave();
  });
  return textarea;
}

function updateHotkeyErrors() {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }

  const errors = els.shortcutList.querySelectorAll(".hotkey-error");
  profile.snippets.forEach((snippet, index) => {
    if (!errors[index]) {
      return;
    }
    if (!profile.enabled && snippet.hotkey) {
      errors[index].textContent = "Profile disabled";
      return;
    }
    const registration = registrationFor(snippet);
    errors[index].textContent =
      registration && !registration.ok ? registration.error : "";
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
  const profile = selectedProfile();
  if (!profile) {
    return;
  }
  profile.snippets.push({
    label: "New shortcut",
    value: "",
    hotkey: "",
    kind: "text",
  });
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

window.addEventListener("keydown", (event) => {
  if (state.recordingIndex == null) {
    return;
  }
  event.preventDefault();
  if (event.key === "Escape") {
    state.recordingIndex = null;
    render();
    return;
  }
  const hotkey = hotkeyFromKeyboardEvent(event);
  if (!hotkey) {
    return;
  }
  const profile = selectedProfile();
  if (profile?.snippets[state.recordingIndex]) {
    profile.snippets[state.recordingIndex].hotkey = hotkey;
    state.recordingIndex = null;
    scheduleSave();
    render();
  }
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
