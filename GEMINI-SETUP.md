# Humanoid online brain (Google Gemini) - setup

1. Get a key at https://aistudio.google.com/apikey
2. Render > your service > **Environment** > add `GEMINI_API_KEY` = your key. Save (Render redeploys). **Never put the key in GitHub or in a file.**
3. Check: open `https://YOUR-SITE.onrender.com/api/humanoid/ping` (no Google call), or type `debug` in the Humanoid chat.

## Models (exactly these)
| Use | Model | Environment name |
|---|---|---|
| FREE user chat | `gemini-3.1-flash-lite` | `GEMINI_MODEL_31` |
| PAID user chat (plan, Pro, Ultra) | `gemini-3.5-flash-lite` | `GEMINI_MODEL_35` |
| Rate a picture | same chat model as the user's plan (1 chat, not an edit) | - |
| Edit / make a picture (Nano Banana, 1K) | `gemini-nano-banana-3` | `GEMINI_MODEL_IMAGE` |
| Image fallback (only if the line above is "not found") | `gemini-3.1-flash-image` | `GEMINI_MODEL_IMAGE_FALLBACK` |

No 2.5 models, no 3.5 Flash, no Pro. **Check the exact image model name in Google AI Studio** - if `gemini-nano-banana-3` does not exist for your key, set `GEMINI_MODEL_IMAGE` to the right name. Image generation needs billing enabled on the key.

## Cost controls
`HUMANOID_MAX_TOKENS` (default 150 per reply), last 10 messages as history, 1-hour shared answer cache, daily token budget `HUMANOID_TOKEN_BUDGET` (default 2,000,000), per-user daily chat limits, `HUMANOID_MAX_PARALLEL` (default 6; Ultra is served first).
`GEMINI_SEARCH=off` switches Google Search off (default on).
