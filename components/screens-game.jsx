const GS_clock = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const GS_ellipsis = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
const GS_smallButton = {
  minHeight: 44, padding: '0 12px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14, cursor: 'pointer', touchAction: 'manipulation', userSelect: 'none', flexShrink: 0,
};
// 이/가 after a name: 이 when the last Hangul syllable has a final consonant
const GS_iga = (name = '') => { const c = name.charCodeAt(name.length - 1) - 0xAC00; return name + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
const GS_OUT = { left: '나갔어요', timeout: '숫자를 못 정했어요', noanswer: '답이 없었어요' };

function useNow(ms = 250) {
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

// "1S 2B", "아웃" for nothing, "정답" for all strikes
function SBChips({ s, b, digits, size = 14 }) {
  const chip = (text, bg, ink, key) => (
    <span key={key} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: size * 2.4, height: size * 1.7, padding: '0 6px', boxSizing: 'border-box',
      borderRadius: 999, background: bg, color: ink, fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: size, lineHeight: 1,
    }}>{text}</span>
  );
  if (s === digits) return chip('정답', 'var(--strike)', 'var(--strike-ink)', 'w');
  if (s === 0 && b === 0) return chip('아웃', 'var(--paper-dark)', 'var(--ink-soft)', 'o');
  return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      {s > 0 && chip(s + 'S', 'var(--strike)', 'var(--strike-ink)', 's')}
      {b > 0 && chip(b + 'B', 'var(--ball)', 'var(--ball-ink)', 'b')}
    </span>
  );
}

function GS_Slots({ digits, value, dim = false }) {
  return (
    <div data-slots style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
      {Array.from({ length: digits }, (_, i) => (
        <div key={i} style={{
          width: 48, height: 56, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
          border: `2px solid ${value[i] != null ? 'var(--accent)' : 'var(--hairline)'}`, background: 'var(--board)',
          fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 30, color: dim ? 'var(--ink-mute)' : 'var(--ink)',
        }}>{value[i] ?? ''}</div>
      ))}
    </div>
  );
}

// marks: digit -> 1 ruled out, 2 sure it is in
function GS_Keypad({ used, marks = {}, disabled, onDigit, onBack, onSubmit, canSubmit, submitLabel, extra }) {
  const key = (d, i) => {
    const off = disabled || used.includes(String(d));
    const m = marks[d];
    return (
      <button key={d} data-key={d} disabled={off} onClick={() => onDigit(String(d))} style={{
        ...GS_smallButton, gridColumn: 'span 2', minHeight: 48, padding: 0, fontFamily: 'var(--font-num)', fontSize: 22,
        background: m === 2 ? 'var(--paper-dark)' : 'var(--paper)', opacity: off ? 0.4 : 1, cursor: off ? 'default' : 'pointer',
        color: m === 1 ? 'var(--ink-mute)' : 'var(--ink)', textDecoration: m === 1 ? 'line-through' : 'none',
        border: `${m === 2 ? 2 : 1}px solid ${m === 2 ? 'var(--ball)' : 'var(--hairline)'}`,
      }}>{d}</button>
    );
  };
  return (
    <div data-keypad style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(key)}
      <button data-key="back" disabled={disabled} onClick={onBack} style={{ ...GS_smallButton, gridColumn: 'span 3', minHeight: 48, opacity: disabled ? 0.4 : 1 }}>지우기</button>
      {extra ? <div style={{ gridColumn: 'span 3', display: 'flex' }}>{extra}</div> : null}
      <button data-key="submit" disabled={disabled || !canSubmit} onClick={onSubmit} style={{
        ...GS_smallButton, gridColumn: extra ? 'span 4' : 'span 7', minHeight: 48, border: 'none', fontSize: 16,
        background: canSubmit && !disabled ? 'var(--accent)' : 'var(--paper-dark)', color: canSubmit && !disabled ? 'var(--paper)' : 'var(--ink-mute)',
        cursor: canSubmit && !disabled ? 'pointer' : 'default',
      }}>{submitLabel}</button>
    </div>
  );
}

