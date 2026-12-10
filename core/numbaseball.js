(function (root) {
  const DIGIT_OPTIONS = [3, 4];

  // a secret or a guess: D different digits 0-9, leading zero allowed
  const isValid = (text, digits) => typeof text === 'string' && text.length === digits && /^[0-9]+$/.test(text) && new Set(text).size === digits;

  function score(secret, guess) {
    let s = 0, b = 0;
    for (let i = 0; i < guess.length; i++) {
      if (secret[i] === guess[i]) s++;
      else if (secret.includes(guess[i])) b++;
    }
    return [s, b];
  }

  const TABLES = {};
  // every valid number with digit arrays and digit bitmasks, so the bots can score thousands of pairs quickly
  function table(digits) {
    if (TABLES[digits]) return TABLES[digits];
    const nums = [];
    const walk = (prefix, used) => {
      if (prefix.length === digits) { nums.push(prefix); return; }
      for (let d = 0; d < 10; d++) if (!(used & (1 << d))) walk(prefix + d, used | (1 << d));
    };
    walk('', 0);
    const dg = new Int8Array(nums.length * digits), mask = new Int16Array(nums.length);
    nums.forEach((n, i) => { for (let k = 0; k < digits; k++) { dg[i * digits + k] = +n[k]; mask[i] |= 1 << +n[k]; } });
    const index = new Map(nums.map((n, i) => [n, i]));
    return (TABLES[digits] = { digits, nums, dg, mask, index });
  }

  const popcount = x => { let c = 0; while (x) { x &= x - 1; c++; } return c; };
  // feedback code s*5+b of number i against number j
  function code(t, i, j) {
    const D = t.digits;
    let s = 0;
    for (let k = 0; k < D; k++) if (t.dg[i * D + k] === t.dg[j * D + k]) s++;
    return s * 5 + popcount(t.mask[i] & t.mask[j]) - s;
  }

  const allNumbers = digits => table(digits).nums;

  function randomSecret(digits, rng = Math.random) {
    const nums = table(digits).nums;
    return nums[Math.floor(rng() * nums.length)];
  }

  // indexes of numbers consistent with every { g, s, b } in feedback
  function consistent(digits, feedback) {
    const t = table(digits);
    const fb = feedback.filter(f => isValid(f.g, digits)).map(f => [t.index.get(f.g), f.s * 5 + f.b]);
    const out = [];
    for (let i = 0; i < t.nums.length; i++) if (fb.every(([g, c]) => code(t, g, i) === c)) out.push(i);
    return out;
  }

  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
  function sample(arr, n, rng) {
    if (arr.length <= n) return arr.slice();
    const a = arr.slice();
    for (let i = 0; i < n; i++) { const j = i + Math.floor(rng() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, n);
  }

  // level 1 easy: matches only the last two answers; 2 normal: matches every answer; 3 hard: splits the remaining candidates most evenly
  function botGuess(level, digits, feedback, rng = Math.random) {
    const t = table(digits);
    const tried = new Set(feedback.map(f => f.g));
    const fresh = list => list.filter(i => !tried.has(t.nums[i]));
    if (feedback.length === 0) return randomSecret(digits, rng);
    if (level <= 1) {
      const loose = fresh(consistent(digits, feedback.slice(-2)));
      return loose.length ? t.nums[pick(loose, rng)] : randomSecret(digits, rng);
    }
    const cand = consistent(digits, feedback);
    if (cand.length === 0) return randomSecret(digits, rng);
    if (level === 2 || cand.length <= 2) return t.nums[pick(cand, rng)];
    // ponytail: sampled minimax (sum of squared partition sizes), at most 400 x 600 scorings; full search if it ever plays too weakly
    const targets = sample(cand, 600, rng);
    const pool = sample(cand, 250, rng).concat(cand.length > 3 ? sample(fresh(Array.from(t.nums.keys())), 150, rng) : []);
    const inCand = new Set(cand);
    let best = pool[0], bestCost = Infinity;
    const counts = new Int32Array(5 * (digits + 1));
    for (const g of pool) {
      counts.fill(0);
      for (const x of targets) counts[code(t, g, x)]++;
      let cost = 0;
      for (const c of counts) cost += c * c;
      if (inCand.has(g)) cost -= 0.5;
      if (cost < bestCost) { bestCost = cost; best = g; }
    }
    return t.nums[best];
  }

  async function sha256hex(text) {
    const bytes = new TextEncoder().encode(text);
    const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
  }

  function randomSalt() {
    const a = new Uint8Array(16);
    globalThis.crypto.getRandomValues(a);
    return Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
  }

  const commitOf = (secret, salt) => sha256hex(secret + '|' + salt);

  // per seat: 'ok' when the revealed secret matches the commit and every answer it gave, 'bad' otherwise, 'missing' without a reveal
  async function verifyGame(game) {
    const out = {};
    const reveals = game.reveals || {}, commits = game.commits || {};
    for (const uid of game.seats || []) {
      const r = reveals[uid];
      if (!r || !commits[uid]) { out[uid] = 'missing'; continue; }
      const okHash = typeof r.secret === 'string' && typeof r.salt === 'string' && isValid(r.secret, game.digits) && (await commitOf(r.secret, r.salt)) === commits[uid];
      const okAnswers = okHash && (game.log || []).every(e => {
        if (!e || e.to !== uid || e.s == null || e.void) return true;
        const [s, b] = score(r.secret, e.g);
        return s === e.s && b === e.b;
      });
      out[uid] = okAnswers ? 'ok' : 'bad';
    }
    return out;
  }

  const api = { DIGIT_OPTIONS, isValid, score, allNumbers, randomSecret, consistent, botGuess, sha256hex, randomSalt, commitOf, verifyGame };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Numbaseball = api;
})(typeof window !== 'undefined' ? window : globalThis);
