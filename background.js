// Opens links to a phone number in the WhatsApp tab which is already there, since
// WhatsApp works in only one tab at a time.
const WHATSAPP = "https://web.whatsapp.com/";

async function openLink({ search, alone }, from) {
  const tabs = await browser.tabs.query({ url: `${WHATSAPP}*` });
  // Another container, or a private window, can be another account.
  const [tab] = tabs
    .filter(tab => tab.cookieStoreId === from.cookieStoreId && tab.incognito === from.incognito)
    .sort((a, b) => b.lastAccessed - a.lastAccessed);
  if (!tab) return false;

  const url = `${WHATSAPP}send${search}`;
  const opened = await browser.tabs.sendMessage(tab.id, { type: "open-link", url }).catch(() => false);
  await browser.tabs.update(tab.id, opened ? { active: true } : { active: true, url });
  await browser.windows.update(tab.windowId, { focused: true });
  if (alone) await browser.tabs.remove(from.id);
  return true;
}

browser.runtime.onMessage.addListener((message, { tab }) => {
  if (message?.type === "link" && tab) return openLink(message, tab);
});
