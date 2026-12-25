# Gatha AI — Pixel Edition

A lightweight, dependency-free chat interface for the Gatha AI assistant.
Plain HTML, CSS, and JavaScript served as a static site via GitHub Pages.

Published site: <https://horizon-x-dev.github.io/chatbot/>

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Semantic markup: header, welcome state, chat log, composer |
| `style.css` | Design tokens, layout, responsive rules, motion |
| `index.js` | Chat state, API requests, rendering, viewport handling |
| `gatha_ai_bot_icon.png` | Brand mark and bot avatar (also used as favicon) |
| `gatha_ai_*.png` | Original pixel-art identity assets (kept for reference) |

## Chat API

The frontend talks to the existing Cloudflare Worker:

- Endpoint: `https://chatbot-api-gatha.akunalt2727.workers.dev`
- Method: `POST`
- Request body: `{ "messages": [{ "role": "user" | "assistant", "content": "..." }] }`
- Response body: `{ "result": "..." }`

The most recent 12 messages (6 exchanges) are sent as conversation context.
No API keys or secrets live in the frontend.

## Behaviour

- Enter sends, Shift + Enter inserts a new line (desktop); the send button works on touch devices.
- The textarea grows up to about six lines, then scrolls.
- The typing indicator is replaced by the answer, or by a readable error message if the request fails.
- The connection label switches to Offline when the browser goes offline or a network request fails.
- Failed turns are removed from the context so a retry doesn't duplicate them.
- `visualViewport` keeps the composer above the virtual keyboard on mobile.

## Run locally

Open `index.html` directly, or serve the folder:

```bash
python -m http.server 8000
```

Then visit <http://localhost:8000>.
