# Scaling See Whot Pro to several instances (read this before you add instances)

## What is already done (safe, optional)
- `server.js` can use the **Socket.io Redis adapter**. Set `REDIS_URL` in Render > Environment to switch it on. **No `REDIS_URL` = it runs exactly as before** (one free instance, nothing changes).
- With Redis on, messages to a player (`to()`) go to a per-player room (`u:<name>`), so they reach the player even if that player is connected to another instance.
- `/healthz` health-check endpoint and a safe save of the accounts file when Render stops an instance (SIGTERM).
- Packages added to `package.json`: `@socket.io/redis-adapter`, `redis` (they are only loaded when `REDIS_URL` exists).

## What will BREAK if you simply run 2+ instances (still kept in one instance's memory)
| In memory in `server.js` | What happens with several instances |
|---|---|
| `rooms` (every running game, private codes) | A friend connected to instance B cannot join a code created on instance A ("Room not found"). Game moves for a room only work on the instance that owns it. |
| `ur` (player -> room) , `online` (who is connected) | Each instance only knows its own players: friends show offline, invites/chat/room updates to players on another instance can be missed. |
| `QS` / `QT` (matchmaking queues for 2/3/4 players) | Each instance has its own queue: players on different instances never meet; the 20-second AI fill runs per instance. |
| bot timers (`r.bt`) | Live only inside the instance that owns the room. |
| `DB` (accounts, tokens, friends, chats, stories, groups, learned answers, daily limits, Humanoid usage) loaded from `data.json` / Firebase | Each instance has its own copy and saves the WHOLE file: they overwrite each other (lost accounts, duplicate usernames, wrong limits). `data.json` on Render is also not shared between instances. |
| `HCACHE`, `VCACHE`, rate limits (`HRL`, `HDAY`, `LRL`), model counters | Per instance: limits become N times bigger and the 3.5-Lite 10% budget is per instance. |

The Redis adapter only fixes **cross-instance socket messages**. It does **not** move game state, so **keep ONE instance for now**.

## Order of work when you are ready (I can do it with you)
1. **Database first:** move `DB` out of memory/`data.json` into one shared store (Redis hashes or Postgres), one key per user instead of one big blob. Remove the whole-file save.
2. **Game rooms into Redis:** store each room's state under `room:<code>` and let any instance load / save it; or give every room an *owner instance* and forward events to it (`io.serverSideEmit`).
3. **Matchmaking queue into Redis** (lists `queue:2`, `queue:3`, `queue:4`) with a single worker that creates the games.
4. **Presence (`online`) into Redis** (a set with expiry) so friends' online status is correct everywhere.
5. **Rate limits and caches into Redis** (`INCR` with expiry).
6. Use WebSocket-only transport on the page (`io({transports:['websocket']})`) or sticky sessions, then raise the Render instance count.
