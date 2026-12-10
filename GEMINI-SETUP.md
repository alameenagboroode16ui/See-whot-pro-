# Humanoid online brain (Google Gemini + Google Search)

Humanoid answers maths, health, food, trading, capitals, school and more **offline**. For everything else (who-is questions, news, live events, other languages) the page asks **your server** (`/api/humanoid`), and the server asks Gemini **with Google Search turned on**, so answers are current.

## The one thing you must set - on Render
Render > your service > **Environment** > **Add variable**

| Key (exact) | Value |
|---|---|
| `GEMINI_API_KEY` | your Gemini key (starts with `AQ.` or `AIza`), no spaces, no quotes |

Save - Render redeploys by itself. If you upload new files to GitHub, Render redeploys automatically too (or press **Manual Deploy > Deploy latest commit**).

The key lives **only** in Render. It is not in `server.js` and never goes to GitHub or to the browser. (Google switches off keys it finds in GitHub files - that is why the key is no longer stored in the code.)

## How the server calls Google
`POST https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent` with the header `x-goog-api-key: <your key>` and the tool `{"google_search":{}}`.
Native Gemini API only - no Vertex AI, no `Authorization: Bearer`, no `/openai/` endpoint.
If a model name is refused it tries `gemini-2.5-flash`, then asks Google which Flash models your key can use. If Google Search is refused, it answers without search for 15 minutes and keeps working.

## Easiest check - right inside the app
Open **Chats > Humanoid** and type **debug**. Humanoid tells you, in plain words:
- is the server on Render the NEW version (or an old one)?
- is the Gemini key set in Render?
- are the pictures uploaded?
- does Google accept the key, and does Google Search work?
and exactly what to do. When Humanoid cannot reach its online brain it also shows a small "type debug" tip under the answer.

## Check that it works (plain English)
Open: **https://YOUR-APP.onrender.com/api/humanoid/status**
It shows whether the key works, whether Google Search works, which model is used, and what to do if not. It never shows the key. (Once every 30 seconds.)

## When something is wrong
- **Browser console** (Chrome > menu > More tools > Developer tools > Console): lines starting `[Humanoid] online brain failed - HTTP ...` show the real reason Google gave.
- **Render > Logs**: lines starting `[humanoid]` show the same.
- The chat only shows "I'm still getting updated" when the online brain failed - the reason is in the two places above.

## Search results and Google's rules
When an answer used Google Search, Humanoid shows the **sources** under the answer and Google's **Search suggestions** box (Google requires this). Searched answers are not saved for later, so news stays fresh.

## Optional settings (Render > Environment)
- `GEMINI_MODEL` - default `gemini-flash-latest`
- `GEMINI_SEARCH=off` - turns Google Search off
- `GEMINI_DAILY_LIMIT` - default 3000 online questions per day for the whole app

Built-in limits: 40 online questions per hour per phone.
