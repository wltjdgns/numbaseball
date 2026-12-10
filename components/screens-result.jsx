const RS_CARD = { background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16 };
const RS_HEAD_ROW = { background: 'var(--paper-warm)', borderBottom: '1px solid var(--hairline)' };
const RS_LINE = { fontSize: 14, color: 'var(--ink-mute)', fontVariantNumeric: 'tabular-nums' };

function RS_Header({ title, subtitle, onMain }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>{title}</h1>
        <p style={{ fontSize: 14, color: 'var(--ink-mute)', margin: '6px 0 0' }}>{subtitle}</p>
      </div>
      <div style={{ flexShrink: 0 }}><PrimaryButton variant="secondary" onClick={onMain}>처음으로</PrimaryButton></div>
    </div>
  );
}

function RS_Earned({ earned }) {
  if (!earned) return <div style={RS_LINE}>코인 받는 중</div>;
  return (
    <div data-earned style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {earned.lines.map(([label, n]) => <div key={label} style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-soft)' }}>{label} +{n}</div>)}
      {earned.error && <div style={{ ...RS_LINE, color: 'var(--danger)' }}>코인을 저장하지 못했어요.</div>}
      <CoinPill />
    </div>
  );
}

function RS_Message({ children }) {
  return <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--ink-mute)', fontSize: 15 }}>{children}</div>;
}

const RS_names = (g, uids) => uids.map(u => g.names[u]).join(', ');
function RS_reasonLine(g) {
  const { winners, reason } = g.result;
  if (reason === 'solved') return `${g.round}라운드에 ${GS_iga(RS_names(g, winners))} 숫자를 맞혔어요.`;
  if (reason === 'cap') return `${g.maxRounds}라운드까지 아무도 못 맞혀서, 마지막에 S가 가장 많은 ${GS_iga(RS_names(g, winners))} 이겼어요.`;
  if (reason === 'draw') return `${g.maxRounds}라운드까지 아무도 못 맞혔고 마지막 S도 같았어요.`;
  if (reason === 'alone') return `다른 사람이 모두 빠져서 ${GS_iga(RS_names(g, winners))} 남았어요.`;
  return '모두 빠졌어요.';
}

const RS_CHECK = {
  ok: ['답 확인됨', 'var(--ink-mute)'],
  bad: ['몰수패 · 보낸 답이 숫자와 달라요', 'var(--danger)'],
  wait: ['공개 기다리는 중', 'var(--ink-mute)'],
  missing: ['확인 못 함', 'var(--ink-mute)'],
};

function MatchResult({ client, roomId, uid, state, chat = [], solo, earned, saved, account, onAgain, onMain }) {
  const g = state.game;
  const [checks, setChecks] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const revealKey = Object.keys(g.reveals).sort().join(',');
  React.useEffect(() => {
    let alive = true;
    Numbaseball.verifyGame(g).then(c => alive && setChecks(c));
    return () => { alive = false; };
  }, [g.id, revealKey]);
  const rows = RoomRules.standings(state).map(p => {
    const check = checks[p.uid] === 'missing' && state.players[p.uid] && !g.out[p.uid] ? 'wait' : checks[p.uid] || 'wait';
    return { ...p, check, won: p.won && check !== 'bad' };
  });
  const won = g.result.winners.includes(uid);
  const draw = g.result.winners.length === 0;
  const title = won ? (g.result.winners.length > 1 ? '함께 이겼어요' : '이겼어요') : draw ? '무승부예요' : '졌어요';
  const isHost = state.host === uid;
  const again = async () => {
    setBusy(true);
    try { await onAgain(); } finally { setBusy(false); }
  };

  const main = (
    <div style={{ width: 'min(420px, 100%)', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ textAlign: 'center' }}>
        <h1 data-outcome={won ? 'won' : draw ? 'draw' : 'lost'} style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, color: won ? 'var(--accent)' : 'var(--ink)', margin: 0 }}>{title}</h1>
        <p style={{ ...RS_LINE, margin: '6px 0 0', lineHeight: 1.5, wordBreak: 'keep-all' }}>{RS_reasonLine(g)}</p>
      </div>
      <div data-standings style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map(p => {
          const reveal = g.reveals[p.uid];
          const [checkText, checkColour] = RS_CHECK[p.check];
          return (
            <div key={p.uid} data-player={p.uid} style={{ ...RS_CARD, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: p.uid === uid ? 'var(--paper)' : 'var(--paper-warm)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{p.name}</span>
                  {p.uid === uid && <span style={{ fontSize: 12, color: 'var(--ink-mute)', flexShrink: 0 }}>(나)</span>}
                  {p.won && <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: 'var(--accent)', color: 'var(--paper)' }}>승</span>}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-mute)', marginTop: 3 }}>
                  부른 횟수 {p.guesses}{p.out ? ` · ${GS_OUT[p.out]}` : ''}
                </div>
                <div style={{ fontSize: 12, color: checkColour, marginTop: 2 }}>{checkText}</div>
              </div>
              <div style={{ flexShrink: 0, textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--ink-mute)' }}>숨긴 숫자</div>
                <div data-revealed style={{ fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 22, letterSpacing: '0.12em', color: reveal ? 'var(--ink)' : 'var(--ink-mute)' }}>{reveal ? reveal.secret : '?'.repeat(g.digits)}</div>
              </div>
            </div>
          );
        })}
      </div>
      {g.seats.includes(uid) && (
        <div style={{ ...RS_CARD, padding: '12px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <RS_Earned earned={earned} />
          {account === 'none' && <div style={RS_LINE}>로그인하면 기록이 남아요.</div>}
          {account !== 'none' && saved === undefined && <div style={RS_LINE}>기록 저장 중</div>}
          {saved === false && <div style={{ ...RS_LINE, color: 'var(--danger)' }}>기록을 저장하지 못했어요.</div>}
          {account === 'guest' && <div style={RS_LINE}>게스트 기록은 이번 접속 동안만 남아요.</div>}
        </div>
      )}
      {solo || isHost
        ? <PrimaryButton onClick={again} disabled={busy}>한 판 더</PrimaryButton>
        : <p style={{ ...RS_LINE, textAlign: 'center', margin: '4px 0' }}>방장이 한 판 더 누르기를 기다려요</p>}
      <PrimaryButton variant="secondary" onClick={onMain}>처음으로</PrimaryButton>
      <AdSlot place="result" style={{ marginTop: 16 }} />
    </div>
  );

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', padding: 16, boxSizing: 'border-box', background: 'var(--paper-warm)', fontFamily: 'var(--font-body)' }}>
      <div style={{ margin: 'auto', width: 'min(780px, 100%)', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'center', gap: 16 }}>
        {main}
        {!solo && <RoomChat client={client} roomId={roomId} userId={uid} displayName={g.names[uid] || ''} messages={chat} style={{ width: 'min(320px, 100%)', height: 360 }} />}
      </div>
    </div>
  );
}

