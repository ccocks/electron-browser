const { app, BrowserWindow, ipcMain, BrowserView } = require('electron');
const path = require('path');

let win;
const views = {};
let activeTabId = null;
const BROWSER_VIEW_Y_OFFSET = 80;

function createWindow () {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.loadFile('index.html');

  ipcMain.on('navigate', (event, { tabId, url }) => {
    let view = views[tabId];
    if (!view) {
      view = new BrowserView();
      views[tabId] = view;
      win.addBrowserView(view);

      view.webContents.on('did-navigate', (event, url) => {
        win.webContents.send('update-url', { tabId, url });
      });
    }

    const [width, height] = win.getContentSize();
    view.setBounds({ x: 0, y: BROWSER_VIEW_Y_OFFSET, width, height: height - BROWSER_VIEW_Y_OFFSET });
    view.webContents.loadURL(url);
    activeTabId = tabId;
  });

  ipcMain.on('switch-tab', (event, tabId) => {
    const view = views[tabId];
    if (view) {
      win.setTopBrowserView(view);
      activeTabId = tabId;
    }
  });

  ipcMain.on('close-tab', (event, tabId) => {
    const view = views[tabId];
    if (view) {
      win.removeBrowserView(view);
      view.webContents.destroy();
      delete views[tabId];
    }
  });

  win.on('resize', () => {
    const [width, height] = win.getContentSize();
    for (const view of Object.values(views)) {
      view.setBounds({ x: 0, y: BROWSER_VIEW_Y_OFFSET, width, height: height - BROWSER_VIEW_Y_OFFSET });
    }
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
