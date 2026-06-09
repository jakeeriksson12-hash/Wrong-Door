const { WebSocketServer } = require('ws');
const http = require('http');

// Render requires a bound HTTP port to pass health checks
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Relay server operational.\n');
});

const wss = new WebSocketServer({ server });
const rooms = {}; // Tracks rooms, players, and sockets

wss.on('connection', (ws) => {
    let currentRoom = null;
    let playerId = null;

    ws.on('message', (message) => {
        try {
            const parsed = JSON.parse(message);
            const { action, id, room, data } = parsed;

            if (action === 'join') {
                currentRoom = room;
                playerId = id;
                if (!rooms[currentRoom]) rooms[currentRoom] = {};
                rooms[currentRoom][playerId] = ws;
                return;
            }

            // Broadcast movement or room changes to everyone else in the same room
            if (currentRoom && rooms[currentRoom]) {
                Object.keys(rooms[currentRoom]).forEach((pId) => {
                    if (pId !== playerId && rooms[currentRoom][pId].readyState === ws.OPEN) {
                        rooms[currentRoom][pId].send(JSON.stringify({ action, id: playerId, data }));
                    }
                });
            }
        } catch (e) {
            console.error('Error handling sync metric:', e);
        }
    });

    ws.on('close', () => {
        if (currentRoom && rooms[currentRoom] && playerId) {
            delete rooms[currentRoom][playerId];
            // Notify remaining parallel players
            Object.keys(rooms[currentRoom]).forEach((pId) => {
                if (rooms[currentRoom][pId].readyState === ws.OPEN) {
                    rooms[currentRoom][pId].send(JSON.stringify({ action: 'leave', id: playerId }));
                }
            });
            if (Object.keys(rooms[currentRoom]).length === 0) delete rooms[currentRoom];
        }
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`Relay network routing active on port ${PORT}`);
});
