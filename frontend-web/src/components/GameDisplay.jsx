import React, { useEffect, useState } from 'react';
import { db } from '../firebaseConfig';
import { doc, onSnapshot } from 'firebase/firestore';
import './GameDisplay.css';

function GameDisplay({ game }) {
  const [state, setState] = useState(game);

  useEffect(() => {
    const gameRef = doc(db, 'games', game.id);
    
    const unsubscribe = onSnapshot(gameRef, (snapshot) => {
      if (snapshot.exists()) {
        setState({ id: snapshot.id, ...snapshot.data() });
      }
    });

    return () => unsubscribe();
  }, [game.id]);

  const p1 = state.players?.player1;
  const p2 = state.players?.player2;
  const p1Score = p1?.score || 0;
  const p2Score = p2?.score || 0;
  const timeRemaining = state.timeRemaining ?? 60;
  const winnerKey = p1Score > p2Score ? 'p1' : (p2Score > p1Score ? 'p2' : null);

  const timeColor =
    timeRemaining <= 10 ? '#ff4444' :
    timeRemaining <= 30 ? '#ffaa00' :
    '#00aa00';

  return (
    <div className="game-display">
      <div className="game-header">
        <h2>🏀 Live Game</h2>
        <div className="timer" style={{ borderColor: timeColor, color: timeColor }}>
          <span>{Math.max(0, timeRemaining)}s</span>
        </div>
      </div>

      <div className="scoreboard">
        <div className={`player-card ${winnerKey === 'p1' ? 'leading' : ''}`}>
          <div className="player-name">{p1?.name || 'Player 1'}</div>
          <div className="player-score">{p1Score}</div>
          <div className="score-label">POINTS</div>
        </div>

        <div className="vs">VS</div>

        <div className={`player-card ${winnerKey === 'p2' ? 'leading' : ''}`}>
          <div className="player-name">{p2?.name || 'Player 2'}</div>
          <div className="player-score">{p2Score}</div>
          <div className="score-label">POINTS</div>
        </div>
      </div>

      <p className="game-status-text">
        Status: <strong>{(state.status || 'loading').toUpperCase()}</strong>
      </p>
    </div>
  );
}

export default GameDisplay;
