// a tiny example: the hidden 3 7 1 against the call 1 7 5 gives 1S (the 7) and 1B (the 1)
function HowToPicture() {
  const cell = (x, y, d, kind) => (
    <g key={x + ':' + y}>
      <rect x={x} y={y} width={30} height={34} rx={6} fill={kind === 's' ? 'var(--strike)' : kind === 'b' ? 'var(--ball)' : 'var(--paper)'} stroke="var(--hairline)" />
      <text x={x + 15} y={y + 17} dy="0.36em" textAnchor="middle" fontSize={18} fontWeight={700} fontFamily="var(--font-num)"
        fill={kind === 's' ? 'var(--strike-ink)' : kind === 'b' ? 'var(--ball-ink)' : kind === 'hid' ? 'var(--ink-mute)' : 'var(--ink)'}>{d}</text>
    </g>
  );
  const chip = (x, y, text, bg, ink) => (
    <g key={text}>
      <rect x={x} y={y - 12} width={34} height={22} rx={11} fill={bg} />
      <text x={x + 17} y={y - 1} dy="0.36em" textAnchor="middle" fontSize={13} fontWeight={700} fontFamily="var(--font-num)" fill={ink}>{text}</text>
    </g>
  );
  return (
    <svg data-howto-picture viewBox="0 0 200 92" width={200} height={92} aria-hidden="true" style={{ display: 'block', margin: '0 auto', background: 'var(--board)', borderRadius: 12, outline: '1px solid var(--hairline)' }}>
      <text x={10} y={25} dy="0.36em" fontSize={11} fill="var(--ink-mute)" fontFamily="var(--font-body)">숨긴 수</text>
      {['3', '7', '1'].map((d, i) => cell(56 + i * 34, 8, d, 'hid'))}
      <text x={10} y={67} dy="0.36em" fontSize={11} fill="var(--ink-mute)" fontFamily="var(--font-body)">부른 수</text>
      {[['1', 'b'], ['7', 's'], ['5', '']].map(([d, k], i) => cell(56 + i * 34, 50, d, k))}
      {chip(160, 56, '1S', 'var(--strike)', 'var(--strike-ink)')}
      {chip(160, 80, '1B', 'var(--ball)', 'var(--ball-ink)')}
    </svg>
  );
}

function PrimaryButton({ children, variant = 'primary', disabled = false, onClick }) {
  const styles = {
    primary: { bg: 'var(--accent)', color: 'var(--paper)', border: 'var(--accent)' },
    secondary: { bg: 'var(--paper)', color: 'var(--ink)', border: 'var(--hairline)' },
    ghost: { bg: 'transparent', color: 'var(--ink-soft)', border: 'var(--hairline)' },
  };
  const s = styles[variant] || styles.primary;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      padding: '12px 14px', fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 12, cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1, minHeight: 48, width: '100%', boxSizing: 'border-box',
    }}>
      {children}
    </button>
  );
}

function ScreenPage({ width = 360, children }) {
  return (
    <div style={{
      minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 16, boxSizing: 'border-box',
      background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
    }}>
      <div style={{ margin: 'auto', width: `min(${width}px, 100%)`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  );
}

const MS_input = {
  padding: 12, minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', fontSize: 16,
  fontFamily: 'inherit', textAlign: 'center', background: 'var(--paper)', color: 'var(--ink)', boxSizing: 'border-box', width: '100%',
};
const MS_note = { fontSize: 14, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 };

function useCoins() {
  const [coins, setCoins] = React.useState(Coins.balance());
  React.useEffect(() => Coins.subscribe(setCoins), []);
  return coins;
}

function CoinPill() {
  const coins = useCoins();
  return (
    <span data-coins style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '3px 8px', borderRadius: 999,
      border: '1px solid var(--hairline)', background: 'var(--paper)', color: 'var(--ink)',
      fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14, lineHeight: '20px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--coin)', flexShrink: 0 }} />
      코인 {coins}
    </span>
  );
}

