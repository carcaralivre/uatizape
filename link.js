// wa.me links end on this page, which only offers to open the app. Go straight to the
// conversation: in the WhatsApp tab, if there is one, or else in this tab.
if (/[?&]phone=\d/.test(location.search)) {
  const here = () => location.replace(`https://web.whatsapp.com/send${location.search}`);
  // A tab opened just for the link is closed. Any other goes back to where the link was.
  const alone = history.length === 1;
  browser.runtime.sendMessage({ type: "link", search: location.search, alone }).then(opened => {
    if (!opened) here();
    else if (!alone) history.back();
  }, here);
}
