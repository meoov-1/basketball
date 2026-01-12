const express = require('express');
const WebSocket = require('ws');
const cors = require('cors');
const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { db, logger, admin } = require('./firebase-config');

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

// ==================== WebSocket Handlers ====================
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
    const gameRef = db.collection('games').doc(activeGame.id);
    const gameDoc = await gameRef.get();
    
    if (!gameDoc.exists) {
      logger.error('Game not found');
      return;
    }

    const gameData = gameDoc.data();
    const currentScore = gameData.players[playerId]?.score || 0;
    const newScore = currentScore + actualPoints;

    await gameRef.update({
      [`players.${playerId}.score`]: newScore,
      [`players.${playerId}.lastUpdate`]: admin.firestore.FieldValue.serverTimestamp()
    });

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

// ==================== REST API Routes ====================
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    database: 'Firestore',
    esp32Connected: !!esp32Connection,
    activeGame: activeGame?.id || null,
    clients: connectedClients.size,
    uptime: process.uptime()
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
    
    const gameData = {
      players: {
        player1: { 
          name: player1Name.trim(), 
          score: 0,
          lastUpdate: admin.firestore.FieldValue.serverTimestamp()
        },
        player2: { 
          name: player2Name.trim(), 
          score: 0,
          lastUpdate: admin.firestore.FieldValue.serverTimestamp()
        }
      },
      status: 'active',
      startTime: admin.firestore.FieldValue.serverTimestamp(),
      timeRemaining: GAME_DURATION / 1000,
      gameDuration: GAME_DURATION,
      pointsPerBasket: POINTS_PER_BASKET,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    };

    await db.collection('games').doc(gameId).set(gameData);

    activeGame = {
      id: gameId,
      player1Name: player1Name.trim(),
      player2Name: player2Name.trim(),
      startTime: Date.now()
    };

    startGameTimer(gameId, player1Name.trim(), player2Name.trim());

    logger.info(`Game started: ${gameId}`);
    broadcastToClients({ type: 'game_started', game: activeGame });

    res.json({ success: true, gameId });
  } catch (error) {
    logger.error(`Start game error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/games/active', async (req, res) => {
  try {
    if (!activeGame) {
      return res.status(404).json({ message: 'No active game' });
    }

    const gameDoc = await db.collection('games').doc(activeGame.id).get();
    
    if (!gameDoc.exists) {
      return res.status(404).json({ message: 'Game not found' });
    }

    res.json({ 
      gameId: activeGame.id, 
      ...gameDoc.data(),
      esp32Connected: !!esp32Connection
    });
  } catch (error) {
    logger.error(`Error fetching game: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/leaderboard', async (req, res) => {
  try {
    const snapshot = await db.collection('leaderboard')
      .orderBy('timestamp', 'desc')
      .limit(50)
      .get();
    
    const leaderboard = [];
    snapshot.forEach(doc => {
      leaderboard.push({ id: doc.id, ...doc.data() });
    });

    res.json({ leaderboard });
  } catch (error) {
    logger.error(`Leaderboard error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// ==================== Game Timer ====================
function startGameTimer(gameId, p1Name, p2Name) {
  let timeRemaining = GAME_DURATION / 1000;

  gameTimer = setInterval(async () => {
    timeRemaining--;

    await db.collection('games').doc(gameId).update({
      timeRemaining
    });

    broadcastToClients({ type: 'time_update', timeRemaining, gameId });

    if (timeRemaining <= 0) {
      clearInterval(gameTimer);
      await endGame(gameId, p1Name, p2Name);
    }
  }, 1000);
}

async function endGame(gameId, p1Name, p2Name) {
  try {
    const gameDoc = await db.collection('games').doc(gameId).get();
    const gameData = gameDoc.data();

    const p1Score = gameData.players.player1.score;
    const p2Score = gameData.players.player2.score;
    const winner = p1Score > p2Score ? p1Name : p2Name;
    const winningScore = Math.max(p1Score, p2Score);

    await db.collection('games').doc(gameId).update({
      status: 'completed',
      endTime: admin.firestore.FieldValue.serverTimestamp()
    });

    await db.collection('leaderboard').add({
      gameId,
      player1Name: p1Name,
      player2Name: p2Name,
      winner,
      winningScore,
      player1Score: p1Score,
      player2Score: p2Score,
      timestamp: admin.firestore.FieldValue.serverTimestamp()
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

// ==================== Server Startup ====================
server.listen(PORT, HOST, () => {
  console.log('\n🎮 Basketball Scorer Backend (Firestore)');
  console.log(`📡 WebSocket: ws://${HOST === '0.0.0.0' ? '192.168.1.67' : HOST}:${PORT}`);
  console.log(`🔗 HTTP: http://${HOST === '0.0.0.0' ? '192.168.1.67' : HOST}:${PORT}`);
  console.log(`⏱️  Game Duration: ${GAME_DURATION / 1000}s\n`);
});
