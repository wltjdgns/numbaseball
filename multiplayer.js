// Room client: every change goes through RoomRules.reduce inside a database transaction.
// The same code runs on the real database (window.Rooms) and on LocalDb (solo play, tests, harness).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const RR = node ? require('./core/room-rules.js') : root.RoomRules;
  const NB = node ? require('./core/numbaseball.js') : root.Numbaseball;
  const ROOT = 'numbaseball-rooms';
  const STALE_MS = 10 * 60000;

  function userFail(message, code) {
    const e = new Error(message);
    e.userFacing = true;
    e.code = code;
    return e;
  }

  function createRoomClient(db, { now = () => Date.now() } = {}) {
    const ref = path => db.ref(ROOT + '/' + path);
    const secrets = {};
    const busy = new Set();
    let offset = 0;
    db.ref('.info/serverTimeOffset').on('value', s => { offset = s.val() || 0; });
    const serverNow = () => now() + offset;

    async function act(roomId, action) {
      let refused = null;
      const res = await ref(roomId + '/state').transaction(cur => {
        refused = null;
        if (cur === null) return null; // not cached yet: the server answers with the real value
        const r = RR.reduce(cur, action, serverNow());
        if (r.error) { refused = r; return; }
        return r.state;
      });
      if (refused && refused.code === 'noop') return RR.normalize(res.snapshot.val());
      if (refused) throw userFail(refused.error, refused.code);
      if (!res.snapshot.exists()) {
        if (action.type === 'leave') { await ref(roomId).remove(); return null; }
        throw userFail('없는 방이에요.');
      }
      return RR.normalize(res.snapshot.val());
    }

    // runs fn once at a time per key; failures are logged and retried on the next state
    function once(key, fn) {
      if (busy.has(key)) return;
      busy.add(key);
      Promise.resolve().then(fn).catch(e => console.warn('room:', key, e && e.message)).finally(() => busy.delete(key));
    }

    const secretKey = (roomId, g, uid) => roomId + ':' + g.id + ':' + uid;

    async function chooseSecret(roomId, uid, game, secret) {
      if (!NB.isValid(secret, game.digits)) throw userFail(`서로 다른 숫자 ${game.digits}개를 골라 주세요.`);
      const key = secretKey(roomId, game, uid);
      if (secrets[key]) return;
      const salt = NB.randomSalt();
      secrets[key] = { secret, salt };
      try {
        await act(roomId, { type: 'commit', uid, hash: await NB.commitOf(secret, salt) });
      } catch (e) {
        delete secrets[key];
        throw e;
      }
    }

    // what this client owes the room: a default secret, answers about its secret, its reveal, and the host's clock ticks
    function duties(roomId, uid, state) {
      if (!state || !state.players[uid]) return;
      const g = state.game;
      const t = serverNow();
      if (g && g.seats.includes(uid) && !g.out[uid]) {
        const mine = secrets[secretKey(roomId, g, uid)];
        if (state.status === 'secret' && !g.commits[uid] && !mine && t >= g.phaseEndsAt - 1500) {
          once('secret', () => chooseSecret(roomId, uid, g, NB.randomSecret(g.digits)));
        }
        if (state.status === 'guess' && mine) {
          for (const e of RR.roundEntries(g)) {
            if (e.to !== uid || e.pass || e.void || e.s != null) continue;
            const [s, b] = NB.score(mine.secret, e.g);
            once('answer:' + g.round + ':' + e.by, () => act(roomId, { type: 'answer', uid, by: e.by, s, b }));
          }
        }
      }
      if (g && state.status === 'finished' && !g.reveals[uid]) {
        const mine = secrets[secretKey(roomId, g, uid)];
        if (mine) once('reveal', () => act(roomId, { type: 'reveal', uid, secret: mine.secret, salt: mine.salt }));
      }
      const due = RR.dueAt(state);
      if (state.host === uid && due !== null && t >= due) once('tick', () => act(roomId, { type: 'tick', uid }));
    }

    const mySecret = (roomId, uid, game) => (game && secrets[secretKey(roomId, game, uid)]) || null;

    async function createRoom({ digits, isPublic, password, title }, uid, name) {
      const roomId = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
      await ref(roomId + '/state').set(RR.newRoom({ uid, name, title, isPublic, password, digits }, serverNow()));
      return roomId;
    }

    const joinRoom = (roomId, uid, name, password) => act(roomId, { type: 'join', uid, name, password: password || null });

    async function leaveRoom(roomId, uid) {
      ref(roomId + '/state/players/' + uid + '/online').onDisconnect().cancel();
      for (let i = 0; ; i++) {
        try { return await act(roomId, { type: 'leave', uid }); } catch (e) {
          if ((e.userFacing && !e.code) || i >= 3) return null;
          await new Promise(r => setTimeout(r, 500 * 2 ** i));
        }
      }
    }

    // online=false on disconnect; back to true whenever the connection returns
    function watchPresence(roomId, uid) {
      const conn = db.ref('.info/connected');
      const onlineRef = ref(roomId + '/state/players/' + uid + '/online');
      const handler = snap => {
        if (snap.val() !== true) return;
        onlineRef.onDisconnect().set(false);
        ref(roomId + '/state/players/' + uid).once('value').then(s => { if (s.exists() && s.val().online === false) onlineRef.set(true); });
      };
      conn.on('value', handler);
      return () => conn.off('value', handler);
    }

    function listenRoom(roomId, cb) {
      const r = ref(roomId + '/state');
      const handler = snap => cb(snap.exists() ? RR.normalize(snap.val()) : null);
      r.on('value', handler);
      return () => r.off('value', handler);
    }

    function listenRooms(cb) {
      const r = db.ref(ROOT);
      const handler = snap => {
        const rooms = [];
        snap.forEach(child => {
          const raw = child.val() && child.val().state;
          const s = RR.normalize(raw);
          const online = s ? Object.values(s.players).filter(p => p.online !== false) : [];
          if (!s || (online.length === 0 && serverNow() - (s.touchedAt || 0) > STALE_MS)) {
            ref(child.key).remove().catch(() => {});
            return;
          }
          if (s.status !== 'waiting' || s.isPublic !== true || online.length === 0) return;
          rooms.push({
            roomId: child.key, title: s.title || null, hostName: s.players[s.host].name, playerCount: Object.keys(s.players).length,
            digits: s.config.digits, hasPassword: !!s.password,
          });
        });
        cb(rooms.reverse());
      };
      r.on('value', handler);
      return () => r.off('value', handler);
    }

    async function sendChat(roomId, uid, name, text) {
      if (!text || !text.trim()) return;
      await ref(roomId + '/chat').push({ userId: uid, displayName: name, text: text.trim().slice(0, 120), timestamp: Date.now() });
    }

    function listenChat(roomId, cb) {
      const r = ref(roomId + '/chat').limitToLast(60);
      const handler = snap => {
        const msgs = [];
        snap.forEach(c => { msgs.push({ id: c.key, ...c.val() }); });
        cb(msgs);
      };
      r.on('value', handler);
      return () => r.off('value', handler);
    }

    return {
      act, duties, chooseSecret, mySecret, serverNow, createRoom, joinRoom, leaveRoom, watchPresence, listenRoom, listenRooms, sendChat, listenChat,
      newGameId: () => Math.random().toString(36).slice(2, 10),
    };
  }

  const api = { createRoomClient, ROOT };
  if (node) module.exports = api;
  else {
    root.createRoomClient = createRoomClient;
    root.Rooms = root.FIREBASE_READY && typeof rtdb !== 'undefined' && rtdb ? createRoomClient(rtdb) : null;
  }
})(typeof window !== 'undefined' ? window : globalThis);