const RS_date = at => { const d = new Date(at); return `${d.getMonth() + 1}.${d.getDate()}`; };

function RecordsScreen({ onMain }) {
  const [rec, setRec] = React.useState(undefined);
  const [loaded, setLoaded] = React.useState(false);
  React.useEffect(() => { window.fetchNumbaseballRecords().then(r => { setRec(r); setLoaded(true); }); }, []);
  let body;
  if (!loaded) body = <RS_Message>불러오는 중</RS_Message>;
  else if (rec === undefined) body = <RS_Message>불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</RS_Message>;
  else if (!rec || !rec.games) body = <RS_Message>{currentUser ? '아직 기록이 없어요. 한 판 해 볼까요?' : '로그인하면 기록이 남아요.'}</RS_Message>;
  else {
    const best = rec.best || {};
    const tiles = [
      ['판수', rec.games + '판'], ['이긴 판', (rec.wins || 0) + '판'], ['승률', Math.round(100 * (rec.wins || 0) / rec.games) + '%'],
      ['3자리 최소', best['3'] ? best['3'] + '번' : '-'], ['4자리 최소', best['4'] ? best['4'] + '번' : '-'],
    ];
    body = (
      <>
        <div data-totals style={{ ...RS_CARD, padding: '14px 8px', display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', rowGap: 12, textAlign: 'center' }}>
          {tiles.map(([label, value], i) => (
            <div key={label} style={{ gridColumn: i < 3 ? 'span 2' : 'span 3', minWidth: 0 }}>
              <div style={{ fontSize: 12, color: 'var(--ink-mute)' }}>{label}</div>
              <div style={{ fontFamily: 'var(--font-num)', fontSize: 22, fontWeight: 700, color: 'var(--ink)' }}>{value}</div>
            </div>
          ))}
        </div>
        <p style={{ ...RS_LINE, margin: 0, textAlign: 'center' }}>최소는 이긴 판에서 가장 적게 부른 횟수예요.</p>
        <div style={{ ...RS_CARD, overflow: 'hidden' }}>
          <div style={{ ...RS_HEAD_ROW, padding: '12px 16px', fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>최근 판 <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-mute)' }}>{GameRecords.RECENT_CAP}판까지</span></div>
          {(rec.recent || []).map((r, i) => (
            <div key={i} data-recent style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderTop: i ? '1px solid var(--hairline)' : 'none', fontSize: 14 }}>
              <span style={{ width: 40, color: 'var(--ink-mute)', fontVariantNumeric: 'tabular-nums' }}>{RS_date(r.at)}</span>
              <span style={{ flex: 1, minWidth: 0, color: 'var(--ink-soft)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.solo ? '싱글' : '멀티'} · {r.digits}자리 · {r.players}명</span>
              <span style={{ color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>{r.guesses}번</span>
              <span style={{ width: 28, textAlign: 'right', fontWeight: 700, color: r.won ? 'var(--accent)' : 'var(--ink-mute)' }}>{r.won ? '승' : '패'}</span>
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    <ScreenPage width={480}>
      <RS_Header title="내 기록" subtitle="판수, 이긴 판, 최근 20판" onMain={onMain} />
      {body}
    </ScreenPage>
  );
}

Object.assign(window, { MatchResult, RecordsScreen });
