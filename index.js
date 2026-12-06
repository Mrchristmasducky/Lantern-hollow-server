// Lantern Hollow multiplayer server (Colyseus 0.16)
const http = require("http");
const express = require("express");
const { Server } = require("colyseus");
const { WebSocketTransport } = require("@colyseus/ws-transport");
const { LanternRoom } = require("./LanternRoom");

const port = Number(process.env.PORT || 2567);
const app = express();
// Health check (Render/Railway/Fly use this to know the server is up)
app.get("/", (req, res) => res.send("Lantern Hollow server is running."));

const server = http.createServer(app);
const gameServer = new Server({ transport: new WebSocketTransport({ server }) });

// filterBy(['code']) lets players find a room by its 4-letter code
gameServer.define("lantern", LanternRoom).filterBy(["code"]);

gameServer.listen(port).then(() => console.log(`Lantern Hollow server listening on port ${port}`));
