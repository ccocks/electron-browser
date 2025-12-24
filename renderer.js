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

  new Sortable(tabsContainer, {
    animation: 150,
    filter: '.add-tab',
    onEnd: (evt) => {
      if (evt.pullMode === 'clone' || !tabsContainer.contains(evt.item)) {
        // The item was dragged out of the tabs container
        const tabId = Number(evt.item.dataset.tabId);
        window.electron.send('detach-tab', tabId);
        closeTab(tabId);
      } else {
        // The item was reordered within the tabs container
        const itemEl = evt.item; // dragged HTMLElement
        tabsContainer.insertBefore(itemEl, tabsContainer.querySelector('.add-tab'));
      }
    }
  });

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

  const backBtn = document.getElementById('back-btn');
  const forwardBtn = document.getElementById('forward-btn');
  const refreshBtn = document.getElementById('refresh-btn');

  backBtn.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab) {
      const tabId = Number(activeTab.dataset.tabId);
      window.electron.send('back', tabId);
    }
  });
  forwardBtn.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab) {
      const tabId = Number(activeTab.dataset.tabId);
      window.electron.send('forward', tabId);
    }
  });
  refreshBtn.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab) {
      const tabId = Number(activeTab.dataset.tabId);
      window.electron.send('refresh', tabId);
    }
  });

  window.electron.receive('update-navigation-state', ({ tabId, canGoBack, canGoForward }) => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab && Number(activeTab.dataset.tabId) === tabId) {
      backBtn.disabled = !canGoBack;
      forwardBtn.disabled = !canGoForward;
    }
  });

  window.electron.receive('new-tab', () => createNewTab());

  window.electron.receive('update-tab-title', ({ tabId, title }) => {
    const tab = document.querySelector(`.tab[data-tab-id="${tabId}"]`);
    if (tab) {
      tab.querySelector('span').textContent = title;
    }
  });

  window.electron.receive('update-security-state', ({ tabId, isSecure }) => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab && Number(activeTab.dataset.tabId) === tabId) {
      const padlock = document.getElementById('padlock');
      padlock.textContent = isSecure ? '🔒' : '🔓';
    }
  });

  const padlock = document.getElementById('padlock');
  padlock.addEventListener('click', () => {
    const url = urlInput.value;
    window.electron.send('open-site-settings', url);
  });

  const starBtn = document.getElementById('star-btn');
  const bookmarksBar = document.getElementById('bookmarks-bar');
  let bookmarks = [];

  async function renderBookmarks() {
    bookmarks = await window.electron.invoke('get-bookmarks');
    bookmarksBar.innerHTML = '';
    for (const bookmark of bookmarks) {
      const bookmarkEl = document.createElement('div');
      bookmarkEl.className = 'bookmark';
      bookmarkEl.textContent = bookmark.title;
      bookmarkEl.addEventListener('click', () => {
        const activeTab = document.querySelector('.tab.active');
        if (activeTab) {
          const tabId = Number(activeTab.dataset.tabId);
          window.electron.send('navigate', { tabId, url: bookmark.url });
        }
      });
      bookmarksBar.appendChild(bookmarkEl);
    }
  }

  starBtn.addEventListener('click', () => {
    const url = urlInput.value;
    const isBookmarked = bookmarks.some(b => b.url === url);
    if (isBookmarked) {
      window.electron.send('remove-bookmark', url);
    } else {
      const activeTab = document.querySelector('.tab.active');
      if (activeTab) {
        const tabId = Number(activeTab.dataset.tabId);
        window.electron.send('add-bookmark', tabId);
      }
    }
  });

  window.electron.receive('bookmarks-updated', () => {
    renderBookmarks();
  });

  window.electron.receive('update-url', ({ tabId, url }) => {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab && Number(activeTab.dataset.tabId) === tabId) {
      urlInput.value = url;
      const isBookmarked = bookmarks.some(b => b.url === url);
      starBtn.textContent = isBookmarked ? '★' : '☆';
    }
  });

  renderBookmarks();

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey) {
      const activeTab = document.querySelector('.tab.active');
      if (activeTab) {
        const tabId = Number(activeTab.dataset.tabId);
        switch (e.key) {
          case '+':
          case '=':
            window.electron.send('zoom-in', tabId);
            break;
          case '-':
            window.electron.send('zoom-out', tabId);
            break;
          case '0':
            window.electron.send('zoom-reset', tabId);
            break;
        }
      }
    }
  });
});
