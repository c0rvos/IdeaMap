const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ideamapDesktop", {
  platform: process.platform,
  openFile: (file) => ipcRenderer.invoke("ideamap:open-file", file),
  windowControls: {
    minimize: () => ipcRenderer.invoke("window:minimize"),
    toggleMaximize: () => ipcRenderer.invoke("window:toggle-maximize"),
    close: () => ipcRenderer.invoke("window:close"),
    onMaximizeChange: (callback) => {
      const listener = (_event, maximized) => callback(maximized);
      ipcRenderer.on("window:maximized", listener);
      return () => ipcRenderer.removeListener("window:maximized", listener);
    },
  },
  storage: {
    getDir: () => ipcRenderer.invoke("storage:get-dir"),
    chooseDir: () => ipcRenderer.invoke("storage:choose-dir"),
    read: (name) => ipcRenderer.invoke("storage:read", name),
    write: (name, content) => ipcRenderer.invoke("storage:write", name, content),
    readMedia: (key) => ipcRenderer.invoke("storage:read-media", key),
    writeMedia: (key, type, data) =>
      ipcRenderer.invoke("storage:write-media", key, type, data),
    deleteMedia: (key) => ipcRenderer.invoke("storage:delete-media", key),
    listMedia: () => ipcRenderer.invoke("storage:list-media"),
  },
});
