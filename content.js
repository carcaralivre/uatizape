// Links to a phone number, sent by background.js to the open WhatsApp tab. page.js
// opens them and cancels the event to say so. Without the list of conversations,
// WhatsApp is still loading or signed out, and can't open them.
browser.runtime.onMessage.addListener(message => {
  if (message?.type !== "open-link") return;
  const ready = document.getElementById("side");
  return Promise.resolve(Boolean(ready) &&
    !document.dispatchEvent(new CustomEvent("uatizape-open", { cancelable: true, detail: message.url })));
});
