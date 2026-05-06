# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Chrome/Brave extension (Manifest V3) that injects a UI overlay into WhatsApp Web (`https://web.whatsapp.com`). Current prototype (v0.1) is pure client-side — no backend, no AI.

## Loading the Extension

1. Open `chrome://extensions` (or `brave://extensions`)
2. Enable **Developer mode**
3. Click **Load unpacked** → select the `extension/` folder
4. Navigate to `https://web.whatsapp.com`

After any code change: click the **↺ refresh** icon on the extension card, then hard-reload WhatsApp Web.

## File Structure & Responsibilities

```
extension/
├── manifest.json          — MV3 config, permissions, content script registration
├── background.js          — Service worker (install hook only for now)
├── content.js             — Entry point: waitForWhatsApp → inject UI → observeMessages
├── styles.css             — All injected UI styles (topbar, sidebar, notification)
├── ui/
│   ├── topbar.js          — injectTopbar(): tab bar injected into WhatsApp <header>
│   ├── sidebar.js         — injectSidebar(): fixed right panel placeholder
│   └── notification.js    — showNotification(): one-per-session floating bubble
└── assets/
    └── logo.png           — Extension icon (128×128, must be added manually)
```

## Architecture

Content scripts load in this order (defined in `manifest.json`):

```
ui/sidebar.js → ui/topbar.js → ui/notification.js → content.js
```

All UI files define functions in the shared global scope. `content.js` calls them after WhatsApp's `#app` element appears. There are no ES modules — functions communicate via globals.

**Critical pattern — WhatsApp loads dynamically:**  
`content.js` polls for `#app` every 500 ms before injecting anything. Never skip this.

**Message detection** uses a `MutationObserver` on `[data-testid="conversation-panel-messages"]`. This element only exists when a chat is open, so `observeMessages()` must be called after opening a conversation.

## WhatsApp DOM Stability Warning

WhatsApp's class names are obfuscated and change without notice. Always target elements using:
- `data-testid` attributes
- `aria-label` attributes
- Structural/positional patterns

Never use generated class names like `.x1y9gkft` as selectors.

## Test Checklist (v0.1)

| Case | Expected |
|------|----------|
| Open WhatsApp Web | Floating bubble: "Hey Boss! May I help you?" appears top-right, disappears after 5 s |
| Refresh same tab | Bubble does NOT reappear (uses `sessionStorage`) |
| Open any chat | Top bar with [AI logo + 5 tabs] renders inside `<header>` |
| Click any tab | `console.log('[WA Assistant] Tab clicked: <name>')` fires |
| Sidebar visible | Dark panel (300 px) pinned to right edge with "Assistant Panel" heading |
| Receive a message | `console.log('NEW MESSAGE: <sender> <text>')` appears in DevTools |
