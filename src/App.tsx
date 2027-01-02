/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { ArcadeGameId, RetroTheme, Language, ARCADE_GAMES } from './types/arcade';
import { ArcadeHeader } from './components/ArcadeHeader';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ArcadeLobby } from './components/ArcadeLobby';
import { soundFx } from './utils/audio';
import { Hand, ArrowLeft, ArrowRight, HelpCircle, Save, Share2, Play, X, Gamepad2, Wifi, Maximize, Minimize, Volume2, VolumeX } from 'lucide-react';
import { Fit, useFullScreen, useWide } from './components/Theater';
import { btManager } from './utils/bluetooth';
import { DUELS, Duel } from './components/Duel';
import { useLink } from './hooks/useLink';
import { buildFlightFile, flightInvite } from './utils/flightFile';
import { translations } from './utils/i18n';
import { clearGameState, loadGameState, SOLO } from './utils/storage';
import { onUpdateReady, applyUpdate, isReplaced, isUntouched } from './utils/autoUpdate';
import { Safe } from './components/Safe';
import { initGlobalRankSync } from './utils/globalRank';

if (import.meta.env.VITE_TEST) Object.assign(window, { __bt: btManager, __file: buildFlightFile });

// Lazy-load heavy offline sharing, P2P & Global Leaderboard modals only when opened
const Demo = lazy(() => import('./components/Demo'));
const BluetoothConnector = lazy(() =>
  import('./components/BluetoothConnector').then((m) => ({ default: m.BluetoothConnector }))
);
const OfflineShareModal = lazy(() =>
  import('./components/OfflineShareModal').then((m) => ({ default: m.OfflineShareModal }))
);
const GlobalLeaderboardModal = lazy(() =>
  import('./components/GlobalLeaderboardModal').then((m) => ({ default: m.GlobalLeaderboardModal }))
);

// Code-split every game into its own tiny chunk so the lobby loads instantaneously offline
const SolitaireGame = lazy(() => import('./games/SolitaireGame').then((m) => ({ default: m.SolitaireGame })));
const ChessGame = lazy(() => import('./games/ChessGame').then((m) => ({ default: m.ChessGame })));
const HeartsGame = lazy(() => import('./games/HeartsGame').then((m) => ({ default: m.HeartsGame })));
const TetrisGame = lazy(() => import('./games/TetrisGame').then((m) => ({ default: m.TetrisGame })));
const PlaneShooterGame = lazy(() => import('./games/PlaneShooterGame').then((m) => ({ default: m.PlaneShooterGame })));
const MemoryGame = lazy(() => import('./games/MemoryGame').then((m) => ({ default: m.MemoryGame })));
const SnakeGame = lazy(() => import('./games/SnakeGame').then((m) => ({ default: m.SnakeGame })));
const MinesweeperGame = lazy(() => import('./games/MinesweeperGame').then((m) => ({ default: m.MinesweeperGame })));
const Game2048 = lazy(() => import('./games/Game2048').then((m) => ({ default: m.Game2048 })));
const SudokuGame = lazy(() => import('./games/SudokuGame').then((m) => ({ default: m.SudokuGame })));
const StackTowerGame = lazy(() => import('./games/StackTowerGame').then((m) => ({ default: m.StackTowerGame })));
const BreakoutGame = lazy(() => import('./games/BreakoutGame').then((m) => ({ default: m.BreakoutGame })));
const FlowConnectGame = lazy(() => import('./games/FlowConnectGame').then((m) => ({ default: m.FlowConnectGame })));
const CheckersGame = lazy(() => import('./games/CheckersGame').then((m) => ({ default: m.CheckersGame })));
const Connect4Game = lazy(() => import('./games/Connect4Game').then((m) => ({ default: m.Connect4Game })));
const TicTacToeGame = lazy(() => import('./games/TicTacToeGame').then((m) => ({ default: m.TicTacToeGame })));
const UnoGame = lazy(() => import('./games/UnoGame').then((m) => ({ default: m.UnoGame })));
const CrowdRushGame = lazy(() => import('./games/CrowdRushGame').then((m) => ({ default: m.CrowdRushGame })));
const OracleRunesGame = lazy(() => import('./games/OracleRunesGame').then((m) => ({ default: m.OracleRunesGame })));
const BasraGame = lazy(() => import('./games/BasraGame').then((m) => ({ default: m.BasraGame })));
const TarneebGame = lazy(() => import('./games/TarneebGame').then((m) => ({ default: m.TarneebGame })));
const TrixGame = lazy(() => import('./games/TrixGame').then((m) => ({ default: m.TrixGame })));
const MorkGame = lazy(() => import('./games/MorkGame').then((m) => ({ default: m.MorkGame })));
const TriPeaksGame = lazy(() => import('./games/TriPeaksGame').then((m) => ({ default: m.TriPeaksGame })));
const CakeShopGame = lazy(() => import('./games/CakeShopGame').then((m) => ({ default: m.CakeShopGame })));
const BattleshipGame = lazy(() => import('./games/BattleshipGame').then((m) => ({ default: m.BattleshipGame })));

