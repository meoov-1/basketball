import React, { useState, useEffect } from 'react';
import { database } from './firebaseConfig';
import { ref, onValue } from 'firebase/database';
import AdminPanel from './components/AdminPanel';
import GameDisplay from './components/GameDisplay';
import Leaderboard from './components/Leaderboard';
import './App.css';

function App() {
  const [activeGame, setActiveGame] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [esp32Status, setEsp32Status] = useState('disconnected');
  const [view, setView] = useState('admin');

  useEffect(() => {
    const gamesRef = ref(database, 'games');
    const unsub = onValue(gamesRef, (snapshot) => {
      if (!snapshot.exists()) {
        setActiveGame(null);
        return;
      }
      const games = snapshot.val();
      const ids = Object.keys(games);
      const lastId = ids[ids.length - 1];
      const lastGame = games[lastId];
      
      if (lastGame.status === 'active') {
        setActiveGame({ id: lastId, ...lastGame });
        setView('game');
      } else if (activeGame && activeGame.id === lastId) {
        setActiveGame(null);
        setView('leaderboard');
      }
    });
    return () => unsub();
  }, [activeGame]);

  useEffect(() => {
    const lbRef = ref(database, 'leaderboard');
    const unsub = onValue(lbRef, (snapshot) => {
      if (!snapshot.exists()) {
        setLeaderboard([]);
        return;
      }
      const data = snapshot.val();
      const entries = Object.values(data).sort((a, b) => b.timestamp - a.timestamp);
      setLeaderboard(entries);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const ws = new WebSocket('ws://192.168.1.67:3000');

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'client_connect', clientId: 'web-admin' }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'esp32_status') {
          setEsp32Status(msg.status);
        } else if (msg.type === 'game_ended') {
          setTimeout(() => {
            setActiveGame(null);
            setView('leaderboard');
          }, 3000);
        }
      } catch (e) {
        console.error(e);
      }
    };

    ws.onerror = () => setEsp32Status('disconnected');
    ws.onclose = () => setEsp32Status('disconnected');

    return () => ws.close();
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <h1>🏀 Basketball Scorer</h1>
        <div className="status-bar">
          <span className={`esp32-status ${esp32Status}`}>
            ESP32: {esp32Status.toUpperCase()}
          </span>
          <span className={`game-status ${activeGame ? 'active' : 'idle'}`}>
            Game: {activeGame ? 'ACTIVE' : 'IDLE'}
          </span>
        </div>
      </header>

      <nav className="nav-tabs">
        <button
          className={`tab ${view === 'admin' ? 'active' : ''}`}
          onClick={() => setView('admin')}
        >
          Admin Panel
        </button>
        <button
          className={`tab ${view === 'game' ? 'active' : ''}`}
          onClick={() => setView('game')}
          disabled={!activeGame}
        >
          Live Game
        </button>
        <button
          className={`tab ${view === 'leaderboard' ? 'active' : ''}`}
          onClick={() => setView('leaderboard')}
        >
          Leaderboard
        </button>
      </nav>

      <main className="app-content">
        {view === 'admin' && <AdminPanel />}
        {view === 'game' && activeGame && <GameDisplay game={activeGame} />}
        {view === 'leaderboard' && <Leaderboard data={leaderboard} />}
      </main>
    </div>
  );
}

export default App;
