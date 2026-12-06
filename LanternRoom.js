// Lantern Hollow - one Colyseus room = one party (up to 8 players).
// The room is found by a 4-letter code (the "code" create/join option).
const { Room } = require("colyseus");

// Same basic profanity filter the game uses on the client; the server
// enforces it too so a modified client can't push a bad name onto others.
const BAD = ["fuck","shit","bitch","cunt","dick","cock","pussy","asshole","bastard","slut","whore","fag","nigg","retard","rape","nazi","twat","wank","piss","porn","penis","vagina","tits"];
const collapse = (s) => s.replace(/(.)\1+/g, "$1");
function isBad(s) {
  const map = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", $: "s", "@": "a", "!": "i", 7: "t", 8: "b" };
  const n = String(s || "").toLowerCase().replace(/[01345$@!78]/g, (c) => map[c]).replace(/[^a-z]/g, "");
  const c = collapse(n);
  return BAD.some((w) => n.includes(w) || (collapse(w).length > 3 && c.includes(collapse(w))));
}
function cleanName(s) {
  s = String(s || "").replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 12);
  return !s || isBad(s) ? "Player" : s;
}
const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);

// How long a dropped player's seat is held so they can reconnect (seconds)
const RECONNECT_SECONDS = Number(process.env.RECONNECT_SECONDS || 20);

class LanternRoom extends Room {
  maxClients = 8;

  onCreate(options) {
    this.code = String(options.code || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    this.pvp = options.pvp !== false;                       // "eating others" setting, fixed by the host
    this.sl = [0, 1, 2].includes(Number(options.sl)) ? Number(options.sl) : 1; // starting light: dim/normal/bright
    this.players = new Map();
    this.hostId = null;
    this.dirty = true;

    // Player state from a client (position, light, skin, score, name, playing flag)
    this.onMessage("p", (client, m) => {
      const p = this.players.get(client.sessionId);
      if (!p || !m || typeof m !== "object") return;
      p.pl = m.pl ? 1 : 0;
      p.x = num(m.x, -200, 3200, p.x);
      p.y = num(m.y, -200, 2400, p.y);
      p.R = num(m.R, 0, 260, p.R);
      p.sk = Math.round(num(m.sk, 0, 40, p.sk));
      p.sc = Math.round(num(m.sc, 0, 999999, p.sc));
      if (typeof m.nm === "string" && m.nm !== p.nmRaw) { p.nmRaw = m.nm; p.nm = cleanName(m.nm); }
      this.dirty = true;
    });

    // "I touched player X": the server decides whether the eat is legal.
    this.onMessage("eat", (client, m) => {
      if (!this.pvp || !m) return;
      const me = this.players.get(client.sessionId);
      const victim = this.players.get(String(m.to));
      const now = Date.now();
      if (!me || !victim || me === victim || !me.pl || !victim.pl) return;
      if (now - me.cd < 1800) return;
      if (Math.hypot(me.x - victim.x, me.y - victim.y) > 80) return;     // must be touching (with lag allowance)
      if (!(me.R > victim.R * 1.15 + 8)) return;                           // bigger light eats smaller light
      me.cd = now;
      const a = Math.min(60, victim.R * 0.5);
      victim.R = Math.max(0, victim.R - a);
      const victimClient = this.clients.find((c) => c.sessionId === victim.id);
      if (victimClient) victimClient.send("eaten", { a });
      client.send("ate", { a });
      this.dirty = true;
    });

    // ~15 snapshots per second, only when something changed (plus a slow heartbeat)
    let beat = 0;
    this.clock.setInterval(() => {
      beat++;
      if (this.dirty || beat % 15 === 0) { this.dirty = false; this.sendSnapshot(); }
    }, 66);
  }

  sendSnapshot() {
    const players = [];
    for (const p of this.players.values()) {
      players.push({ id: p.id, nm: p.nm, sk: p.sk, x: p.x | 0, y: p.y | 0, R: p.R | 0, sc: p.sc, pl: p.off ? 0 : p.pl, off: p.off ? 1 : 0 });
    }
    this.broadcast("s", { players, hid: this.hostId, pvp: this.pvp, sl: this.sl });
  }

  onJoin(client, options) {
    options = options || {};
    this.players.set(client.sessionId, {
      id: client.sessionId, nm: cleanName(options.name), nmRaw: String(options.name || ""),
      sk: Math.round(num(options.sk, 0, 40, 0)), x: 1400, y: 1000, R: 150, sc: 0, pl: 0, cd: 0,
    });
    if (!this.hostId) this.hostId = client.sessionId;
    client.send("hello", { id: client.sessionId, code: this.code, host: this.hostId === client.sessionId, pvp: this.pvp, sl: this.sl });
    this.broadcast("evt", { k: "join", nm: this.players.get(client.sessionId).nm }, { except: client });
    this.dirty = true;
  }

  // consented = the player pressed Leave. Otherwise the connection dropped (wifi, tab sleep...):
  // hold their seat for a few seconds so the game can reconnect them automatically.
  async onLeave(client, consented) {
    const p = this.players.get(client.sessionId);
    if (!p) return;
    if (!consented) {
      p.off = 1; p.pl = 0; this.dirty = true;
      this.broadcast("evt", { k: "away", nm: p.nm }, { except: client });
      try {
        await this.allowReconnection(client, RECONNECT_SECONDS);
        p.off = 0; this.dirty = true;
        this.broadcast("evt", { k: "back", nm: p.nm });
        return;
      } catch (e) { /* did not come back in time */ }
    }
    this.players.delete(client.sessionId);
    this.broadcast("evt", { k: "leave", nm: p.nm });
    if (this.hostId === client.sessionId) {
      this.hostId = this.players.size ? this.players.keys().next().value : null; // host passes to the next player
    }
    this.dirty = true;
  }
}

module.exports = { LanternRoom, cleanName, isBad };
