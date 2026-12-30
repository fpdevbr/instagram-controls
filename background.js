chrome.runtime.onMessage.addListener((message, sender) => {
  if (message !== 'open-popup') return;
  (async () => {
    try {
      await chrome.action.openPopup({ windowId: sender.tab?.windowId });
    } catch {
      await chrome.windows.create({ url: 'popup.html', type: 'popup', width: 310, height: 640 });
    }
  })();
});
