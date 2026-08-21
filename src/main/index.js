const { app, BrowserWindow, ipcMain, Menu, systemPreferences, shell } = require("electron");
const path = require("path");

const db = require("./db");
const shortcuts = require("./shortcuts");
const tray = require("./tray");

let mainWindow = null;
let lastRegistration = [];
let isQuitting = false;
let capturingHotkey = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1140,
    height: 800,
    minWidth: 920,
    minHeight: 640,
    title: "QuickTextPaste",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: "#F7F7F7",
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (!capturingHotkey || input.type !== "keyDown") {
      return;
    }
    if (["Alt", "Control", "Meta", "Shift", "AltGraph", "CapsLock"].includes(input.key)) {
      return;
    }
    event.preventDefault();
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    mainWindow.webContents.send("hotkey:input", {
      type: input.type,
      key: input.key,
      code: input.code,
      location: input.location,
      control: input.control,
      alt: input.alt,
      shift: input.shift,
      meta: input.meta,
      isAutoRepeat: input.isAutoRepeat,
    });
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  }
  mainWindow.show();
  mainWindow.focus();
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

function createMenu() {
  const template = [
    {
      role: "appMenu",
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [{ role: "reload" }, { role: "toggleDevTools" }],
    },
    {
      role: "windowMenu",
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function accessibilityTrusted() {
  if (process.platform !== "darwin") {
    return true;
  }
  return systemPreferences.isTrustedAccessibilityClient(false);
}

function refreshShortcuts() {
  if (!db.isListening()) {
    shortcuts.unregisterAll();
    lastRegistration = [];
    return lastRegistration;
  }

  try {
    const snippets = db.enabledSnippets();
    lastRegistration = shortcuts.registerShortcuts(snippets, {
      shouldPaste: () => !mainWindow || !mainWindow.isFocused(),
      getSnippetValue: (id) => db.getSnippet(id)?.value,
    });
  } catch (error) {
    console.error("Failed to register shortcuts:", error);
    lastRegistration = [];
  }

  return lastRegistration;
}

function getStatus() {
  const profiles = db.listProfiles();
  const enabledProfiles = profiles.filter((profile) => profile.enabled);
  return {
    listening: db.isListening(),
    dataDir: app.getPath("userData"),
    accessibilityTrusted: accessibilityTrusted(),
    tapActive: shortcuts.tapActive(),
    tapError: shortcuts.tapError(),
    registrations: lastRegistration,
    enabledProfileCount: enabledProfiles.length,
    profileCount: profiles.length,
  };
}

function sendStatus() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("status:changed", getStatus());
  }
}

function sendProfiles() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("profiles:changed", db.listProfiles());
  }
}

function afterChange() {
  refreshShortcuts();
  tray.rebuildTray();
  sendStatus();
  sendProfiles();
}

function applyListening(nextValue) {
  db.setListening(Boolean(nextValue));
  afterChange();
  return getStatus();
}

app.setName("QuickTextPaste");
app.setPath("userData", path.join(app.getPath("appData"), "QuickTextPaste"));

app.whenReady().then(() => {
  db.open();
  createMenu();
  tray.createTray({
    listProfiles: () => db.listProfiles(),
    isListening: () => db.isListening(),
    showWindow,
    quitApp,
    setListening: (listening) => applyListening(listening),
    setEnabled: (id, enabled) => {
      db.setEnabled(id, enabled);
      afterChange();
    },
    enableOnly: (id) => {
      db.enableOnly(id);
      afterChange();
    },
  });
  if (process.platform === "darwin") {
    app.dock.hide();
  }
  createWindow();
  refreshShortcuts();

  app.on("activate", () => {
    showWindow();
  });
});

app.on("window-all-closed", () => {
  // Keep running in the tray.
});

app.on("before-quit", (event) => {
  if (!isQuitting) {
    event.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
  }
});

app.on("will-quit", () => {
  shortcuts.unregisterAll();
});

ipcMain.on("hotkey:capture", (_event, enabled) => {
  capturingHotkey = Boolean(enabled);
});

ipcMain.handle("profiles:list", () => db.listProfiles());

ipcMain.handle("profiles:save", (_event, profile) => {
  try {
    const profiles = db.saveProfile(profile);
    afterChange();
    return profiles;
  } catch (error) {
    console.error("profiles:save failed:", error);
    throw new Error(error.message || String(error));
  }
});

ipcMain.handle("profiles:create", (_event, name) => {
  const result = db.createProfile(name);
  afterChange();
  return result;
});

ipcMain.handle("profiles:rename", (_event, id, newName) => {
  const profiles = db.renameProfile(id, newName);
  afterChange();
  return profiles;
});

ipcMain.handle("profiles:delete", (_event, id) => {
  const profiles = db.deleteProfile(id);
  afterChange();
  return profiles;
});

ipcMain.handle("profiles:setEnabled", (_event, id, enabled) => {
  const profiles = db.setEnabled(id, enabled);
  afterChange();
  return profiles;
});

ipcMain.handle("profiles:enableOnly", (_event, id) => {
  const profiles = db.enableOnly(id);
  afterChange();
  return profiles;
});

ipcMain.handle("status:get", () => {
  refreshShortcuts();
  return getStatus();
});

ipcMain.handle("listening:set", (_event, nextValue) => applyListening(nextValue));

ipcMain.handle("accessibility:prompt", () => {
  if (process.platform === "darwin") {
    systemPreferences.isTrustedAccessibilityClient(true);
  }
  return getStatus();
});

ipcMain.handle("data:open", async () => {
  const error = await shell.openPath(app.getPath("userData"));
  if (error) {
    throw new Error(error);
  }
});
