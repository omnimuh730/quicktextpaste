const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("quickPaste", {
  listProfiles: () => ipcRenderer.invoke("profiles:list"),
  saveProfile: (profile) => ipcRenderer.invoke("profiles:save", profile),
  createProfile: (name) => ipcRenderer.invoke("profiles:create", name),
  renameProfile: (oldName, newName) =>
    ipcRenderer.invoke("profiles:rename", oldName, newName),
  deleteProfile: (name) => ipcRenderer.invoke("profiles:delete", name),
  getStatus: () => ipcRenderer.invoke("status:get"),
  setListening: (listening) => ipcRenderer.invoke("listening:set", listening),
  promptAccessibility: () => ipcRenderer.invoke("accessibility:prompt"),
  openSettingsFolder: () => ipcRenderer.invoke("settings:open"),
  onStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("status:changed", listener);
    return () => ipcRenderer.removeListener("status:changed", listener);
  },
});
