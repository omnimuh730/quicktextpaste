const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("quickPaste", {
  listProfiles: () => ipcRenderer.invoke("profiles:list"),
  saveProfile: (profile) => ipcRenderer.invoke("profiles:save", profile),
  createProfile: (name) => ipcRenderer.invoke("profiles:create", name),
  renameProfile: (id, newName) => ipcRenderer.invoke("profiles:rename", id, newName),
  deleteProfile: (id) => ipcRenderer.invoke("profiles:delete", id),
  setEnabled: (id, enabled) => ipcRenderer.invoke("profiles:setEnabled", id, enabled),
  enableOnly: (id) => ipcRenderer.invoke("profiles:enableOnly", id),
  getStatus: () => ipcRenderer.invoke("status:get"),
  setListening: (listening) => ipcRenderer.invoke("listening:set", listening),
  promptAccessibility: () => ipcRenderer.invoke("accessibility:prompt"),
  openDataFolder: () => ipcRenderer.invoke("data:open"),
  setHotkeyCapture: (enabled) => ipcRenderer.send("hotkey:capture", enabled),
  onHotkeyInput: (callback) => {
    const listener = (_event, input) => callback(input);
    ipcRenderer.on("hotkey:input", listener);
    return () => ipcRenderer.removeListener("hotkey:input", listener);
  },
  onStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("status:changed", listener);
    return () => ipcRenderer.removeListener("status:changed", listener);
  },
  onProfiles: (callback) => {
    const listener = (_event, profiles) => callback(profiles);
    ipcRenderer.on("profiles:changed", listener);
    return () => ipcRenderer.removeListener("profiles:changed", listener);
  },
});
