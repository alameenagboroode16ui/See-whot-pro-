# Humanoid online brain (Google Gemini + Google Search)

Humanoid answers maths, health, food, trading, capitals, school and more **offline**. For everything else - who-is questions, news, live events, other languages - it searches online as long as the phone has internet.

## The one thing you must set - on Render
Render > your service > **Environment** > **Add variable**

| Key (exact) | Value |
|---|---|
| `GEMINI_API_KEY` | your Gemini key, no spaces, no quotes |

Save - Render redeploys by itself. The key lives **only** in Render (never in a file on GitHub).

## Optional settings (Render > Environment)
| Key | What it does |
|---|---|
| `GEMINI_SEARCH` | Google Search is **ON by default**. Only the value `off` (or `false`, `0`, `no`) turns it off. `on`, `ON`, ` on `, `true` or leaving it out = ON. You do not need to add this at all. |
| `GEMINI_MODEL` | Force a model to be tried first (for example `gemini-3.5-flash`). Not needed. |
| `GEMINI_DAILY_LIMIT` | Max online questions per day for the whole app (default 3000). |

## How Humanoid finds an answer (in this order)
1. **Offline knowledge** (maths, health, food, capitals, school, ...) - instant, free.
2. **Gemini + Google Search** through your server. Models are tried in turn: `gemini-2.5-flash`, `gemini-3.5-flash`, `gemini-flash-latest`, `gemini-2.0-flash`, `gemini-1.5-flash`, then the newest Flash models Google lists for your key. A busy model (503), a limited model (429) or a retired model (404) just moves on to the next one, and busy ones get a second chance after a moment. (Google has retired `gemini-2.0-flash` and `gemini-1.5-flash`, so they are last resorts.)
3. **Wikipedia** (no key needed) for "who / what / where" questions, with a link to the article.
4. A **"🔎 Search Google for this"** button - always works when the user is online.
If the phone itself is offline, Humanoid says so and asks the user to connect.

The server only uses the native Gemini API: `https://generativelanguage.googleapis.com/v1beta/...` with the header `x-goog-api-key`. No Vertex AI, no Bearer token, no OpenAI-style endpoint.

## Check that it works
Open **Chats > Humanoid** and type **debug**. It tells you in plain words: server version, key set or missing, pictures, whether Google answers, whether Google Search works, which models were tried, and what to do.
Or open `https://YOUR-APP.onrender.com/api/humanoid/status` (once every 30 seconds).
Real errors are also in the browser console (`[Humanoid] ...`) and in Render > Logs (`[humanoid] ...`).

## Common messages
- **HTTP 503 "high demand"** - Google's model is busy. Temporary; Humanoid already tries the other models.
- **HTTP 401 "API key not valid"** - Render's `GEMINI_API_KEY` is wrong or was switched off.
- **HTTP 429** - the free quota of that model is used up for now.
- **HTTP 404** - that model is retired for your key (the next one is used automatically).

## Search results and Google's rules
When an answer used Google Search, Humanoid shows the **sources** and Google's **Search suggestions** box (Google requires it). Searched answers are not saved, so news stays fresh.
