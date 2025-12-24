const { app, BrowserWindow, ipcMain, BrowserView, Menu, session } = require('electron');
const path = require('path');
const { getBookmarks, saveBookmarks } = require('./bookmarks');
const { getHistory, saveHistory } = require('./history');

let windows = [];
const views = {};
const BROWSER_VIEW_Y_OFFSET = 80;

function createWindow (options) {
  let viewToAttach = options && options.viewToAttach;
  let isPrivate = options && options.private;

  const ses = isPrivate ? session.fromPartition(`persist:private${Date.now()}`) : session.defaultSession;

  let win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      session: ses
    }
  });

  win.loadFile('index.html');

  win.isPrivate = isPrivate;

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
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            const focusedWindow = BrowserWindow.getFocusedWindow();
            if (focusedWindow) {
              focusedWindow.webContents.send('new-tab', 'settings.html');
            }
          }
        },
        {
          label: 'New Private Window',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => {
            createWindow({ private: true });
          }
        },
        {
          type: 'separator'
        },
        {
          label: 'Passwords',
          enabled: false
        },
        {
          label: 'Autofill',
          enabled: false
        },
        {
          label: 'Profiles',
          enabled: false
        },
        {
          label: 'History',
          accelerator: 'CmdOrCtrl+H',
          click: () => {
            const focusedWindow = BrowserWindow.getFocusedWindow();
            if (focusedWindow) {
              focusedWindow.webContents.send('new-tab', 'history.html');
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
  const senderWindow = BrowserWindow.fromWebContents(event.sender);
  let view = views[tabId];
  if (!view) {
    view = new BrowserView({ webPreferences: { session: senderWindow.webContents.session } });
    views[tabId] = view;
    senderWindow.addBrowserView(view);

    view.webContents.on('did-navigate', (event, url) => {
      senderWindow.webContents.send('update-url', { tabId, url });
    });

    view.webContents.on('did-finish-load', async () => {
      const url = view.webContents.getURL();
      const isSecure = url.startsWith('https://');
      const canGoBack = view.webContents.canGoBack();
      const canGoForward = view.webContents.canGoForward();
      senderWindow.webContents.send('update-navigation-state', { tabId, canGoBack, canGoForward });
      senderWindow.webContents.send('update-security-state', { tabId, isSecure });

      if (!senderWindow.isPrivate) {
        const history = await getHistory();
        history.push({ url, title: view.webContents.getTitle(), date: Date.now() });
        await saveHistory(history);
      }
    });

    view.webContents.on('page-title-updated', (event, title) => {
      senderWindow.webContents.send('update-tab-title', { tabId, title });
    });
  }

  const [width, height] = BrowserWindow.fromWebContents(event.sender).getContentSize();
  view.setBounds({ x: 0, y: BROWSER_VIEW_Y_OFFSET, width, height: height - BROWSER_VIEW_Y_OFFSET });

  if (url.endsWith('.html')) {
    view.webContents.loadFile(url);
  } else {
    try {
      new URL(url);
      view.webContents.loadURL(url);
    } catch (err) {
      if (url.includes('.')) {
        view.webContents.loadURL(`https://${url}`);
      } else {
        view.webContents.loadURL(`${searchEngine}${url}`);
      }
    }
  }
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
    createWindow({ viewToAttach: view });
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

ipcMain.handle('get-bookmarks', async () => {
  return await getBookmarks();
});

ipcMain.on('add-bookmark', async (event, tabId) => {
  const view = views[tabId];
  if (view) {
    const bookmarks = await getBookmarks();
    bookmarks.push({ url: view.webContents.getURL(), title: view.webContents.getTitle() });
    await saveBookmarks(bookmarks);
    for (const win of windows) {
      win.webContents.send('bookmarks-updated');
    }
  }
});

ipcMain.on('remove-bookmark', async (event, url) => {
  let bookmarks = await getBookmarks();
  bookmarks = bookmarks.filter(b => b.url !== url);
  await saveBookmarks(bookmarks);
  for (const win of windows) {
    win.webContents.send('bookmarks-updated');
  }
});

ipcMain.handle('get-history', async () => {
  return await getHistory();
});

ipcMain.on('clear-cookies', (event, url) => {
  const { session } = require('electron');
  session.defaultSession.cookies.remove(url, () => {});
});

ipcMain.on('open-site-settings', (event, url) => {
  const win = new BrowserWindow({
    width: 400,
    height: 200,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  win.loadFile('site-settings.html', { query: { url } });
});

let searchEngine = 'https://www.google.com/search?q=';

ipcMain.handle('get-search-engine', () => {
  return searchEngine;
});

ipcMain.on('set-search-engine', (event, newSearchEngine) => {
  searchEngine = newSearchEngine;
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
