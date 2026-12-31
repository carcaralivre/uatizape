const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const run = (script, globals) => vm.runInNewContext(readFileSync(join(__dirname, "..", script), "utf8"), globals);
const settle = () => new Promise(done => setTimeout(done));
const plain = value => JSON.parse(JSON.stringify(value));

function linkPage(search, { answer, length = 1 }) {
  const page = { sent: [], went: [], back: 0 };
  run("link.js", {
    location: { search, replace: url => page.went.push(url) },
    history: { length, back: () => { page.back++; } },
    browser: { runtime: { sendMessage: async message => { page.sent.push(message); return answer(); } } },
  });
  return page;
}

test("a link goes to the open WhatsApp tab, or else to the conversation in its own tab", async () => {
  const search = "?phone=15551234567&text=hi";
  const own = `https://web.whatsapp.com/send${search}`;
  const pages = [
    linkPage(search, { answer: () => true }),
    linkPage(search, { answer: () => true, length: 3 }),
    linkPage(search, { answer: () => false }),
    linkPage(search, { answer: () => { throw new Error("No background"); } }),
  ];
  await settle();
  assert.deepEqual(pages.map(page => [page.sent[0].alone, page.back, page.went]), [
    [true, 0, []], [false, 1, []], [true, 0, [own]], [true, 0, [own]],
  ]);
  // Other links on that page, such as the ones to share a text, are left alone.
  assert.equal(linkPage("?text=hi", { answer: () => true }).sent.length, 0);
});

function background(tabs, answer) {
  const calls = [];
  let listener;
  run("background.js", {
    browser: {
      runtime: { onMessage: { addListener: callback => { listener = callback; } } },
      tabs: {
        query: async () => tabs,
        sendMessage: async (id, message) => { calls.push(["send", id, message.url]); return answer(); },
        update: async (id, changes) => { calls.push(["update", id, changes]); },
        remove: async id => { calls.push(["remove", id]); },
      },
      windows: { update: async (id, changes) => { calls.push(["window", id, changes]); } },
    },
  });
  const from = { id: 9, cookieStoreId: "default", incognito: false };
  return { calls, open: alone => listener({ type: "link", search: "?phone=1", alone }, { tab: from }) };
}
const whatsapp = (id, lastAccessed, more) => ({ id, windowId: 5, cookieStoreId: "default", incognito: false, lastAccessed, ...more });

test("the link opens in the last used WhatsApp tab of the same account, loading it only if needed", async () => {
  const url = "https://web.whatsapp.com/send?phone=1";
  const tabs = [whatsapp(1, 10), whatsapp(2, 20), whatsapp(3, 30, { cookieStoreId: "work" }), whatsapp(4, 40, { incognito: true })];
  const ready = background(tabs, () => true);
  assert.equal(await ready.open(true), true);
  assert.deepEqual(plain(ready.calls), [["send", 2, url], ["update", 2, { active: true }], ["window", 5, { focused: true }], ["remove", 9]]);

  // Signed out, or put to sleep.
  for (const answer of [() => false, () => { throw new Error("No tab"); }]) {
    const loading = background(tabs, answer);
    assert.equal(await loading.open(false), true);
    assert.deepEqual(plain(loading.calls.slice(1)), [["update", 2, { active: true, url }], ["window", 5, { focused: true }]]);
  }

  const none = background(tabs.slice(2), () => true);
  assert.equal(await none.open(true), false);
  assert.equal(none.calls.length, 0);
});

function page(modules, { platform = "MacIntel", menu = [] } = {}) {
  const handlers = {};
  let drawn;
  const listen = (name, callback) => { handlers[name] = callback; };
  let tick;
  const window = { addEventListener: listen, require: name => {
    if (!modules[name]) throw new Error("Unknown module");
    return modules[name];
  } };
  run("page.js", {
    window, console: { warn() {} }, navigator: { platform },
    document: { addEventListener: listen, getElementById: () => ({}),
      querySelectorAll: selector => selector.includes("[data-navbar-item]") ? menu.filter(item => !("uatizape" in item.dataset)) : [] },
    MutationObserver: class { constructor(callback) { drawn = callback; } observe() {} },
    requestAnimationFrame: callback => { callback(); },
    KeyboardEvent: class { constructor(type, options) { Object.assign(this, { type, ...options }); } },
    setInterval: callback => { tick = callback; return 1; },
    clearInterval: () => { tick = null; },
  });
  return { handlers, drawn: () => drawn(), tick: () => tick?.(), waiting: () => Boolean(tick) };
}

