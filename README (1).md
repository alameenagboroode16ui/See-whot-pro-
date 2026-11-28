# 🃏 SEE WHOT PRO
Nigerian Whot: play the Computer (Easy / Medium / Hard / Extreme, 2-4 players), random 2-player online matches, private room codes, friends, Chat tab, stories (1-5), emojis, music, table wallpaper, profile pictures and Pidgin / Yoruba / Igbo / Hausa voices.
There are NO ads in this app (AdMob will be added later in Kodular).

## Run on your computer
1. Install Node.js 18+ (nodejs.org)
2. In this folder: `npm install` then `npm start`
3. Open http://localhost:3000

## Put it online (GitHub + Render)
1. Create a GitHub repo and upload ALL files (keep the `public` folder).
2. render.com > New > Web Service > pick your repo (Render reads `render.yaml`).
3. Open your Render link. Done.

## Payments (the APP approves by itself, no admin)
- Premium voices: ₦2000/month (paystack.shop/pay/g13bwks3q0) or ₦35,000/year (paystack.shop/pay/v0swfpnsd2)
- Send Picture + Video: ₦500 one time, forever (paystack.shop/pay/cuoq4mepof)
The player pays, then types the name and amount on the receipt and uploads the screenshot. The app unlocks only if the amount is exact, the name equals the profile name, and a screenshot is uploaded.
NOTE: the app can only compare what the player types. It cannot read the screenshot or confirm the money reached you. To truly confirm payments, connect Paystack's verification (needs your Paystack secret key).

## Files
- `server.js` accounts (unique usernames), friends, matchmaking, rooms, chat, stories, leaderboard, payment unlocks
- `public/index.html` the whole game screen
- `public/whot.js` Whot rules + Computer AI
- `package.json`, `render.yaml`, `.gitignore`, `README.md`

## Important
`data.json` (accounts, chats, stories, unlocks) is created automatically. Render's free plan erases it on restart. Add a Render Disk or a database before launching.

## Not built yet
Online 3-4 players (the 3 and 4 buttons use Computer fill), password reset, tournaments, themes, daily rewards.
