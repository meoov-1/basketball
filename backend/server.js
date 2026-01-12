const express = require('express');
const WebSocket = require('ws');
const cors = require('cors');
const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { db, logger } = require("./firebase-config.js");

const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir);

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const GAME_DURATION = parseInt(process.env.GAME_DURATION) || 60000;
const POINTS_PER_BASKET = parseInt(process.env.POINTS_PER_BASKET) || 1;

let activeGame = null;
let gameTimer = null;
let esp32Connection = null;
const connectedClients = new Set();

// WebSocket connection handler
wss.on('connection', (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  logger.info(`New WebSocket connection from ${clientIP}`);

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data);
      
      switch (message.type) {
        case 'esp32_connect':
          esp32Connection = ws;
          logger.info(`ESP32 connected: ${message.deviceId}`);
          ws.send(JSON.stringify({ type: 'connection_acknowledged' }));
          broadcastToClients({ type: 'esp32_status', status: 'connected' });
          break;
          
        case 'score_update':
          await handleScoreUpdate(message);
          break;
          
        case 'client_connect':
          connectedClients.add(ws);
          logger.info(`Client connected: ${message.clientId}`);
          if (activeGame) {
            ws.send(JSON.stringify({ type: 'game_state', game: activeGame }));
          }
          break;
          
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    } catch (error) {
      logger.error(`WebSocket error: ${error.message}`);
    }
  });

  ws.on('close', () => {
    if (ws === esp32Connection) {
      esp32Connection = null;
      logger.warn('ESP32 disconnected');
      broadcastToClients({ type: 'esp32_status', status: 'disconnected' });
    } else {
      connectedClients.delete(ws);
    }
  });
});

async function handleScoreUpdate(message) {
  if (!activeGame) return;

  const { playerId, points } = message;
  const actualPoints = points || POINTS_PER_BASKET;

  try {
    const playerRef = db.ref(`games/${activeGame.id}/players/${playerId}`);
    const snapshot = await playerRef.once('value');
    const currentScore = (snapshot.val()?.score) || 0;
    const newScore = currentScore + actualPoints;

    await playerRef.update({ score: newScore, lastUpdate: Date.now() });

    broadcastToClients({
      type: 'score_updated',
      playerId,
      newScore,
      gameId: activeGame.id
    });

    logger.info(`Score: ${playerId} = ${newScore}`);
  } catch (error) {
    logger.error(`Score update error: ${error.message}`);
  }
}

function broadcastToClients(data) {
  connectedClients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
}

// REST API Routes
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    esp32Connected: !!esp32Connection,
    activeGame: activeGame?.id || null,
    clients: connectedClients.size
  });
});

app.post('/api/games/start', async (req, res) => {
  try {
    const { player1Name, player2Name } = req.body;

    if (!player1Name || !player2Name) {
      return res.status(400).json({ error: 'Both player names required' });
    }

    if (activeGame) {
      return res.status(409).json({ error: 'Game already in progress' });
    }

    const gameId = `game_${Date.now()}`;
    
    await db.ref(`games/${gameId}`).set({
      players: {
        player1: { name: player1Name, score: 0 },
        player2: { name: player2Name, score: 0 }
      },
      status: 'active',
      startTime: Date.now(),
      timeRemaining: GAME_DURATION / 1000,
      createdAt: new Date().toISOString()
    });

    activeGame = {
      id: gameId,
      player1Name,
      player2Name,
      startTime: Date.now()
    };

    startGameTimer(gameId, player1Name, player2Name);

    logger.info(`Game started: ${gameId}`);
    broadcastToClients({ type: 'game_started', game: activeGame });

    res.json({ success: true, gameId });
  } catch (error) {
    logger.error(`Start game error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/games/active', async (req, res) => {
  if (!activeGame) {
    return res.status(404).json({ message: 'No active game' });
  }

  const snapshot = await db.ref(`games/${activeGame.id}`).once('value');
  res.json({ gameId: activeGame.id, ...snapshot.val() });
});

app.get('/api/leaderboard', async (req, res) => {
  const snapshot = await db.ref('leaderboard').orderByChild('timestamp').limitToLast(50).once('value');
  const data = snapshot.val();
  
  const leaderboard = data ? Object.values(data).reverse() : [];
  res.json({ leaderboard });
});

function startGameTimer(gameId, p1Name, p2Name) {
  let timeRemaining = GAME_DURATION / 1000;

  gameTimer = setInterval(async () => {
    timeRemaining--;

    await db.ref(`games/${gameId}`).update({ timeRemaining });
    broadcastToClients({ type: 'time_update', timeRemaining, gameId });

    if (timeRemaining <= 0) {
      clearInterval(gameTimer);
      await endGame(gameId, p1Name, p2Name);
    }
  }, 1000);
}

async function endGame(gameId, p1Name, p2Name) {
  try {
    const snapshot = await db.ref(`games/${gameId}`).once('value');
    const gameData = snapshot.val();

    const p1Score = gameData.players.player1.score;
    const p2Score = gameData.players.player2.score;
    const winner = p1Score > p2Score ? p1Name : p2Name;
    const winningScore = Math.max(p1Score, p2Score);

    await db.ref(`games/${gameId}`).update({ status: 'completed', endTime: Date.now() });

    await db.ref('leaderboard').push({
      gameId,
      player1Name: p1Name,
      player2Name: p2Name,
      winner,
      winningScore,
      player1Score: p1Score,
      player2Score: p2Score,
      timestamp: Date.now()
    });

    broadcastToClients({
      type: 'game_ended',
      gameId,
      winner,
      winningScore,
      player1Score: p1Score,
      player2Score: p2Score
    });

    activeGame = null;
    logger.info(`Game ${gameId} ended. Winner: ${winner}`);
  } catch (error) {
    logger.error(`End game error: ${error.message}`);
  }
}

server.listen(PORT, HOST, () => {
  console.log('\n🎮 Basketball Scorer Backend');
  console.log(`📡 WebSocket: ws://${HOST === '0.0.0.0' ? '192.168.1.67' : HOST}:${PORT}`);
  console.log(`🔗 HTTP: http://${HOST === '0.0.0.0' ? '192.168.1.67' : HOST}:${PORT}`);
  console.log(`⏱️  Game Duration: ${GAME_DURATION / 1000}s\n`);
});
