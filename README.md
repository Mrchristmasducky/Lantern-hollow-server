# Lantern Hollow - multiplayer server

A small [Colyseus](https://colyseus.io) 0.16 server. One room = one party (up to 8 players), found by a
4-letter room code. The game (`index.html`) connects to it over WebSockets.

What it syncs in real time (about 15 times a second): each player's position, light size, lantern skin,
name and score. It also enforces the "Allow eating others" rule and the profanity filter on names.

## 1. Try it on your own computer

```bash
cd lantern-server
npm install
npm start            # listens on http://localhost:2567
```

Open the game with the server address in the URL (open `index.html` from the zip in two browser windows):

```
index.html?server=ws://localhost:2567
```

Window 1: Play Online -> name -> Create Room -> Create. Window 2: Play Online -> name -> type the code -> Join.

## 2. Deploy it (free, Render.com)

itch.io pages use HTTPS, so the browser only allows a secure server address (`wss://`). Hosts like Render give you that for free.

1. Put the `lantern-server` folder in a GitHub repository (the folder's contents at the repo root: `index.js`, `LanternRoom.js`, `package.json`, ...).
2. On [render.com](https://render.com): **New -> Web Service** -> pick the repo.
3. Settings: Runtime **Node**, Build Command `npm install`, Start Command `npm start`, Instance type **Free**. (`render.yaml` already contains these.)
4. Deploy. When it says "Live" you get an address like `https://lantern-hollow-server.onrender.com`.
   Visiting it should show: *Lantern Hollow server is running.*
5. Your game's server address is the same host with `wss://`:
   `wss://lantern-hollow-server.onrender.com`

Other hosts work too (Railway, Fly.io, a VPS, Colyseus Cloud): it is a normal Node app that reads the `PORT`
environment variable. Whatever you use needs HTTPS/WSS and WebSocket support.

Free-tier note: Render's free instances go to sleep after ~15 minutes without traffic, so the first
"Create Room" after a quiet period can take up to a minute while the server wakes up. A paid instance stays awake.

## 3. Check the deployed server (1 minute)

```bash
npm install
node smoke-test.js wss://lantern-hollow-server.onrender.com
```

It creates a room, joins it as a second player and checks that names, positions and scores are shared.
`ALL GOOD` means players can use it. (The first run can take up to a minute on a free host that was asleep.)

## 4. Connect it to the itch.io game

With the helper script that ships next to the game's `index.html`:

```bash
python3 make-itch-zip.py wss://lantern-hollow-server.onrender.com
```

That writes `lantern-hollow-itch.zip` with your server address built in. (Or edit the `SERVER_DEFAULT` line
near the top of the game's script by hand and zip `index.html` yourself.)

Then on itch.io: Create new project -> **Kind of project: HTML** -> upload the zip -> tick
**This file will be played in the browser** -> set a viewport (e.g. 960x600) -> Save -> open the page, click
**Play Online**, create a room and send the 4-letter code to a friend. No Claude, no other website needed.

## How it works / limits

- Room codes are 4 random letters chosen by the game. Two rooms getting the same code at the same time is very unlikely, but possible.
- Rooms close automatically when everyone leaves. If the host leaves, the next player becomes host.
- If a player's connection drops (wifi blip, laptop sleep), their seat is held for 20 seconds and the game reconnects them automatically
  (other players see "lost connection" then "is back"). Change the hold time with the `RECONNECT_SECONDS` environment variable.
- Players see "X joined the room" / "X left the room" notices; the leaderboard (top right) is shared by everyone in the room.
- "Eating others" is decided when the room is created. The server checks every eat (both players playing, lanterns touching, bigger light eats smaller, short cooldown).
- Scores and positions are reported by each player's browser, so this is a friendly-games setup, not an anti-cheat one.
- The server accepts connections from any website (Colyseus default). To lock it to your game, put a reverse proxy/CORS rule in front of it.