const THEME_META_COLORS: Record<RetroTheme, string> = {
  botanical: '#0f1d1a',
  alabaster: '#ebe9e4',
  obsidian: '#0c0e13',
  terracotta: '#1e1413',
};

function migrateLegacyTheme(val: string | null): RetroTheme {
  if (val && val in THEME_META_COLORS) return val as RetroTheme;
  if (val === 'bw') return 'alabaster';
  if (val === 'cyber') return 'obsidian';
  if (val === 'amber') return 'terracotta';
  return 'botanical';
}

/** These draw themselves at any size. All other games are enlarged until they fit. */
const FILLS = new Set<ArcadeGameId>(['plane_shooter', 'breakout', 'connect4', 'oracle_runes', 'crowd_rush', 'solitaire', 'basra', 'tripeaks', 'tarneeb', 'trix', 'mork', 'cake_shop']);

/** More than two linked devices can sit down here */
const FOR_FOUR = new Set<ArcadeGameId>(['uno', 'tarneeb', 'trix', 'hearts', 'mork']);

/** The game named in the address: …/#mork */
const linkedGame = () => SOLO ? undefined : ARCADE_GAMES.find((g) => g.id === window.location.hash.slice(1))?.id;

/** The open game survives a reload, and its name stands in the address so that a copied address opens it */
const remember = (id: ArcadeGameId | null) => {
  if (SOLO) id = null;
  else if (id) localStorage.setItem('retro_arcade_last_active_game', id);
  else localStorage.removeItem('retro_arcade_last_active_game');
  if (window.location.protocol.startsWith('http')) window.history.replaceState(null, '', window.location.pathname + window.location.search + (id ? `#${id}` : ''));
};

