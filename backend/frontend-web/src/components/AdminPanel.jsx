import React, { useState } from 'react';
import axios from 'axios';
import './AdminPanel.css';

function AdminPanel() {
  const [player1Name, setPlayer1Name] = useState('');
  const [player2Name, setPlayer2Name] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const handleStartGame = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });

    if (!player1Name.trim() || !player2Name.trim()) {
      setMsg({ type: 'error', text: 'Both player names are required' });
      return;
    }
    
    if (player1Name.trim() === player2Name.trim()) {
      setMsg({ type: 'error', text: 'Player names must be different' });
      return;
    }

    try {
      setLoading(true);
      const res = await axios.post('http://192.168.1.67:3000/api/games/start', {
        player1Name: player1Name.trim(),
        player2Name: player2Name.trim()
      });
      
      setMsg({ type: 'success', text: '60-second game started!' });
      setPlayer1Name('');
      setPlayer2Name('');
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.response?.data?.error || err.message
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-panel">
      <h2>Start New Game</h2>
      <form className="game-form" onSubmit={handleStartGame}>
        <div className="form-group">
          <label htmlFor="p1">Player 1 Name</label>
          <input
            id="p1"
            value={player1Name}
            onChange={(e) => setPlayer1Name(e.target.value)}
            placeholder="Enter player 1 name"
            disabled={loading}
          />
        </div>
        <div className="form-group">
          <label htmlFor="p2">Player 2 Name</label>
          <input
            id="p2"
            value={player2Name}
            onChange={(e) => setPlayer2Name(e.target.value)}
            placeholder="Enter player 2 name"
            disabled={loading}
          />
        </div>
        <button type="submit" className="btn-start" disabled={loading}>
          {loading ? 'Starting...' : '▶ Start 60-Second Game'}
        </button>
      </form>

      {msg.text && (
        <div className={`alert alert-${msg.type === 'error' ? 'error' : 'success'}`}>
          {msg.text}
        </div>
      )}

            <div className="game-info">
              <h3>How it works</h3>
              <ul>
                <li>Enter both player names and start the game</li>
                <li>ESP32 + ultrasonic sensors detect baskets automatically</li>
                <li>Scores update live on this screen and the LCD</li>
                <li>Game ends automatically after 60 seconds</li>
                <li>Winner is recorded in the leaderboard</li>
              </ul>
            </div>
          </div>
        );
      }
      
      export default AdminPanel;
      
      
      