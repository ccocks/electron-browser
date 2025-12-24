const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  send: (channel, data) => {
    const validChannels = ['navigate', 'switch-tab', 'close-tab', 'back', 'forward', 'refresh', 'detach-tab', 'zoom-in', 'zoom-out', 'zoom-reset', 'add-bookmark', 'remove-bookmark', 'clear-cookies', 'open-site-settings', 'set-search-engine'];
    if (validChannels.includes(channel)) {
      ipcRenderer.send(channel, data);
    }
  },
  receive: (channel, func) => {
    const validChannels = ['update-url', 'update-navigation-state', 'new-tab', 'update-security-state', 'update-tab-title', 'bookmarks-updated'];
    if (validChannels.includes(channel)) {
      // Deliberately strip event as it includes `sender`
      ipcRenderer.on(channel, (event, ...args) => func(...args));
    }
  },
  invoke: (channel, ...args) => {
    const validChannels = ['get-bookmarks', 'get-history', 'get-search-engine'];
    if (validChannels.includes(channel)) {
      return ipcRenderer.invoke(channel, ...args);
    }
  }
});
