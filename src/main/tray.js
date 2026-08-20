const { Tray, Menu, nativeImage } = require("electron");

let tray = null;
let handlers = {};
let contextMenu = null;

function makeIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
      <rect x="4" y="3" width="10" height="13" rx="1.5" fill="none" stroke="black" stroke-width="1.6"/>
      <rect x="6.5" y="1.5" width="5" height="3" rx="0.8" fill="black"/>
    </svg>
  `.trim();
  const image = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
  );
  image.setTemplateImage(true);
  return image;
}

function createTray(nextHandlers) {
  handlers = nextHandlers;
  if (tray) {
    rebuildTray();
    return tray;
  }

  tray = new Tray(makeIcon());
  tray.setToolTip("QuickTextPaste");
  if (process.platform === "darwin" && tray.getImage().isEmpty()) {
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
