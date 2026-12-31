# Uatizape

A quieter WhatsApp Web, without the clutter. An extension for Firefox.

## Features

- **No notification sound**: new messages arrive without the tone. Notifications still show, and calls still ring.
- **Conversation list**: shorter rows, so more conversations fit on the screen. The archived list too.
- **Narrow windows**: with a conversation open, the list shows only the photos and the unread counts. Point at it to open it.
- **Wide windows**: messages stop at a comfortable width.
- **Links to a phone number** (`wa.me`) go straight to the conversation, in the WhatsApp tab you already have open, without the page that offers the app.
- **Search**: ⌘K (Ctrl+K on Windows and Linux) opens WhatsApp’s own search from anywhere.
- **Less clutter**: no Calls, Status, Channels, Communities or Meta AI in the menu, no “Ask Meta AI” buttons and no invitations to download the app.

## Usage

- Everything works by itself on web.whatsapp.com.
- You can still call from a conversation, and the groups of your communities stay in the list, like the conversations with Meta AI that you already have.
- A text in a `wa.me` link only fills the message box. Nothing is sent until you send it.

## Privacy

No data leaves the browser. Uatizape doesn’t read, store or send messages or contacts. It is independent and not affiliated with WhatsApp or Meta.

## Development

```sh
npm ci --ignore-scripts   # install web-ext, in its locked version
npm test                  # run the tests
npm run lint              # validate the extension
npm run build             # build the .zip in web-ext-artifacts/
```

## Publishing

Raise `version` in `manifest.json` in the pull request. When it reaches `main`, GitHub Actions runs the checks and publishes the new version, with the listing in `store/amo.json`, on addons.mozilla.org.

## License

[MPL 2.0](LICENSE)
