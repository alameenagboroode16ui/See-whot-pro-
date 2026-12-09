# Humanoid online brain (Google Gemini) - setup

Humanoid works **offline** with its built-in knowledge. When it does not know something, or when someone writes in a language other than English, the page asks **your server** (`/api/humanoid`), and the server asks Gemini. The key is only ever used by `server.js` - it is never sent to the browser.

## Option A - already done
Your key is stored in `server.js` on the line starting `const GEMINI_KEY_IN_FILE=`. Upload and it works. **Only do this with a PRIVATE GitHub repository.**

## Option B - safer (recommended once you launch)
1. Make a new key at https://aistudio.google.com/apikey
2. Render → your service → **Environment** → add `GEMINI_API_KEY` = your key.
3. In `server.js` change the line to `const GEMINI_KEY_IN_FILE='';` and push to GitHub.
The environment variable always wins over the file.

## Optional settings (Render → Environment)
- `GEMINI_MODEL` - default `gemini-flash-latest`
- `GEMINI_DAILY_LIMIT` - default 3000 questions per day for the whole app

## Limits built in
40 online questions per hour per phone, 30 teachings per day per phone, daily cap above. If Gemini is not reachable, Humanoid answers with a friendly message and keeps working offline.

## If Humanoid does not answer online - read this first
Open this page on your live game (use your own Render link):

**https://YOUR-APP.onrender.com/api/humanoid/status**

It tells you in plain English whether Google accepts the key, which model/door it found, and what to do. It never shows the key. (It can be used once every 30 seconds.)

The server tries everything for you: the Gemini API first, then Vertex AI (new keys that start with `AQ.` can be either kind), and it asks Google which "flash" model your key may use. If everything fails, the real reason is printed in **Render > Logs** (lines starting with `[humanoid]`).

Common reasons:
- Render has its own `GEMINI_API_KEY` set to an old or wrong key. That one always wins over the file - delete it or fix it.
- The key was deleted/regenerated in Google AI Studio, or the free quota is finished.
- The service was asleep (Render free) - the first message after a long sleep can be slow.

## Check that it works
Open your live game → Chats → Humanoid → ask something unusual (for example "Explain how a rainbow forms in Yoruba"). If it only shows "I'm still getting updated", look at Render → Logs for the error (wrong key, quota, or no internet).