export default function App() {
  const [activeGame, setActiveGame] = useState<ArcadeGameId | null>(() => {
    if (SOLO) return 'mork';
    const saved = localStorage.getItem('retro_arcade_last_active_game');
    return linkedGame() || ARCADE_GAMES.find((g) => g.id === saved)?.id || null;
  });

  const [theme, setTheme] = useState<RetroTheme>(() => migrateLegacyTheme(localStorage.getItem('retro_arcade_theme')));

  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('retro_arcade_lang') as Language | null;
    return saved === 'ar' || saved === 'en' ? saved : SOLO || navigator.language?.startsWith('ar') ? 'ar' : 'en';
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(soundFx.enabled);
  const [showControlsModal, setShowControlsModal] = useState<boolean>(false);
  const [previewGameId, setPreviewGameId] = useState<ArcadeGameId | null>(null);
  /** The hand shows how the open game is played */
  const [demo, setDemo] = useState(false);
  const [showP2PModal, setShowP2PModal] = useState<boolean>(false);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null);
  const [showOfflineModal, setShowOfflineModal] = useState<boolean>(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState<boolean>(false);
  const [leaderboardGameId, setLeaderboardGameId] = useState<ArcadeGameId | null>(null);
  const backToLobbyRef = useRef<() => void>(() => {});
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const t = translations[lang];
  const ar = lang === 'ar';

  useEffect(() => {
    document.body.classList.remove(
      'theme-botanical', 'theme-alabaster', 'theme-obsidian', 'theme-terracotta',
      'theme-green', 'theme-bw', 'theme-amber', 'theme-cyber'
    );
    document.body.classList.add(`theme-${theme}`);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', THEME_META_COLORS[theme]);
  }, [theme]);

  // Before the first picture, not after it: the card table reads it, and its buttons would change sides
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    const hash = window.location.hash || '';
    const packed = flightInvite();
    if (packed) {
      setPendingInviteCode(packed);
      setShowP2PModal(true);
    }
    if (hash.startsWith('#pp=')) {
      try {
        const code = decodeURIComponent(hash.slice(4)).trim();
        if (code) {
          setPendingInviteCode(code);
          setShowP2PModal(true);
        }
      } catch {
        // ignore malformed hash
      }
    }
    if (activeGame || hash) remember(activeGame);
    // A link tapped while the site is already open changes only the address
    const onLink = () => {
      const id = linkedGame();
      if (id && id !== activeRef.current) openFor.current(id);
    };
    window.addEventListener('hashchange', onLink);
    return () => window.removeEventListener('hashchange', onLink);
  }, []);

  // Somebody from the list of the world wants to play while the window is closed
  useEffect(() => {
    const knock = () => setShowP2PModal(true);
    window.addEventListener('near-ask', knock);
    return () => window.removeEventListener('near-ask', knock);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  // Keep a ref to activeGame so the auto-updater knows if the user is on the Lobby or mid-game
  const activeGameRef = useRef<ArcadeGameId | null>(activeGame);
  activeGameRef.current = activeGame;

  useEffect(() => {
    const off = onUpdateReady(() => setUpdateReady(true));
    // The first visit to the game alone: say when the net is no longer needed
    if (SOLO && !window.__pp && navigator.serviceWorker && !navigator.serviceWorker.controller)
      void navigator.serviceWorker.ready.then(() => showToast(ar ? 'تخزّنت اللعبة، صارت تشتغل بلا نت ✓' : 'Stored: it now works offline ✓'));
    if (sessionStorage.getItem('pp_updated')) {
      sessionStorage.removeItem('pp_updated');
      showToast(ar ? 'تحدّث الموقع لآخر نسخة ✓' : 'Updated to the latest version ✓');
    }
    return off;
  }, []);

  // A link made from inside a game opens that game on the other phone too, and no old half-played board is mixed in.
  const activeRef = useRef(activeGame), linkedAt = useRef(0), openFor = useRef<(id: ArcadeGameId) => void>(() => {});
  activeRef.current = activeGame;
  useEffect(() => {
    let was = btManager.status.connected, many = 0;
    return btManager.onStatus((s) => {
      // One more sat down: show them the game, or one that has a chair for them
      if (s.connected && was && s.role === 'host' && s.here.length > many && s.here.length > 2) openFor.current(FOR_FOUR.has(activeRef.current!) ? activeRef.current! : 'uno');
      many = s.here.length;
      if (s.connected && !was) {
        linkedAt.current = Date.now();
        const here = ARCADE_GAMES.find((g) => g.id === activeRef.current);
        for (const g of ARCADE_GAMES) {
          const old = g !== here && loadGameState<{ mode?: string; gameMode?: string }>(g.id);
          if (old && (old.mode === 'p2p' || old.gameMode === 'p2p')) clearGameState(g.id);
        }
        if (here) btManager.send({ game: 'system', type: 'OPEN', payload: here.id });
      }
      was = s.connected;
    });
  }, []);

  // Linked phones stay together: a two-phone game picked on one opens on the other.
  useEffect(
    () =>
      btManager.onMessage((msg) => {
        if (msg.game !== 'system' || msg.type !== 'OPEN') return;
        const g = ARCADE_GAMES.find((x) => x.id === msg.payload);
        // Linked while each was in another game: the host's game wins
        if (!g || (SOLO && g.id !== 'mork') || (Date.now() - linkedAt.current < 1500 && btManager.status.role === 'host' && activeRef.current)) return;
        // The host passes on what one guest picked
        if (btManager.status.role === 'host' && btManager.status.here.length > 2) btManager.send({ game: 'system', type: 'OPEN', payload: g.id });
        setShowP2PModal(false);
        setPreviewGameId(null);
        setActiveGame(g.id);
        remember(g.id);
      }),
    []
  );

  // Initialize offline-first Global Planet Rank sync & listen for open-leaderboard requests (e.g. from VictoryOverlay)
  useEffect(() => {
    initGlobalRankSync();
    const onOpenRank = (e: Event) => {
      const detail = (e as CustomEvent<{ gameId?: string | null }>).detail;
      const targetId =
        detail?.gameId && ARCADE_GAMES.some((g) => g.id === detail.gameId)
          ? (detail.gameId as ArcadeGameId)
          : activeGameRef.current;
      setLeaderboardGameId(targetId || null);
      setShowLeaderboardModal(true);
    };
    const onExitToLobby = () => backToLobbyRef.current();
    window.addEventListener('pocketplay:open-rank', onOpenRank);
    window.addEventListener('pocketplay:exit-to-lobby', onExitToLobby);
    return () => {
      window.removeEventListener('pocketplay:open-rank', onOpenRank);
      window.removeEventListener('pocketplay:exit-to-lobby', onExitToLobby);
    };
  }, []);

  const showToast = (msg: string) => {
    setSaveToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setSaveToast(null);
      toastTimerRef.current = null;
    }, 2000);
  };

  const handleSelectGame = (gameId: ArcadeGameId) => {
    if (btManager.status.here.length > 2 && !FOR_FOUR.has(gameId)) return showToast(ar ? 'هاي لاثنين بس. لأربعة: أونو، طرنيب، تركس، مورك، كوبة' : 'Only for two. For four: UNO, Tarneeb, Trix, Mork, Hearts');
    // Mork has a site of its own. Without internet, or linked with a friend, the copy here still opens
    if (gameId === 'mork' && !SOLO && navigator.onLine && !btManager.status.connected) return void window.location.assign('https://almork.github.io/');
    setDemo(false);
    remember(gameId);
    if (isReplaced()) {
      window.location.reload();
      return;
    }
    setActiveGame(gameId);
    if (btManager.status.connected) {
      btManager.send({ game: 'system', type: 'OPEN', payload: gameId });
    }
  };

  /** The phone's own share sheet; a computer copies the link */
  const shareGame = async (id: ArcadeGameId) => {
    const g = ARCADE_GAMES.find((x) => x.id === id)!, url = SOLO ? 'https://almork.github.io' : `https://j11game.github.io/#${id}`;
    const text = ar ? `تعال العب «${g.titleAr}» 🎮 بتشتغل بلا إنترنت بعد أول مرة` : `Come play ${g.titleEn} 🎮 It works offline after the first visit`;
    try {
      if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: ar ? g.titleAr : g.titleEn, text, url });
      await navigator.clipboard.writeText(`${text}\n${url}`);
      showToast(ar ? `انتسخ رابط ${g.titleAr} ✓` : `${g.titleEn} link copied ✓`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') showToast(url);
    }
  };

  openFor.current = handleSelectGame;
  if (import.meta.env.VITE_TEST) Object.assign(window, { __open: handleSelectGame, __link: btManager });

  const handleBackToLobby = () => {
    if (SOLO) return;
    setDemo(false);
    setActiveGame(null);
    remember(null);
    showToast(ar ? 'تم حفظ التقدم تلقائياً' : 'Progress auto-saved');
  };
  backToLobbyRef.current = handleBackToLobby;

  const handleThemeChange = (newTheme: RetroTheme) => {
    setTheme(newTheme);
    localStorage.setItem('retro_arcade_theme', newTheme);
  };

  const handleToggleSound = () => {
    setSoundEnabled(soundFx.toggleSound());
  };

  const handleToggleLang = () => {
    const next = lang === 'en' ? 'ar' : 'en';
    setLang(next);
    localStorage.setItem('retro_arcade_lang', next);
  };

  // On a computer a game gets the whole window; the button takes the bars away too.
  const link = useLink();
  // A stored new version opens by itself: at once on a page nobody has touched, else on the way back to the lobby.
  const free = !showP2PModal && !link.connected && (isUntouched() || (activeGame === null && !showOfflineModal && !showLeaderboardModal && !previewGameId));
  // Or while nobody looks: the games for four keep every move, so they are back as they were.
  const saved = !showP2PModal && !link.connected && (activeGame === null || FOR_FOUR.has(activeGame));
  useEffect(() => {
    if (!updateReady) return;
    const open = () => {
      if (!document.querySelector('input:focus') && (free || (saved && document.hidden))) applyUpdate();
    };
    open();
    document.addEventListener('visibilitychange', open);
    return () => document.removeEventListener('visibilitychange', open);
  }, [updateReady, free, saved]);
  /** The cake shop can be shared by two linked devices, or each has an own one and the richer wins */
  const [versus, setVersus] = useState(false);
  useEffect(() => {
    setVersus(false);
    return btManager.listen('cake_mode', ({ payload }) => setVersus(Boolean(payload)));
  }, [link.connected]);
  const wide = useWide();
  const [full, toggleFull] = useFullScreen(activeGame !== null);
  const theater = activeGame !== null && (wide || full);
  const fills = activeGame !== null && FILLS.has(activeGame);

  const currentGameMeta = ARCADE_GAMES.find((g) => g.id === activeGame);
  const stage = () => (
    <div className={`flex-1 flex flex-col justify-center items-center ${full ? '' : `arcade-mother-board ${theater && fills ? '' : 'rounded-3xl'}`} ${theater ? `min-h-0 overflow-hidden ${fills ? '' : 'p-3'}` : fills ? 'p-1' : 'p-2.5 sm:p-5 overflow-x-auto'}`}>
      <Fit on={theater && !fills}>
      <Safe key={activeGame} game={activeGame}>
      <Suspense
        fallback={
          <div data-wait className="py-20 text-xs text-center arcade-muted font-semibold">
            {ar ? 'جاري التحميل...' : 'Loading...'}
          </div>
        }
      >
        {activeGame === 'stack' && <StackTowerGame lang={lang} />}
        {activeGame === 'game2048' && <Game2048 lang={lang} />}
        {activeGame === 'breakout' && <BreakoutGame lang={lang} />}
        {activeGame === 'sudoku' && <SudokuGame lang={lang} />}
        {activeGame === 'flow' && <FlowConnectGame lang={lang} />}
        {activeGame === 'checkers' && <CheckersGame lang={lang} onOpenP2P={() => setShowP2PModal(true)} />}
        {activeGame === 'connect4' && <Connect4Game lang={lang} onOpenP2P={() => setShowP2PModal(true)} />}
        {activeGame === 'xo' && <TicTacToeGame lang={lang} onOpenP2P={() => setShowP2PModal(true)} />}
        {activeGame === 'solitaire' && <SolitaireGame lang={lang} />}
        {activeGame === 'chess' && <ChessGame lang={lang} onOpenP2P={() => setShowP2PModal(true)} />}
        {activeGame === 'hearts' && <HeartsGame lang={lang} />}
        {activeGame === 'uno' && <UnoGame lang={lang} onOpenP2P={() => setShowP2PModal(true)} />}
        {activeGame === 'tetris' && <TetrisGame lang={lang} />}
        {activeGame === 'plane_shooter' && <PlaneShooterGame lang={lang} />}
        {activeGame === 'memory' && <MemoryGame lang={lang} />}
        {activeGame === 'snake' && <SnakeGame lang={lang} />}
        {activeGame === 'minesweeper' && <MinesweeperGame lang={lang} />}
        {activeGame === 'cake_shop' && <CakeShopGame lang={lang} />}
        {activeGame === 'crowd_rush' && <CrowdRushGame lang={lang} />}
        {activeGame === 'oracle_runes' && <OracleRunesGame lang={lang} />}
        {activeGame === 'basra' && <BasraGame lang={lang} />}
        {activeGame === 'tarneeb' && <TarneebGame lang={lang} />}
        {activeGame === 'mork' && <MorkGame lang={lang} />}
                    {activeGame === 'trix' && <TrixGame lang={lang} />}
                    {activeGame === 'tripeaks' && <TriPeaksGame lang={lang} />}
        {activeGame === 'battleship' && <BattleshipGame lang={lang} onOpenP2P={() => setShowP2PModal(true)} />}
      </Suspense>
      </Safe>
      </Fit>
    </div>
  );

  return (
    <div
      className={`${theater ? 'theater h-dvh overflow-hidden' : 'min-h-dvh'} flex flex-col relative transition-colors duration-200`}
      style={{ color: 'var(--arcade-text)' }}
      dir={ar ? 'rtl' : 'ltr'}
    >
      {!full && (wide || activeGame === null) && <ArcadeHeader
        currentTheme={theme}
        onThemeChange={handleThemeChange}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        lang={lang}
        onToggleLang={handleToggleLang}
        onOpenP2P={() => setShowP2PModal(true)}
        onOpenOfflineShare={() => setShowOfflineModal(true)}
        onOpenLeaderboard={() => {
          setLeaderboardGameId(activeGame);
          setShowLeaderboardModal(true);
        }}
        activeGameTitle={ar ? currentGameMeta?.titleAr : currentGameMeta?.titleEn}
        onBackToLobby={SOLO ? undefined : handleBackToLobby}
      />}

      {link.lost && (
        <div data-lost role="status" className="fixed top-2 left-1/2 -translate-x-1/2 z-[60] w-max max-w-[94%] rounded-2xl px-4 py-2 text-center text-sm font-extrabold text-white shadow-2xl pointer-events-none animate-pulse" style={{ background: '#7c2d12f2', border: '1.5px solid #fdba74' }}>
          {link.lost === 'me' ? (ar ? 'النت ضعيف عندك، عم نرجع نوصّلك… 📶' : 'Your internet is weak, linking again… 📶') : ar ? 'صاحبك انقطع، عم نستناه يرجع… ⏳' : 'Your friend dropped out, waiting for them… ⏳'}
        </div>
      )}
      {saveToast && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold shadow-xl"
          style={{
            backgroundColor: 'var(--arcade-surface)',
            borderColor: 'var(--arcade-primary)',
            color: 'var(--arcade-primary)',
          }}
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saveToast}</span>
        </div>
      )}

      <main className={`flex-1 flex flex-col w-full mx-auto ${theater ? `min-h-0 ${full ? '' : 'p-2'}` : activeGame !== null && !wide ? 'p-1' : 'p-2 sm:p-3 md:p-4 max-w-7xl'}`}>
        {activeGame === null ? (
          <ArcadeLobby
            onSelectGame={handleSelectGame}
            onShareGame={shareGame}
            onPreviewGame={(id) => {
              setPreviewGameId(id);
            }}
            onOpenP2P={() => setShowP2PModal(true)}
            onOpenOfflineShare={() => setShowOfflineModal(true)}
            onOpenLeaderboard={() => {
              setLeaderboardGameId(null);
              setShowLeaderboardModal(true);
            }}
            lang={lang}
          />
        ) : (
          <div className={`flex-1 flex flex-col ${theater ? 'min-h-0 gap-2 relative' : 'space-y-1'}`}>
            {full && (
              <div className="absolute top-3 right-3 z-40 flex gap-2 opacity-60 hover:opacity-100 transition-opacity">
                <button type="button" onClick={handleToggleSound} className="arcade-btn w-10 h-10 rounded-xl flex items-center justify-center" aria-label={ar ? 'الصوت' : 'Sound'}>
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button type="button" onClick={toggleFull} data-full className="arcade-btn w-10 h-10 rounded-xl flex items-center justify-center" aria-label={ar ? 'تصغير' : 'Exit full screen'} title="Esc">
                  <Minimize className="w-4 h-4" />
                </button>
              </div>
            )}
            {!full && <div className={`arcade-panel flex items-center justify-between gap-2 rounded-xl text-xs ${wide ? 'px-3 py-2' : 'pp-slim px-1.5 py-1'}`}>
              <div className="flex items-center gap-2 min-w-0">
                {!SOLO && <button
                  type="button"
                  onClick={handleBackToLobby}
                  className="arcade-btn flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold"
                >
                  {ar ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                  {wide && <span>{t.backToLobby}</span>}
                </button>}
                {wide && !SOLO && <span className="arcade-muted">/</span>}
                <span className="font-extrabold truncate">
                  {ar ? currentGameMeta?.titleAr : currentGameMeta?.titleEn}
                </span>
                {SOLO && <PWAInstallButton lang={lang} solo />}
              </div>

              <div className={`flex items-center ${wide ? 'gap-3' : 'gap-1.5 shrink-0'}`}>
                {!wide && (
                  <button type="button" onClick={handleToggleSound} className="arcade-btn flex items-center px-2.5 py-1 rounded-lg" aria-label={ar ? 'الصوت' : 'Sound'}>
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                )}
                <span className="text-[11px] arcade-accent font-semibold hidden sm:inline">
                  {t.autoSave}
                </span>
                <button
                  type="button"
                  onClick={() => setShowControlsModal(true)}
                  className="arcade-btn flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold"
                >
                  <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--arcade-warn)' }} />
                  <span className="hidden sm:inline">{t.howToPlay}</span>
                </button>
                {wide && (
                  <button type="button" onClick={() => shareGame(activeGame)} data-share className="arcade-btn flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold">
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{ar ? 'شارك اللعبة' : 'Share game'}</span>
                  </button>
                )}
                <button type="button" onClick={() => setShowP2PModal(true)} data-friend className={`${link.connected ? 'arcade-btn-primary' : 'arcade-btn'} flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold`}>
                  <Wifi className="w-3.5 h-3.5" />
                  <span>{ar ? 'أنا وياه' : 'Me & you'}</span>
                </button>
                <button type="button" onClick={toggleFull} data-full aria-label={ar ? 'ملء الشاشة' : 'Full screen'} className="arcade-btn-primary flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold">
                  <Maximize className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{ar ? 'ملء الشاشة' : 'Full screen'}</span>
                </button>
              </div>
            </div>}

            {link.connected && activeGame === 'cake_shop' && (
              <div className="arcade-panel grid grid-cols-2 gap-1 p-1 rounded-xl text-sm font-extrabold shrink-0" data-mode={versus ? 'versus' : 'together'}>
                {[false, true].map((v) => (
                  <button key={String(v)} type="button" className={`py-2 rounded-lg cursor-pointer ${v === versus ? 'arcade-btn-primary' : ''}`} onClick={() => { setVersus(v); btManager.send({ game: 'cake_mode', type: 'SET', payload: v }); }}>
                    {v ? (ar ? '🏁 مين بيربح أكتر' : '🏁 Who earns more') : ar ? '🤝 نفس المحل سوا' : '🤝 One shop together'}
                  </button>
                ))}
              </div>
            )}
            {demo && !link.connected ? (
              <Suspense fallback={null}><Demo key={activeGame} game={activeGame} ar={ar} onPlay={() => setDemo(false)}>{stage}</Demo></Suspense>
            ) : (
              <Duel key={activeGame} game={activeGame} on={link.connected && activeGame in DUELS && (activeGame !== 'cake_shop' || versus)} lang={lang}>{stage}</Duel>
            )}
          </div>
        )}
      </main>

      {showP2PModal && (
        <Suspense fallback={null}>
          <BluetoothConnector
            lang={lang}
            theme={theme}
            isOpen={showP2PModal}
            onClose={() => setShowP2PModal(false)}
            initialCode={pendingInviteCode}
            onConsumeInitialCode={() => setPendingInviteCode(null)}
          />
        </Suspense>
      )}

      {showOfflineModal && (
        <Suspense fallback={null}>
          <OfflineShareModal
            onClose={() => setShowOfflineModal(false)}
            onOpenP2P={() => {
              setShowOfflineModal(false);
              setShowP2PModal(true);
            }}
            lang={lang}
          />
        </Suspense>
      )}

      {showLeaderboardModal && (
        <Suspense fallback={null}>
          <GlobalLeaderboardModal
            lang={lang}
            initialGameId={leaderboardGameId}
            onClose={() => setShowLeaderboardModal(false)}
          />
        </Suspense>
      )}

      {(showControlsModal || previewGameId) && (() => {
        const guideGame = ARCADE_GAMES.find((g) => g.id === (previewGameId || activeGame));
        if (!guideGame) return null;
        const gestures: Record<ArcadeGameId, string[]> = {
          battleship: ['👆 3D', 'R ↻', '8×8 / 10×10'],
          stack: ['👆', 'Space'],
          game2048: ['👆 ↔↕', '◄▲▼►'],
          breakout: ['👆 ↔', '◄ ►'],
          sudoku: ['👆 1–9', '✎'],
          flow: ['👆 ⤳', '●—●'],
          checkers: ['👆 ↗', '2P'],
          connect4: ['👆 ↓', '●●●●'],
          chess: ['👆 ♞', '2P'],
          solitaire: ['👆 ♠♥', 'A→K'],
          hearts: ['👆 ♥', '4P'],
          basra: ['👆', '3+4 = 7', 'J ★'],
          tarneeb: ['👆', '♠♥♦♣', '4P'],
          mork: ['👆', '7 = 20', '4P'],
          trix: ['👆 👑', 'J ⇅', '4P'],
          tripeaks: ['👆', '7 → 6 / 8'],
          tetris: ['◄ ►', '↑ ↻', 'Space ↓'],
          plane_shooter: ['👆 ↔↕', 'Space', 'B 💣'],
          snake: ['◄▲▼►', '👆'],
          minesweeper: ['👆', '⚑'],
          memory: ['👆 2×', '★=★'],
          xo: ['👆 ✕◯', '3×3→6×6'],
          uno: ['👆 +2/+4', '2–4P'],
          crowd_rush: ['👆 ↔', '◄ ►'],
          cake_shop: ['👆 🔥', '👆 🍦', '👆 🍒', '👆 🙂'],
          oracle_runes: ['◄ ►', '↑ / ↓', '👆×2'],
        };
        const closeGuide = () => {
          setShowControlsModal(false);
          setPreviewGameId(null);
        };
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={closeGuide}
            dir={ar ? 'rtl' : 'ltr'}
          >
            <div
              className="arcade-mother-board rounded-3xl p-4 sm:p-5 max-w-md w-full space-y-3.5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-lg font-black shrink-0"
                    style={{
                      backgroundColor: 'var(--arcade-surface-alt)',
                      color: 'var(--arcade-primary)',
                      border: '1px solid var(--arcade-border-strong)',
                    }}
                  >
                    {guideGame.iconGlyph}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black truncate">
                      {ar ? guideGame.titleAr : guideGame.titleEn}
                    </h3>
                    <span className="text-[11px] arcade-muted font-bold">
                      {ar ? guideGame.categoryAr : guideGame.categoryEn}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeGuide}
                  className="arcade-btn w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Real Game Overview */}
              <div
                className="arcade-well rounded-2xl p-3 text-xs leading-relaxed"
                style={{ color: 'var(--arcade-text)' }}
              >
                {ar ? guideGame.descriptionAr : guideGame.descriptionEn}
              </div>

              {/* Exact Controls Section */}
              <div
                className="rounded-2xl p-3 border space-y-2"
                style={{
                  backgroundColor: 'var(--arcade-surface-alt)',
                  borderColor: 'var(--arcade-border-strong)',
                }}
              >
                <div className="flex items-center gap-1.5 text-xs font-black arcade-accent">
                  <Gamepad2 className="w-4 h-4" />
                  <span>{ar ? 'طريقة التحكم' : 'How to Control'}</span>
                </div>
                <p className="text-xs leading-relaxed opacity-95">
                  {ar ? guideGame.controlsInfoAr : guideGame.controlsInfoEn}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap pt-1" dir="ltr">
                  {gestures[guideGame.id].map((g, i) => (
                    <span
                      key={i}
                      className="arcade-well px-2.5 py-1 rounded-lg text-[11px] font-extrabold tracking-wide font-num"
                      style={{ color: 'var(--arcade-primary)' }}
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>

              <button type="button" data-share-guide onClick={() => shareGame(guideGame.id)} className="arcade-btn w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-black cursor-pointer">
                <Share2 className="w-5 h-5 arcade-accent" />
                <span>{ar ? 'شارك هاللعبة' : 'Share this game'}</span>
              </button>
              {/* The bar with the languages is not there on a phone, and this page has no lobby */}
              {SOLO && !wide && (
                <button type="button" data-lang onClick={handleToggleLang} className="arcade-btn w-full py-3 rounded-2xl text-sm font-black cursor-pointer">{ar ? 'English' : 'عربي'}</button>
              )}
              {!link.connected && (
                <button
                  type="button"
                  data-show
                  onClick={() => {
                    closeGuide();
                    remember(guideGame.id);
                    setActiveGame(guideGame.id);
                    setDemo(true);
                  }}
                  className="arcade-btn w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-black cursor-pointer"
                >
                  <Hand className="w-5 h-5 arcade-accent" />
                  <span>{ar ? 'فرجيني كيف بتنلعب' : 'Show me how to play'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const target = previewGameId;
                  closeGuide();
                  if (target) handleSelectGame(target);
                }}
                className="arcade-btn-primary w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-black active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {previewGameId
                    ? ar
                      ? 'العب الآن'
                      : 'Play Now'
                    : ar
                      ? 'متابعة اللعب'
                      : 'Resume Game'}
                </span>
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
