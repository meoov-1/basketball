import React from 'react';
import './Leaderboard.css';

function Leaderboard({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="leaderboard">
        <h2>🏆 Leaderboard</h2>
        <p className="empty-text">No games played yet.</p>
      </div>
    );
  }

  const highest = Math.max(...data.map(e => e.winningScore || 0));

  return (
    <div className="leaderboard">
      <h2>🏆 Leaderboard</h2>
      <div className="leaderboard-list">
        {data.map((entry, i) => (
          <div
            key={i}
            className={
              'leaderboard-item' +
              (entry.winningScore === highest ? ' highest' : '')
            }
          >
            <div className="lb-rank">#{i + 1}</div>
            <div className="lb-main">
              <div className="lb-players">
                <span>{entry.player1Name}</span>
                <span className="lb-vs">vs</span>
                <span>{entry.player2Name}</span>
              </div>
              <div className="lb-scores">
                <span>{entry.player1Score}</span>
                <span>-</span>
                <span>{entry.player2Score}</span>
              </div>
              <div className="lb-footer">
                <span>Winner: {entry.winner}</span>
                <span>
                  {new Date(entry.timestamp || 0).toLocaleString()}
                </span>
              </div>
              {entry.winningScore === highest && (
                <div className="lb-badge">🔥 Highest Score</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Leaderboard;
