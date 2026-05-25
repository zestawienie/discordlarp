import express from "express";
import { WebSocketServer } from "ws";
import { createServer } from "http";
import cors from "cors";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json());

// Store all connected users' LARP data
// Structure: { userId: { username, badges, connections, avatar, etc } }
const larpData = new Map();

// Track active WebSocket connections
const clients = new Map(); // userId -> ws connection

// Send LARP data to all connected clients
function broadcastLarpData() {
    const data = JSON.stringify({
        type: "update",
        users: Object.fromEntries(larpData)
    });
    
    wss.clients.forEach(client => {
        if (client.readyState === 1) { // OPEN
            client.send(data);
        }
    });
}

// WebSocket connection handler
wss.on("connection", (ws) => {
    let userId = null;

    ws.on("message", (rawData) => {
        try {
            const data = JSON.parse(rawData);

            if (data.type === "auth") {
                // User identifies themselves
                userId = data.userId;
                clients.set(userId, ws);
                console.log(`User ${userId} connected`);

                // Send existing LARP data to this user
                ws.send(JSON.stringify({
                    type: "sync",
                    users: Object.fromEntries(larpData)
                }));
            } 
            else if (data.type === "updateLarp") {
                // User updates their LARP data
                if (userId) {
                    larpData.set(userId, data.larp);
                    console.log(`User ${userId} updated LARP`);
                    broadcastLarpData();
                }
            }
            else if (data.type === "deleteLarp") {
                // User deletes their LARP data
                if (userId) {
                    larpData.delete(userId);
                    console.log(`User ${userId} deleted LARP`);
                    broadcastLarpData();
                }
            }
        } catch (err) {
            console.error("Error processing message:", err);
        }
    });

    ws.on("close", () => {
        if (userId) {
            clients.delete(userId);
            console.log(`User ${userId} disconnected`);
        }
    });

    ws.on("error", (err) => {
        console.error("WebSocket error:", err);
    });
});

// REST API endpoints for debugging/status
app.get("/api/users", (req, res) => {
    const users = {};
    larpData.forEach((data, userId) => {
        users[userId] = data;
    });
    res.json(users);
});

app.get("/api/status", (req, res) => {
    res.json({
        connected: clients.size,
        totalUsers: larpData.size,
        users: Array.from(larpData.keys())
    });
});

app.delete("/api/clear", (req, res) => {
    larpData.clear();
    broadcastLarpData();
    res.json({ message: "All data cleared" });
});

// Health check endpoint
app.get("/", (req, res) => {
    res.send("LARP Proxy Server is running ✓");
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`LARP Proxy Server running on port ${PORT}`);
});
