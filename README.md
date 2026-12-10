# SEE WHOT PRO 🇳🇬

Nigerian Whot card game - brown & white glass design. Play the computer, play online, play private matches with a code, chat, stories, groups, premium voices and **Humanoid** (your AI friend, "Brandon").

Owner: **Tech Founder Alameen Agboroode from Nigeria** · support: laetificator@gmail.com

## Files (everything is at the top level - no `public` folder)

```
index.html          the whole game (page)
whot.js             the Whot rules engine (used by the page AND the server)
server.js           Node/Express/Socket.io server (online play, chat, groups, Humanoid)
package.json        dependencies (express, socket.io)
render.yaml         Render settings
images/             Humanoid + BOT 1/2/3 pictures
voices/             optional voice files (see voices/README.md)
voice-script.csv, make-voices.py, make-voices-colab.ipynb   make voice files
README.md, GEMINI-SETUP.md, PERMANENT-LOGINS.md             guides
.gitignore
```

Only `index.html`, `whot.js`, `/images` and `/voices` are sent to browsers. `server.js`, `data.json` and everything else stay private.

## Put it live

1. **GitHub** - create a **PRIVATE** repository and upload all files exactly as they are (keep the `images` and `voices` folders).
2. **Render** - New → Web Service → pick the repo. Build command `npm install`, start command `npm start` (render.yaml already says this).
3. Open your Render link. Done.

To keep accounts forever (Render free disks reset), follow **PERMANENT-LOGINS.md** (Firebase, 5 minutes).

## What this version has

- **Whot rules** exactly as built: 1 Hold On, 8 Suspension, 2 Pick Two, 5 Pick Three (stacking), 14 General Market, 20 WHOT (choose shape). Lowest total wins when the market finishes.
- **Play the computer** (Easy / Medium / Hard / Extreme) with 2, 3 or 4 players. **BOT 1 / BOT 2 / BOT 3 have their own robot pictures.**
- **Online** 2 / 3 / 4 players. 3 and 4 player games wait for real players first, then the AI fills empty seats after 20 seconds.
- **Private match with a code** - the host picks **2, 3 or 4 players**, gets a code, friends join with it, and the game starts when everyone is in.
- **Table chat** - text and emoji sent during any online or private game are seen by **every** player at the table (players 1, 2, 3 and 4).
- **Blue verification tick** ✔ - shown on the profile, in chats, in groups and at the game table for anyone whose **premium voice** (Pidgin, Yoruba, Igbo, Hausa) is paid and active. It disappears by itself when the subscription ends and returns when they pay again.
- **Group chat** in the Chats lobby - create a group, add friends, add more friends later, leave anytime.
- **Send Picture + Video - one-time payment (₦500), forever.** Pay once in Settings or from the lock button in any chat (friends, bots, in-game). It is saved on the account, so it also works on a new phone. Same Paystack payment as before.
- **Premium voices**, picture/video chat unlock, stories, friends, leaderboard (prices unchanged: voices ₦2,000 / month or ₦35,000 / year; pictures & video ₦500; Humanoid ₦100 first month, ₦300 / month, ₦500 for 2 months).
- **Humanoid** (AI friend, profile picture = the white robot): maths, health, food, countries, time, trading, school help, stories, advice, picture rating and editing. Works offline, and online through the server.
  - **Answers live and who-is questions with Google Search** (sources shown). If Gemini is busy it tries other models, then Wikipedia, then a "Search Google" button - never a dead-end message.
  - Replies in **the language you write**: English, Pidgin, Yoruba, Igbo, Hausa, Twi, Ga, Ewe, Wolof, Zulu, Xhosa, Afrikaans, Swahili, Moroccan and Egyptian Arabic, French, Spanish - and any other language when online. Mixed languages are answered mixed.
  - Knows the **alphabets** (Yoruba, Igbo, Hausa, Twi/Akan, Ga, Ewe, Wolof) and teaches each language ("teach me Twi", "Yoruba alphabet").
  - **Learns from users like a growing kid**: `teach: question = answer`. What one person teaches is shared with everyone (the answer most people agree on wins). `teach privately: ...` keeps it on that phone only.

## Before real customers pay (important)

- If Humanoid is not answering online, open `/api/humanoid/status` on your live link - it explains the problem in plain English (see GEMINI-SETUP.md).
- **Gemini key:** set `GEMINI_API_KEY` in Render > Environment (never in a file on GitHub). Humanoid then answers live questions with Google Search. See GEMINI-SETUP.md.
- Paystack is on the **public test key** (`pk_test_...`). Change it to your `pk_live_...` key in `index.html` before taking real money.
- Payments are confirmed in the customer's browser (Paystack popup callback). That is fine to start, but a determined user could fake premium or the blue tick. When you grow, add server-side payment verification with your Paystack secret key (never put the secret key in a file that is public).
- Humanoid shared learning has filters (no links, phone numbers, bad words, owner changes) and limits, but it is community-taught: check it sometimes.

## If Humanoid does not answer online
Open Humanoid and type **debug** - it shows what is wrong (old server file, missing key, pictures not uploaded, Google refusing the key). Details in GEMINI-SETUP.md.
If your phone cannot upload folders to GitHub, upload the 5 pictures (humanoid.jpg, humanoid-full.jpg, bot1.jpg, bot2.jpg, bot3.jpg) to the main folder - the server finds them there too.

## Voices

Voice files are optional - the game works without them. See `voices/README.md`, or run `make-voices-colab.ipynb` in Google Colab to make them from `voice-script.csv`. Yoruba / Igbo / Hausa "Last Card" lines were translated by the assistant - please ask a native speaker to check them.
