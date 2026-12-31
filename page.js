// Runs in the page's world, to reach WhatsApp's own modules and shortcuts. When
// WhatsApp changes and a module isn't found, that feature stops and the rest goes on.
(() => {
  /** A module of WhatsApp's, or nothing while it hasn't loaded. */
  function whatsapp(name) {
    try {
      return window.require(name);
    } catch {
      return undefined;
    }
  }

  /** Changes a function which WhatsApp looks up in its module every time it's used. */
  function change(name, key, make) {
    return () => {
      const module = whatsapp(name);
      if (typeof module?.[key] !== "function") return false;
      module[key] = make(module[key]);
      return true;
    };
  }

  const off = () => () => false;
  // These are React hooks: WhatsApp's own still has to run every time.
  const hookOff = original => () => {
    original();
    return false;
  };

  // The rows of the conversation list get shorter, in the archived one too. WhatsApp
  // places each one by its height, so it has to come from here; styles.css then fits
  // the content.
  const LISTS = ["chat-list", "archived-chatlist"];
  const ROW = 60;
  const compactRows = new WeakMap();
  function compact(rows, usual) {
    let result = compactRows.get(rows);
    if (!result) {
      // Taller rows have a third line, which wouldn't fit. The archived list has only
      // conversations, so its rows don't have a type.
      result = rows.map(row => (row.type ?? "ROW_CHATS") === "ROW_CHATS" && [72, 76].includes(row.height ?? usual) ? { ...row, height: ROW } : row);
      compactRows.set(rows, result);
    }
    return result;
  }

  let pending = [
    // No sound for new messages. This is the only thing which plays that tone: calls
    // still ring, and voice messages and videos aren't touched. The notifications
    // themselves are already silent, as WhatsApp asks for.
    change("WAWebNotificationTone", "playNotification", () => () => {}),
    // Meta AI in the menu and in the search. Its conversations stay in the list.
    change("WAWebBotGating", "isBotShortcutEntryPointEnabled", off),
    change("WAWebBotGating", "isAiSearchAskButtonEnabled", off),
    // Invitations to download the app.
    change("WAWebDesktopUpsellPlatformAwareHooks", "useWAWebNativeAppUpsellPlatformCheck", hookOff),
    change("WAWebDesktopUpsellPlatformAwareHooks", "useWAWebDesktopUpsellPlatformCheck", hookOff),
    change("WAWebFlatList.react", "FlatList", FlatList => props => FlatList(
      LISTS.includes(props.testid) && Array.isArray(props.data)
        ? { ...props, data: compact(props.data, props.defaultItemHeight) }
        : props,
    )),
  ];
  let attempts = 240;
  const timer = setInterval(() => {
    pending = pending.filter(apply => !apply());
    if (!pending.length || !--attempts) clearInterval(timer);
  }, 250);

  // Tags what styles.css hides and can't find by itself: these have only a name on
  // them, in the person's language. What drew them doesn't depend on it.
  const MENU = {
    "WAWebCallsNavBarItemLoadable.react": "CallsNavBarItemLoadable",
    "WAWebStatusNavBarItem.react": "StatusNavBarItem",
    "WAWebNewslettersNavBarItem.react": "NewslettersNavBarItem", // Channels
    "WAWebCommunitiesNavBarItem.react": "CommunitiesNavBarItem",
  };
  const TAGS = [
    ["[data-navbar-item]", component => typeof component.type === "function" &&
      Object.entries(MENU).some(([name, key]) => whatsapp(name)?.[key] === component.type)],
    ['[data-testid="intro-panel-empty-state-action-tile-group"] > div span', component =>
      component.memoizedProps?.testid === "meta-ai-tile"],
  ];
  function tag() {
    for (const [selector, matches] of TAGS) {
      for (const element of document.querySelectorAll(`:is(${selector}):not([data-uatizape])`)) {
        const key = Object.keys(element).find(key => key.startsWith("__reactFiber$"));
        let component = element[key];
        for (let i = 0; component && i < 30 && !matches(component); i++) component = component.return;
        const hide = Boolean(component) && matches(component);
        element.dataset.uatizape = hide ? "hide" : "";
        // The arrow keys go through the menu by this, and would stop at hidden items.
        if (hide) delete element.dataset.navbarItem;
      }
    }
  }
  let frame;
  new MutationObserver(() => {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      tag();
    });
  }).observe(document, { childList: true, subtree: true });

  // Links to a phone number, sent by content.js. They open like the ones clicked in a
  // conversation, without loading WhatsApp again. Nothing is sent: a text in the link
  // only fills the message box.
  document.addEventListener("uatizape-open", event => {
    try {
      const command = whatsapp("WAWebApiParse").parseAPICmd(event.detail);
      const run = whatsapp("WAWebExecApiCmd");
      if (command.resultType === "MSG_SEND" && (run.default ?? run)({ cmdData: command, isExternal: true })) event.preventDefault();
    } catch (error) {
      console.warn("Uatizape: couldn’t open the link in this tab", error);
    }
  });

  // ⌘K (Ctrl+K on Windows and Linux) opens WhatsApp's own search over the page. In
  // Firefox it answers only to ⌃⌘K (Alt+K), so the simple shortcut is passed on as that.
  const mac = navigator.platform.startsWith("Mac");
  window.addEventListener("keydown", event => {
    if (!event.isTrusted || event.code !== "KeyK" || event.shiftKey || event.altKey) return;
    if (mac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return;
    if (!document.getElementById("side")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    event.target.dispatchEvent(new KeyboardEvent("keydown", {
      key: "k", code: "KeyK", keyCode: 75, which: 75, bubbles: true, cancelable: true, composed: true,
      ...(mac ? { metaKey: true, ctrlKey: true } : { altKey: true }),
    }));
  }, true);
})();
