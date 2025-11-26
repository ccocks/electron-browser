document.addEventListener('DOMContentLoaded', () => {
  const tabsContainer = document.querySelector('.tabs');
  const contentContainer = document.querySelector('.content');
  let tabCounter = 0;

  function createNewTab(url = 'https://www.google.com') {
    tabCounter++;
    const tabId = tabCounter;

    // Create new tab element
    const newTab = document.createElement('div');
    newTab.className = 'tab';
    newTab.dataset.tabId = tabId;
    newTab.innerHTML = `
      <span>Tab ${tabId}</span>
      <button class="close-tab">x</button>
    `;

    // Append new elements
    tabsContainer.insertBefore(newTab, tabsContainer.querySelector('.add-tab'));

    // Switch to the new tab
    switchTab(tabId);

    // Add event listeners
    newTab.addEventListener('click', () => switchTab(tabId));
    newTab.querySelector('.close-tab').addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(tabId);
    });

    // Navigate to the specified URL
    window.electron.send('navigate', { tabId, url });
  }

  function switchTab(tabId) {
    // Deactivate all tabs
    document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));

    // Activate the selected tab
    const tabElement = document.querySelector(`.tab[data-tab-id="${tabId}"]`);
    if (tabElement) tabElement.classList.add('active');

    window.electron.send('switch-tab', tabId);
  }

  function closeTab(tabId) {
    const tabToRemove = document.querySelector(`.tab[data-tab-id="${tabId}"]`);

    if (tabToRemove) {
      tabToRemove.remove();
    }

    window.electron.send('close-tab', tabId);

    // If the closed tab was active, switch to another tab
    if (tabToRemove.classList.contains('active')) {
      const remainingTab = document.querySelector('.tab');
      if (remainingTab) {
        switchTab(Number(remainingTab.dataset.tabId));
      }
    }
  }

  // Event listener for the add-tab button
  document.querySelector('.add-tab').addEventListener('click', () => createNewTab());

  // Create the initial tab
  createNewTab();

  const urlInput = document.getElementById('url-input');
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const url = urlInput.value;
      const activeTab = document.querySelector('.tab.active');
      if (activeTab) {
        const tabId = Number(activeTab.dataset.tabId);
        window.electron.send('navigate', { tabId, url });
      }
    }
  });

  window.electron.receive('update-url', ({ tabId, url }) => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab && Number(activeTab.dataset.tabId) === tabId) {
      urlInput.value = url;
    }
  });
});
