// An in-memory stand-in for the Realtime Database compat API (the part multiplayer.js uses).
// Solo play runs the room on it in the page; tests and the harness run several clients on one store.
(function (root) {
  const parts = path => String(path).split('/').filter(Boolean);
  const isObj = v => v !== null && typeof v === 'object';

  // what the database keeps: no null/undefined, no empty objects, arrays as objects with number keys
  function store(v) {
    if (v === undefined || v === null) return null;
    if (!isObj(v)) return v;
    const out = {};
    for (const [k, x] of Object.entries(v)) { const y = store(x); if (y !== null) out[k] = y; }
    return Object.keys(out).length ? out : null;
  }
  // what the database hands back: objects with mostly-dense number keys come back as arrays
  function load(v) {
    if (!isObj(v)) return v === undefined ? null : v;
    const keys = Object.keys(v);
    const nums = keys.every(k => /^(0|[1-9][0-9]*)$/.test(k));
    if (nums && keys.length && Math.max(...keys.map(Number)) < 2 * keys.length) {
      const arr = [];
      for (const k of keys) arr[+k] = load(v[k]);
      return arr;
    }
    const out = {};
    for (const k of keys) out[k] = load(v[k]);
    return out;
  }

  function createLocalDb({ latency = 0 } = {}) {
    let data = {};
    const listeners = new Set();
    let pushCount = 0;

    const read = path => {
      let v = data;
      for (const p of parts(path)) { if (!isObj(v)) return null; v = v[p]; }
      return v === undefined ? null : v;
    };
    function write(path, value) {
      const ps = parts(path);
      if (ps.length === 0) { data = store(value) || {}; return; }
      const stack = [data];
      let v = data;
      for (const p of ps.slice(0, -1)) { if (!isObj(v[p])) v[p] = {}; v = v[p]; stack.push(v); }
      const val = store(value);
      if (val === null) delete v[ps[ps.length - 1]]; else v[ps[ps.length - 1]] = val;
      for (let i = ps.length - 2; i >= 0; i--) if (!Object.keys(stack[i + 1]).length) delete stack[i][ps[i]];
      notify(path);
    }
    const later = fn => (latency ? setTimeout(fn, latency) : Promise.resolve().then(fn));
    function notify(path) {
      const w = parts(path).join('/');
      for (const l of listeners) {
        const p = l.path;
        if (p === w || w.startsWith(p + '/') || p.startsWith(w + '/') || p === '') later(() => l.active && l.fire());
      }
    }
    const snap = (path, value) => ({
      key: parts(path).pop() || null,
      val: () => load(value === undefined ? read(path) : value),
      exists: () => (value === undefined ? read(path) : value) !== null,
      forEach(fn) { const v = value === undefined ? read(path) : value; if (isObj(v)) for (const k of Object.keys(v)) fn(snap(path + '/' + k, v[k])); },
    });

    // one client: its own connection state and its own onDisconnect queue
    function connect() {
      let connected = true;
      const onDisc = new Map();
      const own = new Set();
      function ref(path, limit) {
        path = parts(path).join('/');
        const r = {
          key: parts(path).pop() || null,
          child: p => ref(path + '/' + p),
          limitToLast: n => ref(path, n),
          set: async v => { write(path, v); },
          update: async obj => { for (const [k, v] of Object.entries(obj)) write(path + '/' + k, v); },
          remove: async () => { write(path, null); },
          push(v) { const k = 'm' + String(Date.now()).padStart(14, '0') + String(pushCount++).padStart(6, '0'); const c = ref(path + '/' + k); return c.set(v).then(() => c); },
          once: async () => snap(path),
          async transaction(fn) {
            const cur = load(read(path));
            const next = fn(cur);
            if (next === undefined) return { committed: false, snapshot: snap(path) };
            write(path, next);
            return { committed: true, snapshot: snap(path) };
          },
          on(event, cb) {
            const l = { path, cb, active: true };
            l.fire = () => {
              if (path === '.info/connected') return cb(snap(path, connected));
              if (path === '.info/serverTimeOffset') return cb(snap(path, 0));
              if (!limit) return cb(snap(path));
              const v = read(path), keep = {};
              if (isObj(v)) for (const k of Object.keys(v).sort().slice(-limit)) keep[k] = v[k];
              cb(snap(path, Object.keys(keep).length ? keep : null));
            };
            listeners.add(l);
            own.add(l);
            later(() => l.active && l.fire());
            return cb;
          },
          off(event, cb) { for (const l of listeners) if (l.path === path && (!cb || l.cb === cb)) { l.active = false; listeners.delete(l); own.delete(l); } },
          onDisconnect: () => ({
            set: async v => { onDisc.set(path, v); },
            remove: async () => { onDisc.set(path, null); },
            cancel: async () => { onDisc.delete(path); },
          }),
        };
        return r;
      }
      return {
        ref,
        // the tab closed or the network dropped: run what the client asked for, stop its listeners
        disconnect() {
          connected = false;
          for (const [p, v] of onDisc) write(p, v);
          onDisc.clear();
          for (const l of own) { l.active = false; listeners.delete(l); }
          own.clear();
        },
      };
    }

    return { connect, read: path => load(read(path)), write };
  }

  const api = { createLocalDb };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LocalDb = api;
})(typeof window !== 'undefined' ? window : globalThis);
