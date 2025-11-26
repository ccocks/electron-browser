const { _electron: electron } = require('playwright');

(async () => {
  const electronApp = await electron.launch({ args: ['.'] });
  const window = await electronApp.firstWindow();

  // Wait for the initial page to load
  await window.waitForLoadState('domcontentloaded');

  await window.screenshot({ path: 'screenshots/initial_state.png' });

  await window.click('button.add-tab');

  await window.screenshot({ path: 'screenshots/after_add_tab.png' });

  await electronApp.close();
})();