test("WhatsApp's modules are changed as they load, and only the right ones", () => {
  const played = [];
  const hooks = [];
  const lists = [];
  const modules = {};
  const { tick, waiting } = page(modules);
  tick();
  assert.ok(waiting());
  Object.assign(modules, {
    "WAWebNotificationTone": { playNotification: () => played.push("tone") },
    "WAWebBotGating": { isBotShortcutEntryPointEnabled: () => true, isAiSearchAskButtonEnabled: () => true, isAiChatThreadsEnabled: () => true },
    "WAWebDesktopUpsellPlatformAwareHooks": {
      useWAWebNativeAppUpsellPlatformCheck: () => hooks.push("native"), useWAWebDesktopUpsellPlatformCheck: () => hooks.push("desktop"),
    },
    "WAWebFlatList.react": { FlatList: props => { lists.push(props); return "list"; } },
  });
  tick();
  assert.ok(!waiting());

  modules.WAWebNotificationTone.playNotification();
  assert.deepEqual(played, []);
  assert.equal(modules.WAWebBotGating.isBotShortcutEntryPointEnabled(), false);
  assert.equal(modules.WAWebBotGating.isAiSearchAskButtonEnabled(), false);
  assert.equal(modules.WAWebBotGating.isAiChatThreadsEnabled(), true);
  // React needs its hooks to run every time.
  assert.equal(modules.WAWebDesktopUpsellPlatformAwareHooks.useWAWebNativeAppUpsellPlatformCheck(), false);
  assert.equal(modules.WAWebDesktopUpsellPlatformAwareHooks.useWAWebDesktopUpsellPlatformCheck(), false);
  assert.deepEqual(hooks, ["native", "desktop"]);

  const { FlatList } = modules["WAWebFlatList.react"];
  const data = [{ type: "ROW_CHATS", height: 76 }, { type: "ROW_CHATS" }, { type: "ROW_CHATS", height: 92 }, { type: "ROW_COMMUNITIES", height: 72 }];
  assert.equal(FlatList({ testid: "chat-list", data, defaultItemHeight: 76 }), "list");
  FlatList({ testid: "chat-list", data, defaultItemHeight: 76 });
  FlatList({ testid: "emoji", data });
  // The archived list has only conversations, without a type.
  FlatList({ testid: "archived-chatlist", data: [{ height: 76 }, { height: 92 }] });
  assert.deepEqual(plain(lists[0].data.map(row => row.height)), [60, 60, 92, 72]);
  assert.equal(lists[1].data, lists[0].data); // The same rows aren't drawn again.
  assert.equal(lists[2].data, data);
  assert.equal(data[0].height, 76);
  assert.deepEqual(plain(lists[3].data), [{ height: 60 }, { height: 92 }]);
});

test("the menu keeps only the wanted items, whatever its language", () => {
  const items = {
    "WAWebChatsNavBarItem.react": "ChatsNavBarItem", "WAWebCallsNavBarItemLoadable.react": "CallsNavBarItemLoadable",
    "WAWebStatusNavBarItem.react": "StatusNavBarItem", "WAWebNewslettersNavBarItem.react": "NewslettersNavBarItem",
    "WAWebCommunitiesNavBarItem.react": "CommunitiesNavBarItem", "WAWebMediaHubNavBarItem.react": "default",
  };
  const modules = Object.fromEntries(Object.entries(items).map(([name, key]) => [name, { [key]: () => {} }]));
  // Each button, inside the component which drew it, a few levels up.
  const button = type => ({ dataset: { navbarItem: "true" }, __reactFiber$x: { type: "button", return: { type: "div", return: { type, return: null } } } });
  const menu = Object.entries(items).map(([name, key]) => button(modules[name][key]));
  const { drawn } = page(modules, { menu });
  drawn();
  assert.deepEqual(menu.map(item => item.dataset.uatizape), ["", "hide", "hide", "hide", "hide", ""]);
  // Only the visible ones are left for the arrow keys.
  assert.deepEqual(menu.map(item => item.dataset.navbarItem), ["true", undefined, undefined, undefined, undefined, "true"]);

  // An item whose module WhatsApp renamed just stays there.
  const unknown = [button(undefined), button(() => {})];
  page({}, { menu: unknown }).drawn();
  assert.deepEqual(unknown.map(item => item.dataset.uatizape), ["", ""]);
});

test("the simple shortcut is passed on as WhatsApp's own", () => {
  const press = (platform, keys, code = "KeyK") => {
    const { handlers } = page({}, { platform });
    const event = { isTrusted: true, code, sent: null, prevented: false, ...keys,
      preventDefault() { this.prevented = true; }, stopImmediatePropagation() {}, target: { dispatchEvent: sent => { event.sent = sent; } } };
    handlers.keydown(event);
    return event.prevented && ["metaKey", "ctrlKey", "altKey"].filter(key => event.sent[key]);
  };
  assert.deepEqual(press("MacIntel", { metaKey: true }), ["metaKey", "ctrlKey"]);
  assert.deepEqual(press("Win32", { ctrlKey: true }), ["altKey"]);
  assert.equal(press("MacIntel", { metaKey: true, ctrlKey: true }), false);
  assert.equal(press("MacIntel", { ctrlKey: true }), false);
  assert.equal(press("MacIntel", { metaKey: true, shiftKey: true }), false);
  assert.equal(press("MacIntel", { metaKey: true }, "KeyJ"), false);
});

test("a link inside WhatsApp opens only if WhatsApp takes it", () => {
  const open = (resultType, answer) => {
    const { handlers } = page({ WAWebApiParse: { parseAPICmd: () => ({ resultType }) }, WAWebExecApiCmd: answer });
    let taken = false;
    handlers["uatizape-open"]({ detail: "https://web.whatsapp.com/send?phone=1", preventDefault: () => { taken = true; } });
    return taken;
  };
  assert.equal(open("MSG_SEND", () => true), true);
  assert.equal(open("MSG_SEND", () => false), false);
  assert.equal(open("GROUP_INVITE", () => true), false);
  assert.equal(open("MSG_SEND", () => { throw new Error("Changed"); }), false);
});

test("the open tab answers yes only when signed in and with the link taken", async () => {
  const ask = async (type, { ready, taken }) => {
    let listener;
    run("content.js", {
      browser: { runtime: { onMessage: { addListener: callback => { listener = callback; } } } },
      document: { getElementById: () => ready ? {} : null, dispatchEvent: event => !(event.cancelable && taken) },
      CustomEvent: class { constructor(name, options) { Object.assign(this, { name, ...options }); } },
    });
    return listener({ type, url: "https://web.whatsapp.com/send?phone=1" });
  };
  assert.equal(await ask("open-link", { ready: true, taken: true }), true);
  assert.equal(await ask("open-link", { ready: true, taken: false }), false);
  assert.equal(await ask("open-link", { ready: false, taken: true }), false);
  assert.equal(await ask("other", { ready: true, taken: true }), undefined);
});
