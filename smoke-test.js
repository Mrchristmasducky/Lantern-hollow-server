// Quick check that a DEPLOYED server works:   node smoke-test.js wss://your-server.onrender.com
// (run "npm install" first). Creates a room, joins it as a second player, and checks that
// names, positions and scores are shared.
const { Client } = require("colyseus.js");
const url = process.argv[2];
if (!url) { console.log("Usage: node smoke-test.js wss://your-server.example.com"); process.exit(1); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.random() * 24 | 0]).join("");
  console.log("Connecting to", url, "(a sleeping free server can take up to a minute)...");
  const a = await new Client(url).create("lantern", { code, pvp: true, sl: 1, name: "SmokeA", sk: 0 });
  console.log("OK  created room", code);
  let snap = null; a.onMessage("s", (s) => (snap = s)); a.onMessage("hello", () => {}); a.onMessage("evt", () => {});
  const b = await new Client(url).join("lantern", { code, name: "SmokeB", sk: 2 });
  b.onMessage("s", () => {}); b.onMessage("hello", () => {}); b.onMessage("evt", () => {});
  console.log("OK  second player joined with the code");
  b.send("p", { pl: 1, x: 700, y: 500, R: 120, sk: 2, sc: 4, nm: "SmokeB" });
  await wait(800);
  const pb = snap && snap.players.find((p) => p.nm === "SmokeB");
  if (!pb || pb.x !== 700 || pb.sc !== 4) throw new Error("player data was not synchronised");
  console.log("OK  position/score/name synchronised:", JSON.stringify(pb));
  await a.leave(); await b.leave();
  console.log("\nALL GOOD - the server is ready for your itch.io game.");
  process.exit(0);
})().catch((e) => { console.error("FAILED:", e.message || e); process.exit(1); });
