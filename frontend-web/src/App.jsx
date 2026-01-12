import React, { useState, useEffect } from 'react';
import { db } from './firebaseConfig';
import { collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import AdminPanel from './components/AdminPanel';
import GameDisplay from './components/GameDisplay';
import Leaderboard from './components/Leaderboard';
import './App.css';

function App() {
  const [activeGame, setActiveGame] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [esp32Status, setEsp32Status] = useState('disconnected');
  const [view, setView] = useState('admin');

  // Listen to active games
  useEffect(() => {
    const q = query(
      collection(db, 'games'),
      where('status', '==', 'active'),
      orderBy('startTime', 'desc'),
      limit(1)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (snapshot.empty) {
        setActiveGame(null);
        return;
      }

      const gameDoc = snapshot.docs[0];
      const gameData = gameDoc.data();
      
      setActiveGame({
        id: gameDoc.id,
        ...gameData
      });
      setView('game');
    });

    return () => unsubscribe();
  }, []);

  // Listen to leaderboard
  useEffect(() => {
    const q = query(
      collection(db, 'leaderboard'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const entries = [];
      snapshot.forEach((doc) => {
        entries.push({ id: doc.id, ...doc.data() });
      });
      setLeaderboard(entries);
    });

    return () => unsubscribe();
  }, []);

  // WebSocket for ESP32 and real-time updates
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
