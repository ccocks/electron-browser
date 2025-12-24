const fs = require('fs').promises;
const path = require('path');
const { app } = require('electron');

const historyFilePath = path.join(app.getPath('userData'), 'history.json');

async function getHistory() {
  try {
    const data = await fs.readFile(historyFilePath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function saveHistory(history) {
  await fs.writeFile(historyFilePath, JSON.stringify(history, null, 2));
}

module.exports = { getHistory, saveHistory };