// Coins.lastError() belongs to the operation whose promise just resolved, so read it in the first then
const coinStatus = p => p.then(value => ({ value, ok: !Coins.lastError() }));
const CN_grants = {};
function grantCoins(key, label, run) {
  const g = CN_grants[key] || (CN_grants[key] = { lines: [], error: false, seen: {}, chain: Promise.resolve() });
  if (label && !g.seen[label]) {
    g.seen[label] = true;
    g.chain = g.chain.then(async () => {
      const { value, ok } = await run();
      if (!ok) g.error = true;
      else if (value > 0) g.lines.push([label, value]);
    });
  }
  return g.chain.then(() => ({ lines: [...g.lines], error: g.error }));
}
const earnCoins = (amount, reason) => () => coinStatus(Coins.earn(amount, reason)).then(r => ({ ok: r.ok, value: amount }));
const claimDailyCoins = () => coinStatus(Coins.claimDaily());

function MS_Title() {
  return (
    <div style={{ textAlign: 'center', marginBottom: 16 }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>숫자야구 대결</h1>
      <p style={{ ...MS_note, marginTop: 6 }}>숨긴 숫자를 먼저 맞히면 이겨요</p>
    </div>
  );
}

function MS_NicknameSetup({ user, onNickname, onLogout }) {
  const [name, setName] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('닉네임을 적어 주세요.');
    setBusy(true);
    let saved = false;
    try {
      if (!(await window.checkNicknameAvailable(trimmed, user.uid))) return setError('누가 벌써 쓰는 닉네임이에요.');
      saved = await window.saveGameNickname(user.uid, trimmed);
      if (!saved) setError('닉네임을 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
    if (saved) onNickname(trimmed);
  };

  return (
    <ScreenPage>
      <MS_Title />
      <p style={MS_note}>같이 할 때 보일 닉네임을 정해 주세요.</p>
      <input autoFocus value={name} maxLength={12} placeholder="닉네임 (12자까지)"
        onChange={e => { setName(e.target.value); setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }} style={MS_input} />
      {error && <p style={{ ...MS_note, color: 'var(--danger)' }}>{error}</p>}
      <PrimaryButton onClick={submit} disabled={busy}>{busy ? '확인 중' : '저장'}</PrimaryButton>
      <PrimaryButton variant="ghost" onClick={onLogout}>로그아웃</PrimaryButton>
    </ScreenPage>
  );
}

function MainScreen({ user, offline = false, onSolo, onMulti, onRecords, onLogin, onLogout, onGuest, onNickname }) {
  const [askName, setAskName] = React.useState(null);
  const [guestName, setGuestName] = React.useState('');

  if (user && !user.guest && !user.name) return <MS_NicknameSetup user={user} onNickname={onNickname} onLogout={onLogout} />;

  const startGuest = async () => {
    const next = askName;
    await onGuest(guestName);
    setAskName(null);
    if (next === 'multi') onMulti();
  };
  const multi = () => (user ? onMulti() : setAskName('multi'));

  return (
    <ScreenPage>
      <MS_Title />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: -8 }}>
        <CoinPill />
        {!Coins.persistent() && <p style={MS_note}>로그인하면 코인이 남아요</p>}
      </div>
      <HowToPicture />
      <p data-howto style={{ ...MS_note, lineHeight: 1.5, wordBreak: 'keep-all' }}>다음 사람이 숨긴 숫자를 맞혀요. 자리까지 맞으면 S, 숫자만 맞으면 B예요.</p>
      {offline && <p style={{ ...MS_note, color: 'var(--danger)' }}>서버에 연결할 수 없어서 싱글플레이만 할 수 있어요.</p>}
      <PrimaryButton onClick={onSolo}>싱글플레이</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={multi} disabled={offline}>멀티플레이</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={onRecords} disabled={offline}>기록</PrimaryButton>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
              {user.name}{user.guest && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-mute)', marginLeft: 6 }}>게스트</span>}
            </span>
            <div style={{ flexShrink: 0 }}>
              <PrimaryButton variant="ghost" onClick={onLogout}>{user.guest ? '나가기' : '로그아웃'}</PrimaryButton>
            </div>
          </div>
        ) : askName ? (
          <>
            {askName === 'multi' && <p style={MS_note}>같이 하려면 닉네임이 필요해요.</p>}
            <input autoFocus value={guestName} maxLength={12} placeholder="게스트 닉네임 (비우면 자동)"
              onChange={e => setGuestName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') startGuest(); }} style={MS_input} />
            <PrimaryButton variant="secondary" onClick={startGuest}>이 닉네임으로 시작</PrimaryButton>
            <PrimaryButton variant="ghost" onClick={onLogin}>로그인(구글)</PrimaryButton>
          </>
        ) : (
          <>
            <p style={MS_note}>로그인하면 기록이 남아요.</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <PrimaryButton variant="ghost" onClick={onLogin} disabled={offline}>로그인(구글)</PrimaryButton>
              <PrimaryButton variant="ghost" onClick={() => setAskName('guest')} disabled={offline}>게스트로 시작</PrimaryButton>
            </div>
          </>
        )}
      </div>
      <AdSlot place="main" style={{ marginTop: 16 }} />
    </ScreenPage>
  );
}