// typing a number with the keypad or the keyboard: no repeated digit, at most `digits`
function useNumberInput(digits, enabled, onEnter) {
  const [value, setValue] = React.useState('');
  const add = d => setValue(v => (v.length < digits && !v.includes(d) ? v + d : v));
  const back = () => setValue(v => v.slice(0, -1));
  const enterRef = React.useRef(onEnter);
  enterRef.current = onEnter;
  React.useEffect(() => {
    if (!enabled) return;
    const onKey = e => {
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (/^[0-9]$/.test(e.key)) add(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') enterRef.current();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, digits]);
  return { value, setValue, add, back };
}

function GS_TimerBar({ left, total }) {
  const frac = Math.max(0, Math.min(1, left / total));
  return (
    <div style={{ height: 4, background: 'var(--paper-dark)', flexShrink: 0 }}>
      <div data-timer-bar style={{ width: `${frac * 100}%`, height: '100%', background: left <= 10000 ? 'var(--danger)' : 'var(--accent)', transition: 'width 0.25s linear' }} />
    </div>
  );
}

function GS_Header({ title, left, onQuit, quitArmed, chatButton }) {
  const secs = Math.max(0, Math.ceil(left / 1000));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', flexShrink: 0, background: 'var(--paper)', borderBottom: '1px solid var(--hairline)' }}>
      <button data-quit onClick={onQuit} style={{ ...GS_smallButton, color: quitArmed ? 'var(--danger)' : 'var(--ink-soft)', borderColor: quitArmed ? 'var(--danger)' : 'var(--hairline)' }}>{quitArmed ? '한 번 더 누르면 나가요' : '나가기'}</button>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'center', fontWeight: 700, fontSize: 15, color: 'var(--ink)', ...GS_ellipsis }}>{quitArmed ? '' : title}</div>
      <span data-hud="time" style={{ fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 20, color: secs <= 10 ? 'var(--danger)' : 'var(--ink)', minWidth: 44, textAlign: 'right' }}>{GS_clock(secs)}</span>
      {chatButton}
    </div>
  );
}

function GS_Chips({ seats, g, uid }) {
  const myTarget = RoomRules.targetOf(g, uid);
  return (
    <div data-others style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: '8px 10px', flexShrink: 0 }}>
      {seats.filter(u => u !== uid).map(u => {
        const out = g.out[u];
        const entry = RoomRules.entryOf(g, u);
        const last = g.log.filter(e => e.by === u && e.s != null && !e.void).pop();
        const aimsAtMe = !out && RoomRules.targetOf(g, u) === uid;
        return (
          <div key={u} data-other={u} style={{
            flex: '0 0 auto', minWidth: 96, maxWidth: 150, boxSizing: 'border-box', padding: '4px 8px', borderRadius: 10,
            border: `1px solid ${u === myTarget ? 'var(--accent)' : 'var(--hairline)'}`, background: 'var(--paper)', opacity: out ? 0.55 : 1,
          }}>
            <div style={{ ...GS_ellipsis, fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>{g.names[u]}{aimsAtMe ? ' · 나를 노림' : ''}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, minHeight: 22, fontSize: 12, color: 'var(--ink-mute)' }}>
              {out ? '빠졌어요' : <>
                {last ? <SBChips s={last.s} b={last.b} digits={g.digits} size={11} /> : <span>아직 없음</span>}
                <span style={{ marginLeft: 'auto' }}>{entry ? '✓' : '…'}</span>
              </>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SecretStep({ client, roomId, uid, state, left }) {
  const g = state.game;
  const committed = !!g.commits[uid];
  const out = g.out[uid];
  const mine = client.mySecret(roomId, uid, g);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const submit = async () => {
    if (input.value.length !== g.digits || busy) return;
    setBusy(true);
    setError('');
    try { await client.chooseSecret(roomId, uid, g, input.value); } catch (e) { setError(LB_errorText(e)); }
    setBusy(false);
  };
  const input = useNumberInput(g.digits, !committed && !out, submit);
  const shuffle = () => input.setValue(Numbaseball.randomSecret(g.digits));

  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', padding: 12, gap: 12 }}>
      <div style={{ width: 'min(420px, 100%)', margin: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--ink)', margin: 0 }}>{committed ? '내 숫자를 정했어요' : '내 숫자를 정해요'}</h1>
          <p style={{ fontSize: 14, color: 'var(--ink-mute)', margin: '6px 0 0', lineHeight: 1.5, wordBreak: 'keep-all' }}>
            {out ? '시간 안에 못 정해서 이번 판은 구경해요.'
              : committed ? '다른 사람을 기다려요. 내 숫자는 끝날 때까지 나만 봐요.'
              : `서로 다른 숫자 ${g.digits}개, 0으로 시작해도 돼요. 시간이 다 되면 아무 숫자나 정해져요.`}
          </p>
        </div>
        <GS_Slots digits={g.digits} value={committed && mine ? mine.secret : input.value} />
        {error && <p role="alert" style={{ margin: 0, textAlign: 'center', color: 'var(--danger)', fontSize: 14 }}>{error}</p>}
        {committed || out ? (
          <div data-commits style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {g.seats.map(u => (
              <div key={u} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 12px', borderRadius: 10, border: '1px solid var(--hairline)', background: 'var(--paper)' }}>
                <span style={{ ...GS_ellipsis, flex: 1, fontSize: 15, fontWeight: u === uid ? 700 : 500, color: 'var(--ink)' }}>{g.names[u]}{u === uid ? ' (나)' : ''}</span>
                <span style={{ fontSize: 13, color: g.out[u] ? 'var(--danger)' : g.commits[u] ? 'var(--ink)' : 'var(--ink-mute)' }}>{g.out[u] ? GS_OUT[g.out[u]] : g.commits[u] ? '정했어요' : '고르는 중'}</span>
              </div>
            ))}
          </div>
        ) : (
          <GS_Keypad used={input.value} onDigit={input.add} onBack={input.back} onSubmit={submit} canSubmit={input.value.length === g.digits && !busy}
            submitLabel={busy ? '보내는 중' : '이 숫자로'} disabled={false}
            extra={<button data-key="random" onClick={shuffle} style={{ ...GS_smallButton, flex: 1, minHeight: 48 }}>아무거나</button>} />
        )}
      </div>
    </div>
  );
}

function GS_History({ g, uid, target }) {
  const listRef = React.useRef(null);
  const mine = RoomRules.guessesBy(g, uid);
  React.useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [mine.length, mine.filter(e => e.s != null).length]);
  let prevTo = null;
  return (
    <div ref={listRef} data-history style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {mine.length === 0 && <div style={{ margin: 'auto', fontSize: 14, color: 'var(--ink-mute)', textAlign: 'center', lineHeight: 1.6 }}>부른 숫자와 답이 여기 쌓여요.<br />아래 메모 줄에 숫자를 눌러 표시해 두세요.</div>}
      {mine.map((e, i) => {
        const divider = prevTo !== null && prevTo !== e.to;
        prevTo = e.to;
        return (
          <React.Fragment key={i}>
            {divider && <div style={{ fontSize: 12, color: 'var(--ink-mute)', textAlign: 'center', padding: '4px 0' }}>여기부터 {g.names[e.to]}의 숫자</div>}
            <div data-history-row style={{
              display: 'flex', alignItems: 'center', gap: 10, minHeight: 36, padding: '2px 10px', borderRadius: 10,
              background: e.to === target ? 'var(--paper)' : 'transparent', opacity: e.to === target ? 1 : 0.6, border: '1px solid var(--hairline)',
            }}>
              <span style={{ width: 22, fontSize: 12, color: 'var(--ink-mute)', fontFamily: 'var(--font-num)' }}>{e.r}</span>
              <span style={{ flex: 1, fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 20, letterSpacing: '0.18em', color: e.pass ? 'var(--ink-mute)' : 'var(--ink)' }}>{e.pass ? '패스' : e.g}</span>
              {e.void ? <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>무효</span>
                : e.pass ? <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>시간 초과</span>
                : e.s == null ? <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>답 기다리는 중</span>
                : <SBChips s={e.s} b={e.b} digits={g.digits} />}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

function GS_Memo({ marks, onToggle }) {
  return (
    <div data-memo style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', flexShrink: 0 }}>
      <span style={{ fontSize: 12, color: 'var(--ink-mute)', flexShrink: 0, width: 26 }}>메모</span>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
        const m = marks[d] || 0;
        return (
          <button key={d} data-memo-digit={d} aria-label={`${d} ${m === 1 ? '없음' : m === 2 ? '있음' : '모름'}`} onClick={() => onToggle(d)} style={{
            flex: '1 1 0', minWidth: 0, height: 40, padding: 0, borderRadius: 999, cursor: 'pointer', touchAction: 'manipulation',
            fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 16, textDecoration: m === 1 ? 'line-through' : 'none',
            background: m === 2 ? 'var(--ball)' : 'var(--paper)', color: m === 2 ? 'var(--ball-ink)' : m === 1 ? 'var(--ink-mute)' : 'var(--ink)',
            border: `1px solid ${m === 2 ? 'var(--ball)' : 'var(--hairline)'}`, opacity: m === 1 ? 0.6 : 1,
          }}>{d}</button>
        );
      })}
    </div>
  );
}

// a short note after each round: what everyone called and heard back
function GS_RoundNote({ g, round }) {
  const entries = g.log.filter(e => e.r === round);
  const solved = entries.some(e => e.s === g.digits);
  return (
    <div data-round-note style={{
      position: 'absolute', top: 8, left: 10, right: 10, zIndex: 5, pointerEvents: 'none', padding: '10px 12px', borderRadius: 12,
      background: 'var(--paper)', border: '1px solid var(--accent)', boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
    }}>
      <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)', marginBottom: 6 }}>{round}라운드 결과{solved ? '' : ' · 아무도 못 맞혔어요'}</div>
      {entries.map(e => (
        <div key={e.by} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink-soft)', minHeight: 26 }}>
          <span style={{ ...GS_ellipsis, flex: 1 }}>{g.names[e.by]} → {g.names[e.to]}</span>
          <span style={{ fontFamily: 'var(--font-num)', fontWeight: 700, color: 'var(--ink)' }}>{e.pass ? '패스' : e.void ? '무효' : e.g}</span>
          {!e.pass && !e.void && e.s != null && <SBChips s={e.s} b={e.b} digits={g.digits} size={12} />}
        </div>
      ))}
    </div>
  );
}

function GuessStep({ client, roomId, uid, state }) {
  const g = state.game;
  const out = g.out[uid];
  const target = out ? null : RoomRules.targetOf(g, uid);
  const myEntry = RoomRules.entryOf(g, uid);
  const [memo, setMemo] = React.useState({});
  const [error, setError] = React.useState('');
  const [note, setNote] = React.useState(null);
  const prevRound = React.useRef(g.round);
  React.useEffect(() => {
    if (g.round === prevRound.current) return;
    const done = prevRound.current;
    prevRound.current = g.round;
    setNote(done);
    const t = setTimeout(() => setNote(n => (n === done ? null : n)), window.__holdRoundNote ? 1e9 : 3500);
    return () => clearTimeout(t);
  }, [g.round]);

  const canType = !out && !myEntry;
  const send = () => {
    if (input.value.length !== g.digits || !canType) return;
    const guess = input.value;
    setError('');
    client.act(roomId, { type: 'guess', uid, guess }).then(() => input.setValue('')).catch(e => setError(LB_errorText(e)));
  };
  const input = useNumberInput(g.digits, canType, send);
  const marks = memo[target] || {};
  const toggle = d => setMemo(m => ({ ...m, [target]: { ...(m[target] || {}), [d]: (((m[target] || {})[d] || 0) + 1) % 3 } }));
  const mine = client.mySecret(roomId, uid, g);
  const hunter = g.seats.find(u => !g.out[u] && u !== uid && RoomRules.targetOf(g, u) === uid);
  const hunted = hunter && g.log.filter(e => e.by === hunter && e.to === uid && e.s != null && !e.void).pop();

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', width: 'min(520px, 100%)', margin: '0 auto', position: 'relative' }}>
      <GS_Chips seats={g.seats} g={g} uid={uid} />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '0 12px', flexShrink: 0 }}>
        <span data-target style={{ ...GS_ellipsis, flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>{out ? '빠졌어요. 끝날 때까지 볼 수 있어요.' : `${g.names[target]}의 숫자를 맞혀요`}</span>
        {mine && <span data-my-secret style={{ flexShrink: 0, fontSize: 13, color: 'var(--ink-mute)' }}>내 숫자 <b style={{ fontFamily: 'var(--font-num)', color: 'var(--ink-soft)', letterSpacing: '0.1em' }}>{mine.secret}</b></span>}
      </div>
      {hunter && (
        <div style={{ ...GS_ellipsis, padding: '2px 12px 0', fontSize: 12, color: 'var(--ink-mute)', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          {GS_iga(g.names[hunter])} 내 숫자를 노려요{hunted ? ' · 최근' : ''} {hunted && <SBChips s={hunted.s} b={hunted.b} digits={g.digits} size={11} />}
        </div>
      )}
      <div style={{ padding: '10px 12px 6px', flexShrink: 0 }}>
        <GS_Slots digits={g.digits} value={myEntry ? (myEntry.g || '') : input.value} dim={!!myEntry} />
        <div style={{ textAlign: 'center', fontSize: 13, minHeight: 18, marginTop: 6, color: error ? 'var(--danger)' : 'var(--ink-mute)' }}>
          {error || (out ? '' : !myEntry ? '' : myEntry.void ? '상대가 빠져서 이번 라운드는 무효예요' : myEntry.pass ? '시간이 지나 이번 라운드는 건너뛰었어요' : myEntry.s == null ? '답을 기다려요' : '다른 사람을 기다려요')}
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
        <GS_History g={g} uid={uid} target={target} />
        {note && <GS_RoundNote g={g} round={note} />}
      </div>
      {!out && <GS_Memo marks={marks} onToggle={toggle} />}
      {!out && (
        <div style={{ padding: '4px 10px 10px', flexShrink: 0 }}>
          <GS_Keypad used={input.value} marks={marks} disabled={!canType} onDigit={input.add} onBack={input.back} onSubmit={send}
            canSubmit={input.value.length === g.digits} submitLabel={myEntry ? '기다리는 중' : '부르기'} />
        </div>
      )}
    </div>
  );
}

function MatchScreen({ client, roomId, uid, state, chat = [], solo, breakpoint, onQuit }) {
  const now = useNow();
  const g = state.game;
  const [quitArmed, setQuitArmed] = React.useState(false);
  React.useEffect(() => {
    if (!quitArmed) return;
    const t = setTimeout(() => setQuitArmed(false), 3000);
    return () => clearTimeout(t);
  }, [quitArmed]);
  const quit = () => (quitArmed ? onQuit() : setQuitArmed(true));
  const lastChatId = chat.length ? chat[chat.length - 1].id : null;
  const chatSide = !solo && breakpoint.isWide && !breakpoint.isShortScreen;
  const [chatOpen, setChatOpen] = React.useState(false);
  const [seenChat, setSeenChat] = React.useState(lastChatId);
  React.useEffect(() => { if (chatOpen || chatSide) setSeenChat(lastChatId); }, [chatOpen, chatSide, lastChatId]);

  const offset = client.serverNow() - Date.now();
  const left = g.phaseEndsAt ? g.phaseEndsAt - (now + offset) : 0;
  const total = state.status === 'secret' ? RoomRules.SECRET_MS : RoomRules.GUESS_MS;
  const title = state.status === 'secret' ? '숫자 정하기' : `${g.round} / ${g.maxRounds} 라운드`;
  const unread = lastChatId && lastChatId !== seenChat;
  const chatButton = !solo && !chatSide && (
    <button data-chat-toggle onClick={() => setChatOpen(o => !o)} style={{ ...GS_smallButton, position: 'relative' }}>
      {chatOpen ? '닫기' : '채팅'}
      {unread && !chatOpen && <span style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, background: 'var(--danger)' }} />}
    </button>
  );
  const chatPanel = style => <RoomChat client={client} roomId={roomId} userId={uid} displayName={g.names[uid]} messages={chat} style={style} />;

  return (
    <div data-match={state.status} style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: 'var(--paper-warm)', color: 'var(--ink)', fontFamily: 'var(--font-body)' }}>
      <GS_Header title={title} left={left} onQuit={quit} quitArmed={quitArmed} chatButton={chatButton} />
      <GS_TimerBar left={left} total={total} />
      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 12, position: 'relative' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {state.status === 'secret'
            ? <SecretStep client={client} roomId={roomId} uid={uid} state={state} left={left} />
            : <GuessStep client={client} roomId={roomId} uid={uid} state={state} />}
        </div>
        {chatSide && chatPanel({ width: 320, margin: '12px 12px 12px 0', flexShrink: 0 })}
        {chatOpen && !chatSide && chatPanel({ position: 'absolute', inset: 8, zIndex: 10 })}
      </div>
    </div>
  );
}

Object.assign(window, { MatchScreen, SBChips, useNow, GS_clock, GS_iga, GS_OUT });
