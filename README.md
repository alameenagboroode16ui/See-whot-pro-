# SEE WHOT PRO

Nigerian Whot card game (Node + Express + Socket.io server, single-page `index.html`). Brown-and-white design.
Modes: **Bot**, **Multiplayer (online)**, **Private Code Match**, and **Tournament ( Big Bizabiza )**. Humanoid (AI friend), voices (English, Pidgin, Yoruba, Igbo, Hausa), Sound Box, friends, chats, groups, stories, leaderboards.

## Files
| File | What it is |
|---|---|
| `index.html` | the whole app (page + Humanoid brain) |
| `server.js` | the server (accounts, games, tournament, Humanoid API) |
| `whot.js` | Whot rules engine (used by page and server) |
| `payment_service.js` | **ALL prices** (Android and iPhone) - used by page and server |
| `privacy.html`, `privacy-policy.txt` | Privacy Policy (page at `/privacy`, text for Play Console) |
| `images/` | bot pictures, Humanoid picture, Laetificator logo, TikTok / YouTube / X icons |
| `voices/` | optional voice mp3 files (see `voices/README.md`) |
| `native-config/` | Firebase files for a native Android / iPhone project (not used by the website) |
| `package.json`, `render.yaml` | Render deployment |
| `SCALING.md`, `GEMINI-SETUP.md`, `PERMANENT-LOGINS.md` | guides |

## Deploy on Render
1. Push this folder to GitHub. Render: New Web Service, build `npm install`, start `npm start`.
2. **Environment** (never put keys in GitHub):
   * `GEMINI_API_KEY` - Humanoid (see `GEMINI-SETUP.md`)
   * `FIREBASE_DB_URL`, `FIREBASE_SECRET` - optional permanent accounts (`PERMANENT-LOGINS.md`)
   * `REDIS_URL` - optional, only for several instances (`SCALING.md`)
3. Open `/api/humanoid/ping` (no Google call) or type `debug` in the Humanoid chat to check the setup.

## Prices (all in `payment_service.js`; the phone type is detected automatically, Paystack for everything for now)
| | Android | iPhone |
|---|---|---|
| Humanoid Weekly / Monthly / 2 Months / Yearly | 800 / 4,500 / 8,100 / 48,100 | 1,500 / 4,900 / 8,500 / 49,900 |
| Voice Monthly / Yearly | 2,000 / 21,000 | 2,500 / 24,900 |
| Pictures + videos + unlimited stories (one time) | 1,000 | 1,500 |
| Sound Box | 100 per month | 1,500 per year |
| Extra photo edit | 300 (Android only) | not sold |
| **PRO** Monthly / Yearly (save) | 10,500 / 125,000 (1,000) | 10,900 / 129,900 (900) |
| **ULTRA** Monthly / Yearly (save) | 19,500 / 230,000 (4,000) | 19,900 / 234,900 (3,900) |

Pro and Ultra live only on the **Upgrade page** (Settings > Upgrade to Pro, or the Upgrade button in Humanoid). Product ids for later store billing: `pro_monthly, pro_yearly, ultra_monthly, ultra_yearly` (same subscription group). **TODO Phase 2:** replace Paystack with RevenueCat + Apple IAP + Google Play Billing.

## Humanoid
* **Offline brain first - free, no API:** maths, school, health, ships and marine engineering (courses, 2-stroke/4-stroke, ship life, nautical science), computer science, planes, rockets, cars, submarines, all maths / physics / chemistry formulas, Whot rules, **Nigeria** (every state, capital, governor as of 2025, zones, languages, Lagos/Abuja streets and areas), **all 54 African countries**, **all 50 US states**, **UK, South Africa (provinces), Canada, Germany, UAE, Australia, Ireland**, richest people and big tech companies (stable public facts), college courses and JAMB subjects, what a graduate should know, DIY (toy car...), **Python, web, Node, SQL, Git/GitHub, Render, Firebase** and an **offline code writer** (calculator, to-do, quiz, login page, servers... with no API cost). Online (Gemini) only when it does not know.
* **Spelling:** it works out what you meant ("whot is nvieda" -> "what is Nvidia") - only when every word is a word it knows.
* **18+ topics** (sex education): asks "Are you 18 or older?" once (self-declaration), then gives clinical health information only - never erotic content.
* **Not paid:** the brain still answers everything it knows for free; anything that needs searching says "please pay". **Paid:** brain answers never use your daily chats - only real searches do.
* Models: FREE `gemini-3.1-flash-lite`, PAID `gemini-3.5-flash-lite`, pictures `gemini-nano-banana-3` (1K). Replies max 150 tokens, last 10 messages, thinking low. A daily token budget (`HUMANOID_TOKEN_BUDGET`) protects your bill. Live questions (prices, news) use Google Search; "I don't know" shows a Google button.
* Limits: free trial 3 days = 5 chats/day; paid plan 20 chats/day + 2 bonus (after 4 hours), 4 photo edits/week; Pro 40 chats + 8 edits; Ultra 80 chats + 15 edits (+ priority). Chats reset 12:00am Nigeria time, edits Monday 12:00am. A failed chat is not counted; a failed edit is not counted (the 2nd failure in a row costs 1).
* Pictures: rating = 1 chat ("Score: 8/10" + short reasons), editing or making a picture = 1 edit. A picture of past questions is read on the phone and solved (never edited unless you tap Edit anyway). **Videos are not sent to Humanoid.**
* Marks: blue (voice), silver (Humanoid plan), gold (both), **shiny sparkling gold + golden username = Pro / Ultra** (gone when the plan ends).

## Gold theme (Pro / Ultra)
While a Pro or Ultra plan is active the game's brown becomes a calm **matte gold and white** (calmer than the shiny verification-mark gold). The cards, the verification mark and the golden name are not touched. When the plan ends the brown theme comes back.

## Tournament ( Big Bizabiza )
4 players, Code Match (PM) or Online Match (OM); after 40 seconds bots fill empty seats. 10 cards each, market 50. 3 rounds - the highest card total is out each round - then the Champion. Pidgin sounds if anyone at the table uses Pidgin, otherwise English. Stats (TGP / TNGW / TWR, "TBB" section) on every profile and a Top-30 leaderboard. Normal game stats are never touched.

## Privacy and safety
`/privacy` (page) and `privacy-policy.txt`. Settings has Read Privacy Policy and Delete Account; profiles have Report and Block; group admins can allow only the admin to send messages.

## Not built (needs your decision / secrets)
Firebase Auth (Email OTP, Google login), push notifications (FCM), real Google Play / Apple billing. See `native-config/README.md`.


## Honest limits
* The offline brain is a big, fixed library - it cannot hold *everything*. Facts that change (governors, rankings of the richest, prices, news) are marked "as of 2025" and live questions go to the online search.
* The 18+ question is a self-declaration, not real age verification.
* Test files and patch scripts are in the separate `_dev/` folder (not needed on GitHub or Render).
