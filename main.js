const { app, BrowserWindow, ipcMain, BrowserView, Menu } = require('electron');
const path = require('path');

let windows = [];
const views = {};
const BROWSER_VIEW_Y_OFFSET = 80;

function createWindow (viewToAttach) {
  let win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.loadFile('index.html');

  windows.push(win);

  win.on('closed', () => {
    const browserViews = win.getBrowserViews();
    for (const view of browserViews) {
      view.webContents.destroy();
      for (const [key, value] of Object.entries(views)) {
        if (value === view) {
          delete views[key];
        }
      }
    }
    windows = windows.filter(w => w !== win);
  });

  win.on('resize', () => {
    const [width, height] = win.getContentSize();
    for (const view of win.getBrowserViews()) {
      view.setBounds({ x: 0, y: BROWSER_VIEW_Y_OFFSET, width, height: height - BROWSER_VIEW_Y_OFFSET });
    }
  });

  if (viewToAttach) {
    win.addBrowserView(viewToAttach);
    const [width, height] = win.getContentSize();
    viewToAttach.setBounds({ x: 0, y: BROWSER_VIEW_Y_OFFSET, width, height: height - BROWSER_VIEW_Y_OFFSET });
  }
}

app.whenReady().then(() => {
  createWindow();

  const menuTemplate = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New Tab',
          accelerator: 'CmdOrCtrl+T',
          click: () => {
            const focusedWindow = BrowserWindow.getFocusedWindow();
            if (focusedWindow) {
              focusedWindow.webContents.send('new-tab');
            }
          }
        },
        {
          label: 'New Window',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            createWindow();
          }
        },
        {
          type: 'separator'
        },
        {
          role: 'quit'
        }
      ]
    },
    {
      label: 'Developer',
      submenu: [
        {
          role: 'toggleDevTools'
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);
});

ipcMain.on('navigate', (event, { tabId, url }) => {
  let view = views[tabId];
  if (!view) {
    view = new BrowserView();
    views[tabId] = view;
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    senderWindow.addBrowserView(view);

    view.webContents.on('did-navigate', (event, url) => {
      senderWindow.webContents.send('update-url', { tabId, url });
    });

    view.webContents.on('did-finish-load', () => {
      const url = view.webContents.getURL();
      const isSecure = url.startsWith('https://');
      const canGoBack = view.webContents.canGoBack();
      const canGoForward = view.webContents.canGoForward();
      senderWindow.webContents.send('update-navigation-state', { tabId, canGoBack, canGoForward });
      senderWindow.webContents.send('update-security-state', { tabId, isSecure });
    });
  }

  const [width, height] = BrowserWindow.fromWebContents(event.sender).getContentSize();
  view.setBounds({ x: 0, y: BROWSER_VIEW_Y_OFFSET, width, height: height - BROWSER_VIEW_Y_OFFSET });
  view.webContents.loadURL(url);
});

ipcMain.on('switch-tab', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    senderWindow.setTopBrowserView(view);
  }
});

ipcMain.on('close-tab', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    senderWindow.removeBrowserView(view);
    view.webContents.destroy();
    delete views[tabId];
  }
});

ipcMain.on('detach-tab', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    senderWindow.removeBrowserView(view);
    createWindow(view);
  }
});

ipcMain.on('back', (event, tabId) => {
  const view = views[tabId];
  if (view && view.webContents.canGoBack()) {
    view.webContents.goBack();
  }
});

ipcMain.on('forward', (event, tabId) => {
  const view = views[tabId];
  if (view && view.webContents.canGoForward()) {
    view.webContents.goForward();
  }
});

ipcMain.on('refresh', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    view.webContents.reload();
  }
});

ipcMain.on('zoom-in', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    view.webContents.setZoomFactor(view.webContents.getZoomFactor() + 0.1);
  }
});

ipcMain.on('zoom-out', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    view.webContents.setZoomFactor(view.webContents.getZoomFactor() - 0.1);
  }
});

ipcMain.on('zoom-reset', (event, tabId) => {
  const view = views[tabId];
  if (view) {
    view.webContents.setZoomFactor(1);
  }
});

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
