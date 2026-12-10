(function (root) {
  const RECENT_CAP = 20;
  const num = v => (Number.isFinite(v) ? v : 0);

  // one finished game: { at, digits, won, guesses, players, solo }; best = fewest guesses in a won game, per digits
  function merge(prev, game) {
    const p = prev || {};
    const best = { ...(p.best || {}) };
    const key = String(game.digits);
    if (game.won && game.guesses > 0 && !(best[key] <= game.guesses)) best[key] = game.guesses;
    return {
      games: num(p.games) + 1,
      wins: num(p.wins) + (game.won ? 1 : 0),
      best,
      recent: [game, ...(Array.isArray(p.recent) ? p.recent : [])].slice(0, RECENT_CAP),
    };
  }

  const api = { merge, RECENT_CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GameRecords = api;
})(typeof window !== 'undefined' ? window : globalThis);
