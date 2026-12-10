// harness: { user, rooms, onApp } lets test pages run the app on a LocalDb without signing in
function App({ harness = null }) {
  const breakpoint = useBreakpoint();
  const rooms = harness ? harness.rooms : window.Rooms;
  const [screen, setScreen] = React.useState('main');
  const [soloPick, setSoloPick] = React.useState(DEFAULT_SOLO);
  const [user, setUser] = React.useState(harness ? harness.user : null);
  const [match, setMatch] = React.useState(null);
  const [room, setRoom] = React.useState(null);
  const [chat, setChat] = React.useState([]);
  const [lobbyNotice, setLobbyNotice] = React.useState('');
  const [ends, setEnds] = React.useState({});
  const endedRef = React.useRef(new Set());

  React.useEffect(() => {
    if (harness) return;
    if (!FIREBASE_READY) { Coins.refresh(); return; }
    return auth.onAuthStateChanged(async u => {
      Coins.refresh();
      if (u && !u.isAnonymous) {
        const name = await window.fetchUserNickname(u.uid);
        setUser({ uid: u.uid, name, guest: false });
      } else {
        setUser(isGuest && currentUser ? { uid: currentUser.uid, name: currentUser.displayName, guest: true } : null);
      }
    });
  }, []);

  const status = room && room.status;
  const inPlay = !!match && (status === 'secret' || status === 'guess');
  React.useEffect(() => { if (window.GameHub) GameHub.setPlaying(inPlay); }, [inPlay]);
  React.useEffect(() => {
    if (!match || harness) return;
    const confirmLeave = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', confirmLeave);
    return () => window.removeEventListener('beforeunload', confirmLeave);
  }, [match]);

  const handleGuest = async name => {
    const nickname = name?.trim() || '게스트' + Math.floor(Math.random() * 9000 + 1000);
    window.resetGuestSession();
    isGuest = true;
    let uid = 'guest-' + Math.random().toString(36).slice(2, 10);
    try {
      uid = (await auth.signInAnonymously()).user.uid;
    } catch (e) {
      console.warn('익명 로그인 실패:', e.code || e.message);
    }
    currentUser = { uid, displayName: nickname };
    Coins.refresh();
    setUser({ uid, name: nickname, guest: true });
  };

  const handleLogout = async () => {
    await window.logout();
    Coins.refresh();
    setUser(null);
    setScreen('main');
  };

  // leaves the room (or stops the bots) and goes to `to`
  const exitMatch = (m, to, notice = '') => {
    if (m.solo) m.stop();
    else m.client.leaveRoom(m.roomId, m.uid).catch(e => console.error('leaveRoom failed:', e));
    setMatch(cur => (cur === m ? null : cur));
    setRoom(null);
    setChat([]);
    setLobbyNotice(notice);
    setScreen(to);
  };

  const startSolo = async pick => {
    setRoom(null);
    setScreen('match');
    const s = await Bots.startSolo({ ...pick, name: (user && user.name) || '나', uid: 'me' });
    setMatch({ client: s.client, roomId: s.roomId, uid: 'me', solo: true, stop: s.stop, pick });
  };

  const joined = roomId => {
    setLobbyNotice('');
    setRoom(null);
    setMatch({ client: rooms, roomId, uid: user.uid, solo: false });
    setScreen('match');
  };
  if (harness && harness.onApp) harness.onApp({ joined, startSolo, match, exit: () => match && exitMatch(match, 'main') });

  React.useEffect(() => {
    if (!match) return;
    const { client, roomId, uid } = match;
    let latest = null;
    const offRoom = client.listenRoom(roomId, s => {
      latest = s;
      if (!s) return exitMatch(match, match.solo ? 'main' : 'lobby', '방이 없어졌어요.');
      if (!s.players[uid]) return exitMatch(match, 'lobby', s.kicked[uid] ? '방장이 방에서 내보냈어요.' : '연결이 끊겨서 방에서 나왔어요.');
      setRoom(s);
      client.duties(roomId, uid, s);
    });
    const clock = setInterval(() => latest && client.duties(roomId, uid, latest), 1000);
    const offChat = match.solo ? () => {} : client.listenChat(roomId, setChat);
    const offPresence = match.solo ? () => {} : client.watchPresence(roomId, uid);
    return () => { offRoom(); clearInterval(clock); offChat(); offPresence(); };
  }, [match]);

  // coins and the record, once per finished game I sat in
  React.useEffect(() => {
    const g = room && room.game;
    if (!match || status !== 'finished' || !g.seats.includes(match.uid) || endedRef.current.has(g.id)) return;
    endedRef.current.add(g.id);
    const won = g.result.winners.includes(match.uid);
    const account = !currentUser ? 'none' : isGuest ? 'guest' : 'google';
    const put = patch => setEnds(e => ({ ...e, [g.id]: { ...e[g.id], ...patch } }));
    put({ account });
    grantCoins(g.id, won ? '이긴 판' : '한 판', earnCoins(CoinRules.reward('numbaseball', { won }), 'numbaseball-game'));
    grantCoins(g.id, '오늘의 첫 판', claimDailyCoins).then(earned => put({ earned }));
    if (account === 'none') return;
    const guesses = RoomRules.guessesBy(g, match.uid).filter(e => !e.pass && !e.void).length;
    window.saveNumbaseballRecord({ at: Date.now(), digits: g.digits, won, guesses, players: g.seats.length, solo: !!match.solo }).then(saved => put({ saved }));
  }, [status, room && room.game && room.game.id]);

  const toMain = () => setScreen('main');
  let content;
  if (screen === 'match' && match && room) {
    const common = { client: match.client, roomId: match.roomId, uid: match.uid, state: room, chat, solo: match.solo };
    if (status === 'waiting') {
      content = <WaitingRoom client={match.client} roomId={match.roomId} room={room} user={user} chat={chat} breakpoint={breakpoint} onLeave={() => exitMatch(match, 'lobby')} />;
    } else if (status === 'finished') {
      const end = ends[room.game.id] || {};
      content = <MatchResult {...common} earned={end.earned} saved={end.saved} account={end.account}
        onAgain={() => (match.solo ? (match.stop(), startSolo(match.pick)) : match.client.act(match.roomId, { type: 'rematch', uid: match.uid }))}
        onMain={() => exitMatch(match, 'main')} />;
    } else {
      content = <MatchScreen {...common} breakpoint={breakpoint} onQuit={() => exitMatch(match, match.solo ? 'main' : 'lobby')} />;
    }
  } else if (screen === 'match') {
    content = <ScreenPage><p style={{ fontSize: 16, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 }}>{match && !match.solo ? '방에 들어가는 중이에요' : '준비하는 중이에요'}</p></ScreenPage>;
  } else if (screen === 'solo') {
    content = <SoloSetup value={soloPick} onChange={setSoloPick} onStart={() => startSolo(soloPick)} onBack={toMain} />;
  } else if (screen === 'records') {
    content = <RecordsScreen onMain={toMain} />;
  } else if (screen === 'lobby' && user && rooms) {
    content = <LobbyScreen key={lobbyNotice} client={rooms} user={user} notice={lobbyNotice} onJoined={joined} onBack={() => { setLobbyNotice(''); toMain(); }} />;
  } else {
    content = (
      <MainScreen
        user={user}
        offline={!rooms}
        onSolo={() => setScreen('solo')}
        onMulti={() => setScreen('lobby')}
        onRecords={() => setScreen('records')}
        onLogin={() => window.login()}
        onLogout={handleLogout}
        onGuest={handleGuest}
        onNickname={name => setUser(u => ({ ...u, name }))}
      />
    );
  }

  return (
    <div style={{ minHeight: '100dvh', overflowX: 'hidden', background: 'var(--paper-warm)', color: 'var(--ink)', fontFamily: 'var(--font-body)' }}>
      {content}
    </div>
  );
}

if (!window.__harness) ReactDOM.createRoot(document.getElementById('root')).render(<App />);
window.App = App;
