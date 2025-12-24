const fs = require('fs').promises;
const path = require('path');
const { app } = require('electron');

const bookmarksFilePath = path.join(app.getPath('userData'), 'bookmarks.json');

async function getBookmarks() {
  try {
    const data = await fs.readFile(bookmarksFilePath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function saveBookmarks(bookmarks) {
  await fs.writeFile(bookmarksFilePath, JSON.stringify(bookmarks, null, 2));
}

module.exports = { getBookmarks, saveBookmarks };