const MS_label = { fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' };

function Choices({ label, options, value, onChange }) {
  return (
    <div>
      <span style={MS_label}>{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length}, 1fr)`, gap: 8 }}>
        {options.map(([v, text]) => (
          <button key={v} data-choice={label + ':' + v} onClick={() => onChange(v)} style={{
            minHeight: 44, minWidth: 0, padding: '2px 4px', borderRadius: 12, fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 15, cursor: 'pointer', whiteSpace: 'nowrap',
            border: `1px solid ${value === v ? 'var(--ink)' : 'var(--hairline)'}`,
            background: value === v ? 'var(--ink)' : 'var(--paper)', color: value === v ? 'var(--paper)' : 'var(--ink)',
          }}>{text}</button>
        ))}
      </div>
    </div>
  );
}

const DIGIT_CHOICES = [[3, '3자리'], [4, '4자리']];
const DEFAULT_SOLO = { digits: 3, bots: 1, level: 2 };

function SoloSetup({ value, onChange, onStart, onBack }) {
  return (
    <ScreenPage>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--ink)', textAlign: 'center', margin: '0 0 4px' }}>싱글플레이</h1>
      <p data-howto style={{ ...MS_note, lineHeight: 1.5, wordBreak: 'keep-all' }}>컴퓨터와 둥글게 앉아 다음 사람의 숫자를 맞혀요. 0으로 시작해도 되고, 같은 숫자는 두 번 못 써요.</p>
      <Choices label="자릿수" options={DIGIT_CHOICES} value={value.digits} onChange={digits => onChange({ ...value, digits })} />
      <Choices label="컴퓨터" options={[[1, '1명'], [2, '2명'], [3, '3명']]} value={value.bots} onChange={bots => onChange({ ...value, bots })} />
      <Choices label="실력" options={Bots.BOT_LEVELS} value={value.level} onChange={level => onChange({ ...value, level })} />
      <div style={{ marginTop: 8 }}><PrimaryButton onClick={onStart}>시작</PrimaryButton></div>
      <PrimaryButton variant="ghost" onClick={onBack}>뒤로</PrimaryButton>
    </ScreenPage>
  );
}

Object.assign(window, { PrimaryButton, ScreenPage, MainScreen, CoinPill, useCoins, coinStatus, grantCoins, earnCoins, claimDailyCoins, SoloSetup, Choices, HowToPicture, DIGIT_CHOICES, DEFAULT_SOLO });
