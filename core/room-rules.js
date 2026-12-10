(function (root) {
  const NB = typeof module !== 'undefined' && module.exports ? require('./numbaseball.js') : root.Numbaseball;

  const SECRET_MS = 30000, GUESS_MS = 40000, SECRET_GRACE_MS = 2000, ANSWER_GRACE_MS = 10000;
  const MIN_PLAYERS = 2, MAX_PLAYERS = 4;
  const MAX_ROUNDS = { 3: 10, 4: 12 };

  // the database turns arrays into objects with number keys and drops empty values; read both back as a list
  const list = x => (Array.isArray(x) ? x : Object.keys(x || {}).sort((a, b) => a - b).map(k => x[k])).filter(v => v != null);
  const clone = x => JSON.parse(JSON.stringify(x));
  const byJoin = players => Object.entries(players).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0) || (a[0] < b[0] ? -1 : 1)).map(([uid]) => uid);

  function newRoom({ uid, name, title, isPublic, password, digits }, now) {
    return {
      host: uid, title: title || null, isPublic: !!isPublic, password: password || null, createdAt: now, touchedAt: now,
      config: { digits: NB.DIGIT_OPTIONS.includes(digits) ? digits : 3 }, status: 'waiting',
      players: { [uid]: { name, joinedAt: now, online: true, ready: false } },
    };
  }

  // same shape on every client: lists as arrays, missing maps as {}, nameless leftovers dropped, a present host
  function normalize(state) {
    if (!state) return null;
    const s = clone(state);
    s.players = s.players || {};
    for (const uid of Object.keys(s.players)) if (!s.players[uid] || !s.players[uid].name) delete s.players[uid];
    if (s.status === 'waiting') for (const uid of Object.keys(s.players)) if (s.players[uid].online === false) delete s.players[uid];
    const uids = byJoin(s.players);
    if (uids.length === 0) return null;
    const online = uids.filter(u => s.players[u].online !== false);
    if (!s.players[s.host] || (s.players[s.host].online === false && online.length)) s.host = online[0] || uids[0];
    s.config = s.config || { digits: 3 };
    s.kicked = s.kicked || {};
    if (s.game) {
      const g = s.game;
      g.seats = list(g.seats);
      g.log = list(g.log);
      for (const k of ['commits', 'out', 'reveals', 'names']) g[k] = g[k] || {};
      g.result = g.result ? { winners: list(g.result.winners), reason: g.result.reason } : null;
    }
    return s;
  }

  const active = g => g.seats.filter(u => !g.out[u]);
  function targetOf(g, uid) {
    const n = g.seats.length, i = g.seats.indexOf(uid);
    if (i < 0) return null;
    for (let k = 1; k < n; k++) {
      const t = g.seats[(i + k) % n];
      if (!g.out[t]) return t === uid ? null : t;
    }
    return null;
  }
  const roundEntries = g => g.log.filter(e => e.r === g.round);
  const entryOf = (g, uid) => roundEntries(g).find(e => e.by === uid) || null;
  const pending = e => !e.pass && !e.void && e.s == null;

  function finish(s, now, winners, reason) {
    s.status = 'finished';
    s.game.result = { winners, reason };
    s.game.endedAt = now;
    s.game.phaseEndsAt = null;
  }

  function beginRound(s, now) {
    s.status = 'guess';
    s.game.round = (s.game.round || 0) + 1;
    s.game.phaseEndsAt = now + GUESS_MS;
  }

  function markOut(s, uid, reason) {
    const g = s.game;
    if (!g || !g.seats.includes(uid) || g.out[uid]) return;
    g.out[uid] = reason;
    for (const e of roundEntries(g)) if ((e.by === uid || e.to === uid) && pending(e)) e.void = 1;
  }

  // moves the game on when the current step is complete
  function advance(s, now) {
    const g = s.game;
    if (!g || (s.status !== 'secret' && s.status !== 'guess')) return;
    const alive = active(g);
    if (alive.length < MIN_PLAYERS) return finish(s, now, alive, alive.length ? 'alone' : 'none');
    if (s.status === 'secret') {
      if (alive.every(u => g.commits[u])) beginRound(s, now);
      return;
    }
    if (!alive.every(u => entryOf(g, u)) || roundEntries(g).some(pending)) return;
    const solved = alive.filter(u => { const e = entryOf(g, u); return !e.void && e.s === g.digits; });
    if (solved.length) return finish(s, now, solved, 'solved');
    if (g.round < g.maxRounds) return beginRound(s, now);
    const last = u => { const e = g.log.filter(x => x.by === u && x.s != null && !x.void).pop(); return e ? e.s : -1; };
    const top = Math.max(...alive.map(last));
    const best = alive.filter(u => last(u) === top);
    return best.length === 1 && top >= 0 ? finish(s, now, best, 'cap') : finish(s, now, [], 'draw');
  }

  const fail = (error, code) => ({ error, code });
  const isHost = (s, a) => s.host === a.uid;
  const inGame = (s, a) => s.game && s.game.seats.includes(a.uid) && !s.game.out[a.uid];

  const ACTIONS = {
    join(s, a, now) {
      if (s.players[a.uid]) { Object.assign(s.players[a.uid], { name: a.name, online: true }); return; }
      if (s.status !== 'waiting') return fail('벌써 시작한 방이에요.');
      if (s.password && s.password !== a.password) return fail(a.password ? '비밀번호가 달라요.' : '비밀번호가 필요해요.', 'password');
      if (Object.keys(s.players).length >= MAX_PLAYERS) return fail('방이 꽉 찼어요.');
      if (typeof a.name !== 'string' || !a.name.trim()) return fail('닉네임이 필요해요.');
      const after = Math.max(0, ...Object.values(s.players).map(p => p.joinedAt || 0)) + 1;
      s.players[a.uid] = { name: a.name.trim().slice(0, 12), joinedAt: Math.max(now, after), online: true, ready: false };
      delete s.kicked[a.uid];
    },
    leave(s, a, now) {
      delete s.players[a.uid];
      if (s.game && (s.status === 'secret' || s.status === 'guess')) markOut(s, a.uid, 'left');
      advance(s, now);
    },
    ready(s, a) {
      if (s.status !== 'waiting' || !s.players[a.uid]) return fail('지금은 바꿀 수 없어요.');
      s.players[a.uid].ready = !!a.ready;
    },
    kick(s, a) {
      if (!isHost(s, a) || s.status !== 'waiting' || a.target === a.uid || !s.players[a.target]) return fail('내보낼 수 없어요.');
      delete s.players[a.target];
      s.kicked[a.target] = true;
    },
    config(s, a) {
      if (!isHost(s, a) || s.status !== 'waiting' || !NB.DIGIT_OPTIONS.includes(a.digits)) return fail('바꿀 수 없어요.');
      s.config.digits = a.digits;
    },
    start(s, a, now) {
      if (!isHost(s, a) || s.status !== 'waiting') return fail('방장만 시작할 수 있어요.');
      const seats = byJoin(s.players);
      if (seats.length < MIN_PLAYERS) return fail('두 명부터 할 수 있어요.');
      if (!seats.every(u => u === s.host || s.players[u].ready)) return fail('모두 준비하기를 기다려요.');
      if (typeof a.gameId !== 'string' || !a.gameId) return fail('시작하지 못했어요.');
      const digits = s.config.digits;
      const names = {};
      seats.forEach(u => { names[u] = s.players[u].name; });
      s.status = 'secret';
      s.game = { id: a.gameId, digits, maxRounds: MAX_ROUNDS[digits], seats, names, round: 0, startedAt: now, phaseEndsAt: now + SECRET_MS, commits: {}, out: {}, log: [], reveals: {}, result: null };
    },
    commit(s, a, now) {
      if (s.status !== 'secret' || !inGame(s, a) || s.game.commits[a.uid]) return fail('지금은 숫자를 정할 수 없어요.');
      if (!/^[0-9a-f]{64}$/.test(a.hash || '')) return fail('숫자를 보내지 못했어요.');
      s.game.commits[a.uid] = a.hash;
      advance(s, now);
    },
    guess(s, a, now) {
      const g = s.game;
      if (s.status !== 'guess' || !inGame(s, a) || entryOf(g, a.uid)) return fail('이번 라운드는 이미 불렀어요.');
      if (!NB.isValid(a.guess, g.digits)) return fail(`서로 다른 숫자 ${g.digits}개를 불러 주세요.`);
      g.log.push({ r: g.round, by: a.uid, to: targetOf(g, a.uid), g: a.guess, t: now });
      advance(s, now);
    },
    answer(s, a, now) {
      const g = s.game;
      const e = s.status === 'guess' && g.log.find(x => x.r === g.round && x.by === a.by && x.to === a.uid && pending(x));
      if (!e) return fail('답할 것이 없어요.', 'noop');
      const ok = Number.isInteger(a.s) && Number.isInteger(a.b) && a.s >= 0 && a.b >= 0 && a.s + a.b <= g.digits;
      if (!ok) return fail('답이 이상해요.');
      Object.assign(e, { s: a.s, b: a.b });
      advance(s, now);
    },
    tick(s, a, now) {
      const g = s.game;
      if (s.status === 'secret' && now >= g.phaseEndsAt + SECRET_GRACE_MS) {
        for (const u of active(g)) if (!g.commits[u]) markOut(s, u, 'timeout');
      }
      if (s.status === 'guess' && now >= g.phaseEndsAt) {
        for (const u of active(g)) if (!entryOf(g, u)) g.log.push({ r: g.round, by: u, to: targetOf(g, u), pass: 1, t: now });
        if (now >= g.phaseEndsAt + ANSWER_GRACE_MS) for (const e of roundEntries(g)) if (pending(e)) markOut(s, e.to, 'noanswer');
      }
      advance(s, now);
    },
    reveal(s, a) {
      const g = s.game;
      if (s.status !== 'finished' || !g || !g.seats.includes(a.uid) || g.reveals[a.uid]) return fail('공개할 것이 없어요.', 'noop');
      if (typeof a.secret !== 'string' || typeof a.salt !== 'string' || a.secret.length > 8 || a.salt.length > 64) return fail('공개하지 못했어요.');
      g.reveals[a.uid] = { secret: a.secret, salt: a.salt };
    },
    rematch(s, a) {
      if (!isHost(s, a) || s.status !== 'finished') return fail('방장만 다시 시작할 수 있어요.');
      s.status = 'waiting';
      s.game = null;
      for (const p of Object.values(s.players)) p.ready = false;
    },
  };

  // state in, action in, state out; { error, code } instead when the action is refused or changes nothing
  function reduce(prev, action, now) {
    const s = normalize(prev);
    if (!s) return fail('없는 방이에요.');
    const fn = ACTIONS[action && action.type];
    if (!fn) return fail('알 수 없는 동작이에요.');
    const refused = fn(s, action, now);
    if (refused) return refused;
    const next = normalize(s);
    if (!next) return { state: null };
    const cleaned = Object.keys(prev.players || {}).length !== Object.keys(next.players).length || prev.host !== next.host;
    if (!cleaned && JSON.stringify(next) === JSON.stringify(normalize(prev))) return fail('바뀐 것이 없어요.', 'noop');
    next.touchedAt = now;
    return { state: next };
  }

  // when the host should send a tick, or null when nothing waits on the clock
  function dueAt(state) {
    const s = state;
    if (!s || !s.game) return null;
    const g = s.game;
    if (s.status === 'secret') return g.phaseEndsAt + SECRET_GRACE_MS;
    if (s.status !== 'guess') return null;
    if (active(g).some(u => !entryOf(g, u))) return g.phaseEndsAt;
    if (roundEntries(g).some(pending)) return g.phaseEndsAt + ANSWER_GRACE_MS;
    return null;
  }

  // what a seat has learned: its own guesses with answers, newest last, grouped by whom they were aimed at
  const guessesBy = (g, uid) => g.log.filter(e => e.by === uid);

  function standings(state) {
    const g = state.game;
    const winners = (g.result && g.result.winners) || [];
    return g.seats.map(uid => {
      const mine = guessesBy(g, uid);
      const last = mine.filter(e => e.s != null && !e.void).pop();
      return {
        uid, name: g.names[uid] || (state.players[uid] && state.players[uid].name) || '?', out: g.out[uid] || null,
        guesses: mine.filter(e => !e.pass && !e.void).length, last: last ? { s: last.s, b: last.b, g: last.g } : null,
        won: winners.includes(uid),
      };
    });
  }

  const api = {
    SECRET_MS, GUESS_MS, SECRET_GRACE_MS, ANSWER_GRACE_MS, MIN_PLAYERS, MAX_PLAYERS, MAX_ROUNDS,
    newRoom, normalize, reduce, dueAt, active, targetOf, entryOf, roundEntries, guessesBy, standings, list,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RoomRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
