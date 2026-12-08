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

## Check that it works
Open your live game → Chats → Humanoid → ask something unusual (for example "Explain how a rainbow forms in Yoruba"). If it only shows "I'm still getting updated", look at Render → Logs for the error (wrong key, quota, or no internet).
