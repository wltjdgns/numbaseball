// Computer players: each is an ordinary room client on a LocalDb, so solo play runs the same rules and code as a real room.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const RR = node ? require('./core/room-rules.js') : root.RoomRules;
  const NB = node ? require('./core/numbaseball.js') : root.Numbaseball;
  const LDB = node ? require('./core/local-db.js') : root.LocalDb;
  const client = node ? require('./multiplayer.js').createRoomClient : (...a) => root.createRoomClient(...a);

  const BOT_NAMES = ['다람쥐', '부엉이', '고슴도치'];
  const BOT_LEVELS = [[1, '쉬움'], [2, '보통'], [3, '어려움']];

  function startBot(c, roomId, uid, level, { delay = [500, 1400], rng = Math.random } = {}) {
    let state = null, timer = null, planned = null;
    const later = fn => { timer = setTimeout(fn, delay[0] + rng() * (delay[1] - delay[0])); };
    const step = () => {
      const s = state;
      if (!s) return;
      c.duties(roomId, uid, s);
      const g = s.game;
      if (s.status === 'waiting' && s.players[uid] && !s.players[uid].ready && planned !== 'ready:' + s.touchedAt) {
        planned = 'ready:' + s.touchedAt;
        return later(() => c.act(roomId, { type: 'ready', uid, ready: true }).catch(() => { planned = null; }));
      }
      if (!g || !g.seats.includes(uid) || g.out[uid]) return;
      let key = null, run = null;
      if (s.status === 'secret' && !g.commits[uid] && !c.mySecret(roomId, uid, g)) {
        key = 'secret:' + g.id;
        run = () => c.chooseSecret(roomId, uid, g, NB.randomSecret(g.digits, rng));
      } else if (s.status === 'guess' && !RR.entryOf(g, uid)) {
        key = 'guess:' + g.id + ':' + g.round;
        run = () => {
          const cur = state.game, to = RR.targetOf(cur, uid);
          const fb = cur.log.filter(e => e.by === uid && e.to === to && e.s != null && !e.void);
          return c.act(roomId, { type: 'guess', uid, guess: NB.botGuess(level, cur.digits, fb, rng) });
        };
      }
      if (!key || planned === key) return;
      planned = key;
      later(() => run().catch(() => { planned = null; }));
    };
    const off = c.listenRoom(roomId, s => { state = s; step(); });
    const clock = setInterval(() => state && c.duties(roomId, uid, state), 1000);
    return () => { off(); clearTimeout(timer); clearInterval(clock); };
  }

  // a private room in memory: me as host plus `bots` computer players, already started
  async function startSolo({ digits, bots, level, name, uid = 'me', delay }) {
    const db = LDB.createLocalDb();
    const me = client(db.connect());
    const roomId = await me.createRoom({ digits, isPublic: false, title: '싱글플레이' }, uid, name);
    const stops = [];
    for (let i = 0; i < bots; i++) {
      const c = client(db.connect());
      const bid = 'bot' + (i + 1);
      await c.joinRoom(roomId, bid, BOT_NAMES[i]);
      await c.act(roomId, { type: 'ready', uid: bid, ready: true });
      stops.push(startBot(c, roomId, bid, level, { delay }));
    }
    await me.act(roomId, { type: 'start', uid, gameId: me.newGameId() });
    return { client: me, roomId, uid, stop: () => stops.forEach(f => f()) };
  }

  const api = { BOT_NAMES, BOT_LEVELS, startBot, startSolo };
  if (node) module.exports = api;
  else Object.assign(root, { Bots: api });
})(typeof window !== 'undefined' ? window : globalThis);
