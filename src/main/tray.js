const { Tray, Menu, nativeImage } = require("electron");
const fs = require("fs");
const path = require("path");

let tray = null;
let handlers = {};
let contextMenu = null;

function makeIcon() {
  // macOS menu bar ~22pt; pack both scales explicitly so asar + Retina stay sharp.
  const icon1x = path.join(__dirname, "icons", "trayIcon.png");
  const icon2x = path.join(__dirname, "icons", "trayIcon@2x.png");
  const image = nativeImage.createFromBuffer(fs.readFileSync(icon1x), {
    width: 22,
    height: 22,
    scaleFactor: 1,
  });
  if (fs.existsSync(icon2x)) {
    image.addRepresentation({
      buffer: fs.readFileSync(icon2x),
      width: 44,
      height: 44,
      scaleFactor: 2,
    });
  }
  // Keep full color so the branded red clipboard+bolt mark shows in the menu bar.
  image.setTemplateImage(false);
  return image;
}

function createTray(nextHandlers) {
  handlers = nextHandlers;
  if (tray) {
    rebuildTray();
    return tray;
  }

  const icon = makeIcon();
  tray = new Tray(icon);
  tray.setToolTip("QuickTextPaste");
  if (process.platform === "darwin") {
    // Icon-only status item — no "QTP" title beside the mark.
    tray.setTitle("");
  }

  tray.on("click", () => {
    handlers.showWindow();
  });
  tray.on("double-click", () => {
    handlers.showWindow();
  });
  tray.on("right-click", () => {
    if (contextMenu) {
      tray.popUpContextMenu(contextMenu);
    }
  });

  rebuildTray();
  return tray;
}

function rebuildTray() {
  if (!tray) {
    return;
  }

  const profiles = handlers.listProfiles ? handlers.listProfiles() : [];
  const listening = handlers.isListening ? handlers.isListening() : false;

  const profileItems = profiles.map((profile) => ({
    label: profile.name,
    type: "checkbox",
    checked: Boolean(profile.enabled),
    click: (item) => {
      handlers.setEnabled(profile.id, item.checked);
    },
  }));

  const enableOnlyItems =
    profiles.length === 0
      ? [{ label: "No profiles", enabled: false }]
      : profiles.map((profile) => ({
          label: profile.name,
          click: () => handlers.enableOnly(profile.id),
        }));

  contextMenu = Menu.buildFromTemplate([
    {
      label: "Open QuickTextPaste",
      click: () => handlers.showWindow(),
    },
    { type: "separator" },
    {
      label: "Listening",
      type: "checkbox",
      checked: listening,
      click: (item) => handlers.setListening(item.checked),
    },
    { type: "separator" },
    ...(profileItems.length > 0
      ? profileItems
      : [{ label: "No profiles", enabled: false }]),
    {
      label: "Use only…",
      submenu: enableOnlyItems,
    },
    { type: "separator" },
    {
      label: "Quit QuickTextPaste",
      click: () => handlers.quitApp(),
    },
  ]);
}

module.exports = {
  createTray,
  rebuildTray,
};
