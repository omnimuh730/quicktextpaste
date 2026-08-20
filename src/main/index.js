const { app, BrowserWindow, ipcMain, Menu, systemPreferences, shell } = require("electron");
const path = require("path");

const config = require("./config");
const shortcuts = require("./shortcuts");

let mainWindow = null;
let listening = true;
let lastRegistration = [];
let isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1040,
    height: 740,
    minWidth: 860,
    minHeight: 580,
    title: "QuickTextPaste",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: "#f3f3f7",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("close", (event) => {
    if (process.platform === "darwin" && !isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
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
  if (!listening) {
    shortcuts.unregisterAll();
    lastRegistration = [];
    return lastRegistration;
  }

  try {
    const entries = config.allEntries(config.loadProfiles());
    lastRegistration = shortcuts.registerShortcuts(entries, {
      shouldPaste: () => !mainWindow || !mainWindow.isFocused(),
    });
  } catch (error) {
    console.error("Failed to register shortcuts:", error);
    lastRegistration = [];
  }

  return lastRegistration;
}

function getStatus() {
  return {
    listening,
    settingsDir: config.getSettingsDir(),
    accessibilityTrusted: accessibilityTrusted(),
    registrations: lastRegistration,
  };
}

function sendStatus() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("status:changed", getStatus());
  }
}

function applyListening(nextValue) {
  listening = Boolean(nextValue);
  refreshShortcuts();
  sendStatus();
  return getStatus();
}

app.whenReady().then(() => {
  app.setName("QuickTextPaste");
  createMenu();
  createWindow();
  refreshShortcuts();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("will-quit", () => {
  shortcuts.unregisterAll();
});

ipcMain.handle("profiles:list", () => config.loadProfiles());

ipcMain.handle("profiles:save", (_event, profile) => {
  const profiles = config.saveProfile(profile);
  refreshShortcuts();
  sendStatus();
  return profiles;
});

ipcMain.handle("profiles:create", (_event, name) => {
  const profiles = config.createProfile(name);
  refreshShortcuts();
  sendStatus();
  return profiles;
});

ipcMain.handle("profiles:rename", (_event, oldName, newName) => {
  const profiles = config.renameProfile(oldName, newName);
  refreshShortcuts();
  sendStatus();
  return profiles;
});

ipcMain.handle("profiles:delete", (_event, name) => {
  const profiles = config.deleteProfile(name);
  refreshShortcuts();
  sendStatus();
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

ipcMain.handle("settings:open", async () => {
  const error = await shell.openPath(config.getSettingsDir());
  if (error) {
    throw new Error(error);
  }
});
