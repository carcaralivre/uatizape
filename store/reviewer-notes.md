# Uatizape: notes for AMO

The name, summary, description and categories are in `amo.json`, and `publish.yml` sends them with each version. The rest is set by hand in the Developer Hub.

- Icon: `icons/uatizape.png`, sent by `store-icon.yml`
- Screenshots: 1) The shorter list and a conversation at a comfortable width; 2) A narrow window, with only the photos

## Notes to the reviewer

Content scripts and a stylesheet on web.whatsapp.com, and a content script on api.whatsapp.com/send, where wa.me links end. No remote code, no storage, no requests of its own, no build step.

- `page.js` runs in the page world, to reach WhatsApp's own modules. It replaces the function which plays the notification tone, makes the checks for the Meta AI buttons and for the app promos answer no, and gives the rows of the conversation list a smaller height. It passes ⌘K / Ctrl+K on as WhatsApp's own shortcut for its search. It tags the Calls, Status, Channels and Communities items of the menu and the Meta AI tile for `styles.css` to hide.
- `link.js` and `background.js`: a link to a phone number opens in the WhatsApp tab which is already open, through `content.js` and `page.js`, with the function WhatsApp uses for links inside conversations. Without such a tab, the link's own tab goes to web.whatsapp.com/send. Messages are never sent.
- `styles.css`: hides the tagged items and has the layout of the list and of the conversation.

It doesn't read messages or contacts.

The name is a play on words. The extension isn't affiliated with WhatsApp, and the listing says so.
