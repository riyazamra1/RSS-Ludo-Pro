/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Trophy,
  Users,
  Bot,
  Gamepad2,
  Wallet,
  Settings,
  History,
  ArrowLeft,
  Play,
  Volume2,
  VolumeX,
  ChevronRight,
  Copy,
  Flame,
  Clock,
  Timer,
  Sparkles,
  Palette,
  Shield,
  Crown,
} from 'lucide-react';
import {
  LudoGameState,
  RssAccountProfile,
  WalletSnapshot,
  LeaderboardEntry,
  MatchHistoryRecord,
  ServerGameConfig,
  MatchTier,
  AiDifficulty,
} from './shared/types';
import { COLOR_META } from './shared/boardCoords';
import { ThreeLudoBoard } from './components/ThreeLudoBoard';

type Screen =
  | 'home'
  | 'quick_match_setup'
  | 'matchmaking'
  | 'private_menu'
  | 'private_room'
  | 'ai_setup'
  | 'offline_setup'
  | 'game'
  | 'leaderboard'
  | 'history'
  | 'wallet'
  | 'customization'
  | 'settings';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [profile, setProfile] = useState<RssAccountProfile | null>(null);
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [serverConfig, setServerConfig] = useState<ServerGameConfig | null>(null);
  const [gameState, setGameState] = useState<LudoGameState | null>(null);

  // Customizations (matching screenshots style)
  const [boardTheme, setBoardTheme] = useState<'classic' | 'royal' | 'neon' | 'candy'>('classic');
  const [diceStyle, setDiceStyle] = useState<'classic' | 'football' | 'star' | 'purple'>('classic');
  const [tokenStyle, setTokenStyle] = useState<'pawn' | 'pin' | 'football' | 'star'>('pawn');

  // Match setup configs
  const [quickPlayerCount, setQuickPlayerCount] = useState<2 | 3 | 4>(4);
  const [quickTier, setQuickTier] = useState<MatchTier>('free');
  const [quickEntryFee, setQuickEntryFee] = useState<number>(0);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);

  // UI state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRecord[]>([]);
  const [transferRecipient, setTransferRecipient] = useState<string>('');
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [transferStatus, setTransferStatus] = useState<string | null>(null);

  // Turn Timer state (30 seconds limit)
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [reactions, setReactions] = useState<Array<{ id: string; emoji: string; sender: string; x: number; y: number }>>([]);

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (screen !== 'game' || !gameState || gameState.status !== 'in_progress') return;

    setTimeLeft(30);
    const timerInterval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerInterval);
          rollDice();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerInterval);
  }, [gameState?.currentTurnIndex, gameState?.status, screen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setScreen('game');
    }

    const initTelegramAuth = async () => {
      let tgUser = null;
      try {
        const tg = (window as any).Telegram?.WebApp;
        if (tg && tg.initDataUnsafe?.user) {
          tgUser = tg.initDataUnsafe.user;
          tg.expand?.();
        }
      } catch (e) {
        console.log('Telegram WebApp environment not detected.');
      }

      try {
        const res = await fetch('/api/auth/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            initData: (window as any).Telegram?.WebApp?.initData || '',
            user: tgUser || { id: '999888777', username: 'RazeenPlayer', first_name: 'Razeen' },
          }),
        });
        const data = await res.json();
        if (data.success) {
          setProfile(data.profile);
          setWallet(data.wallet);
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
      }
    };

    const fetchConfig = async () => {
      try {
        const res = await fetch('/api/config');
        const cfg = await res.json();
        setServerConfig(cfg);
      } catch (err) {
        console.error('Failed to load server config:', err);
      }
    };

    initTelegramAuth();
    fetchConfig();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'MATCH_STARTED' || msg.type === 'MATCH_STATE_UPDATED' || msg.type === 'ROOM_UPDATED') {
          setGameState(msg.payload);
          if (screen !== 'game') {
            setScreen('game');
          }
        } else if (msg.type === 'MATCHMAKING_QUEUED') {
          setScreen('matchmaking');
        } else if (msg.type === 'PRIVATE_ROOM_CREATED') {
          setActiveRoomCode(msg.payload.roomCode);
          setGameState(msg.payload.gameState);
          setScreen('private_room');
        } else if (msg.type === 'ERROR') {
          alert(msg.payload.message);
        }
      } catch (e) {
        console.error('WS parse error:', e);
      }
    };

    return () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    if (screen === 'leaderboard') {
      fetch('/api/leaderboard')
        .then((r) => r.json())
        .then((data) => setLeaderboard(data))
        .catch(console.error);
    }
    if (screen === 'history' && profile) {
      fetch(`/api/history/${profile.accountId}`)
        .then((r) => r.json())
        .then((data) => setMatchHistory(data))
        .catch(console.error);
    }
    if (screen === 'wallet' && profile) {
      fetch(`/api/wallet/${profile.accountId}`)
        .then((r) => r.json())
        .then((data) => setWallet(data))
        .catch(console.error);
    }
  }, [screen, profile]);

  const playSound = (type: 'roll' | 'move' | 'capture' | 'win') => {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'roll') {
        osc.frequency.setValueAtTime(320, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'move') {
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(587.33, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.18);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      } else if (type === 'win') {
        osc.type = 'triangle';
        const now = ctx.currentTime;
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.15);
        osc.frequency.setValueAtTime(783.99, now + 0.3);
        osc.frequency.setValueAtTime(1046.5, now + 0.45);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.8);
        osc.start();
        osc.stop(now + 0.8);
      }
    } catch (e) {
      // AudioContext blocked
    }
  };

  const handleEmojiReaction = (emoji: string) => {
    const newReaction = {
      id: Math.random().toString(36).slice(2, 9),
      emoji,
      sender: profile?.username || 'Player',
      x: Math.random() * 80 + 10,
      y: Math.random() * 60 + 20,
    };
    setReactions((prev) => [...prev, newReaction]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== newReaction.id));
    }, 2500);
  };

  const startQuickMatch = () => {
    if (!profile || !wsRef.current) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'JOIN_MATCHMAKING',
        payload: {
          accountId: profile.accountId,
          username: profile.username,
          avatarSeed: profile.avatarSeed,
          playerCount: quickPlayerCount,
          tier: quickTier,
          entryFee: quickEntryFee,
        },
      })
    );
  };

  const cancelMatchmaking = () => {
    if (wsRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'CANCEL_MATCHMAKING' }));
    }
    setScreen('home');
  };

  const createPrivateRoom = () => {
    if (!profile || !wsRef.current) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'CREATE_PRIVATE_ROOM',
        payload: {
          accountId: profile.accountId,
          username: profile.username,
          avatarSeed: profile.avatarSeed,
          playerCount: quickPlayerCount,
          tier: quickTier,
          entryFee: quickEntryFee,
        },
      })
    );
  };

  const joinPrivateRoom = () => {
    if (!profile || !wsRef.current || !roomCodeInput.trim()) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'JOIN_PRIVATE_ROOM',
        payload: {
          roomCode: roomCodeInput.trim().toUpperCase(),
          accountId: profile.accountId,
          username: profile.username,
          avatarSeed: profile.avatarSeed,
        },
      })
    );
    setActiveRoomCode(roomCodeInput.trim().toUpperCase());
    setScreen('private_room');
  };

  const startAiMatch = () => {
    if (!profile || !wsRef.current) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'START_AI_MATCH',
        payload: {
          accountId: profile.accountId,
          username: profile.username,
          avatarSeed: profile.avatarSeed,
          playerCount: quickPlayerCount,
          aiDifficulty,
          tier: quickTier,
        },
      })
    );
  };

  const startOfflineMatch = () => {
    import('./shared/ludoEngine').then(({ createMatchState }) => {
      const offlineState = createMatchState({
        matchId: 'offline_' + Math.random().toString(36).slice(2, 9),
        mode: 'offline_local',
        tier: 'free',
        entryFeeRsc: 0,
        players: [
          { id: 'p1', username: profile?.username || 'Player 1', avatarSeed: 'p1' },
          { id: 'p2', username: 'Player 2', avatarSeed: 'p2' },
          ...(quickPlayerCount >= 3 ? [{ id: 'p3', username: 'Player 3', avatarSeed: 'p3' }] : []),
          ...(quickPlayerCount === 4 ? [{ id: 'p4', username: 'Player 4', avatarSeed: 'p4' }] : []),
        ],
      });
      setGameState(offlineState);
      setScreen('game');
    });
  };

  const rollDice = () => {
    if (!gameState || !profile) return;
    if (gameState.isOffline) {
      playSound('roll');
      setIsRolling(true);
      setTimeout(() => {
        setIsRolling(false);
        import('./shared/ludoEngine').then(({ applyDiceRoll }) => {
          const dice = Math.floor(Math.random() * 6) + 1;
          const { state } = applyDiceRoll(gameState, gameState.players[gameState.currentTurnIndex].id, dice);
          setGameState({ ...state });
        });
      }, 400);
      return;
    }

    if (wsRef.current) {
      playSound('roll');
      setIsRolling(true);
      setTimeout(() => setIsRolling(false), 400);
      wsRef.current.send(
        JSON.stringify({
          type: 'ROLL_DICE',
          payload: { matchId: gameState.matchId, accountId: profile.accountId },
        })
      );
    }
  };

  const moveToken = (tokenId: number) => {
    if (!gameState || !profile) return;
    if (gameState.isOffline) {
      playSound('move');
      import('./shared/ludoEngine').then(({ applyTokenMove }) => {
        const activeId = gameState.players[gameState.currentTurnIndex].id;
        const { state, matchCompleted } = applyTokenMove(gameState, activeId, tokenId);
        if (matchCompleted) playSound('win');
        setGameState({ ...state });
      });
      return;
    }

    if (wsRef.current) {
      playSound('move');
      wsRef.current.send(
        JSON.stringify({
          type: 'MOVE_TOKEN',
          payload: { matchId: gameState.matchId, accountId: profile.accountId, tokenId },
        })
      );
    }
  };

  const transferRsc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !transferRecipient || !transferAmount) return;
    try {
      const res = await fetch('/api/wallet/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderAccountId: profile.accountId,
          recipientUsername: transferRecipient.trim(),
          amountRsc: Number(transferAmount),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setWallet(data.senderWallet);
        setTransferStatus(`Successfully transferred ${transferAmount} RSC to @${transferRecipient}!`);
        setTransferRecipient('');
        setTransferAmount('');
      } else {
        setTransferStatus(data.error || 'Transfer failed.');
      }
    } catch (err: any) {
      setTransferStatus(err.message || 'Transfer error.');
    }
  };

  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex flex-col font-sans select-none overflow-x-hidden relative">
      {/* Vibrant Royal Blue Background Gradients */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-blue-600/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-[500px] h-[500px] bg-amber-500/15 rounded-full blur-[140px] pointer-events-none" />

      {/* Top Navigation Bar */}
      <header className="flex items-center justify-between px-6 py-4 bg-[#0A1124]/90 backdrop-blur-2xl border-b border-blue-500/20 sticky top-0 z-50 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-red-600 via-amber-500 to-blue-600 flex items-center justify-center shadow-lg shadow-amber-500/30 text-white font-extrabold text-2xl border border-white/20">
            🎲
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-white flex items-center gap-2 font-display">
              RSS LUDO BUZZ
              <span className="text-[10px] bg-amber-500/25 text-amber-300 font-bold px-2.5 py-0.5 rounded-full border border-amber-500/40">
                Telegram Games Hub
              </span>
            </h1>
            <p className="text-xs text-blue-300/80">Razeen Secure Solution (RSS)</p>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-200">
          <button onClick={() => setScreen('home')} className="hover:text-amber-400 transition-colors">
            Lobby
          </button>
          <button onClick={() => setScreen('customization')} className="hover:text-amber-400 transition-colors flex items-center gap-1.5">
            <Palette className="w-4 h-4 text-amber-400" /> Themes & Dice
          </button>
          <button onClick={() => setScreen('leaderboard')} className="hover:text-amber-400 transition-colors">
            Leaderboard
          </button>
          <button onClick={() => setScreen('history')} className="hover:text-amber-400 transition-colors">
            Match History
          </button>
          <button onClick={() => setScreen('settings')} className="hover:text-amber-400 transition-colors">
            Settings
          </button>
        </nav>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setScreen('wallet')}
            className="flex items-center gap-2 bg-gradient-to-r from-amber-500/20 to-amber-600/15 hover:from-amber-500/30 border border-amber-500/40 px-4 py-2.5 rounded-2xl transition-all shadow-lg cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-black font-mono-num text-amber-300">
              {wallet ? wallet.availableRsc.toLocaleString() : '2,500'} RSC
            </span>
          </button>

          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2.5 rounded-2xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2.5 pl-3 border-l border-slate-800">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white font-bold text-xs shadow-lg border border-white/20">
              {profile ? profile.username.slice(0, 2).toUpperCase() : 'RZ'}
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-extrabold leading-none text-white">
                {profile ? profile.username : 'RazeenPlayer'}
              </div>
              <div className="text-[10px] text-emerald-400 mt-1 font-bold">● RSS Verified</div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center p-6 max-w-7xl mx-auto w-full z-10">
        {screen === 'home' && (
          <div className="w-full max-w-5xl flex flex-col items-center text-center animate-fade-in py-6">
            {/* Vibrant 3D Dashboard Hero Card */}
            <div className="relative w-full rounded-3xl bg-gradient-to-br from-blue-600/30 via-indigo-600/20 to-amber-500/20 border-2 border-blue-400/30 p-8 sm:p-12 mb-10 overflow-hidden shadow-[0_0_50px_rgba(37,99,235,0.2)] backdrop-blur-2xl">
              <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="relative z-10 flex flex-col items-center">
                <span className="px-4 py-1.5 rounded-full bg-amber-500/25 border border-amber-500/50 text-amber-300 font-bold text-xs mb-4 flex items-center gap-1.5 shadow-md">
                  <Crown className="w-4 h-4 text-amber-400" /> Official Ludo Buzz & Telegram Hub Edition
                </span>
                <h2 className="text-5xl sm:text-7xl font-black tracking-tight mb-4 text-white font-display drop-shadow-md">
                  LUDO <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-300">BUZZ</span>
                </h2>
                <p className="text-sm sm:text-base text-blue-100/90 max-w-2xl mb-8 leading-relaxed font-medium">
                  Experience the ultimate 3D Ludo game with custom themes, avatar frames, tournament prizes in RSS COIN, and live mini-games!
                </p>

                {/* 3D Colorful Action Cards (Online, Local, VS Computer matching screenshots) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 w-full max-w-3xl mb-8">
                  {/* Online Match */}
                  <button
                    onClick={() => {
                      setQuickTier('competitive');
                      setQuickEntryFee(50);
                      setScreen('quick_match_setup');
                    }}
                    className="group relative bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 border-2 border-emerald-300/40 p-6 rounded-3xl shadow-[0_15px_30px_rgba(16,185,129,0.3)] transition-all duration-300 transform hover:-translate-y-1.5 cursor-pointer flex flex-col items-center text-center"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-3xl mb-3 shadow-inner group-hover:scale-110 transition-transform">
                      🌍
                    </div>
                    <h3 className="text-2xl font-black text-white font-display mb-1">Online</h3>
                    <p className="text-xs text-emerald-100 font-medium">Global Matchmaking & Rewards</p>
                  </button>

                  {/* Local Match */}
                  <button
                    onClick={() => setScreen('offline_setup')}
                    className="group relative bg-gradient-to-b from-rose-500 to-rose-700 hover:from-rose-400 hover:to-rose-600 border-2 border-rose-300/40 p-6 rounded-3xl shadow-[0_15px_30px_rgba(244,63,94,0.3)] transition-all duration-300 transform hover:-translate-y-1.5 cursor-pointer flex flex-col items-center text-center"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-3xl mb-3 shadow-inner group-hover:scale-110 transition-transform">
                      📶
                    </div>
                    <h3 className="text-2xl font-black text-white font-display mb-1">Local</h3>
                    <p className="text-xs text-rose-100 font-medium">Pass & Play on One Device</p>
                  </button>

                  {/* VS Computer */}
                  <button
                    onClick={() => setScreen('ai_setup')}
                    className="group relative bg-gradient-to-b from-amber-500 to-amber-700 hover:from-amber-400 hover:to-amber-600 border-2 border-amber-300/40 p-6 rounded-3xl shadow-[0_15px_30px_rgba(245,158,11,0.3)] transition-all duration-300 transform hover:-translate-y-1.5 cursor-pointer flex flex-col items-center text-center"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-3xl mb-3 shadow-inner group-hover:scale-110 transition-transform">
                      🤖
                    </div>
                    <h3 className="text-2xl font-black text-white font-display mb-1">VS Computer</h3>
                    <p className="text-xs text-amber-100 font-medium">Practice vs Smart AI Bots</p>
                  </button>
                </div>

                {/* Mini Games Strip (Matching Ludo Buzz screenshot) */}
                <div className="w-full max-w-4xl bg-slate-900/90 border border-blue-500/30 p-5 rounded-3xl shadow-xl">
                  <div className="text-xs font-extrabold uppercase tracking-widest text-amber-400 mb-3 text-left flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> MINI GAMES HUB
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    {['Tic Tac Toe', 'Pull The Pin', '16 Beads', 'Water Sorting', 'Tile Connect', '3 Tile'].map((game, idx) => (
                      <button
                        key={idx}
                        onClick={() => alert(`Launching ${game} mini-game inside RSS Telegram Games Hub!`)}
                        className="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-amber-400/60 flex flex-col items-center text-center transition-all hover:scale-105 cursor-pointer shadow-md"
                      >
                        <span className="text-2xl mb-1.5">🎮</span>
                        <span className="text-[11px] font-bold text-slate-200">{game}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quick Match Setup Screen */}
        {screen === 'quick_match_setup' && (
          <div className="w-full max-w-md bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-black mb-2 font-display text-white">Online Quick Match</h3>
            <p className="text-xs text-slate-400 mb-6">Configure match settings before entering the matchmaking queue.</p>

            <div className="space-y-6 mb-8">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">Player Count</label>
                <div className="grid grid-cols-3 gap-3">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      onClick={() => setQuickPlayerCount(count as any)}
                      className={`py-3 rounded-2xl font-bold text-sm border transition-all ${
                        quickPlayerCount === count ? 'bg-amber-500 text-white border-amber-500 shadow-lg' : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {count} Players
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">Match Tier & Entry Fee</label>
                <div className="space-y-2.5">
                  {[
                    { tier: 'free', label: 'Free Casual Match', fee: 0 },
                    { tier: 'competitive', label: 'Bronze Arena (50 RSC)', fee: 50 },
                    { tier: 'competitive', label: 'Silver Grand Prix (200 RSC)', fee: 200 },
                  ].map((t, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setQuickTier(t.tier as any);
                        setQuickEntryFee(t.fee);
                      }}
                      className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all ${
                        quickTier === t.tier && quickEntryFee === t.fee ? 'bg-amber-500/15 border-amber-500 text-amber-300 font-bold' : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span className="font-mono-num text-xs">{t.fee} RSC</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button onClick={startQuickMatch} className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 text-white font-bold text-sm shadow-xl cursor-pointer">
              Join Matchmaking Queue
            </button>
          </div>
        )}

        {screen === 'matchmaking' && (
          <div className="w-full max-w-md bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl text-center">
            <div className="relative w-28 h-28 mx-auto mb-6 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-amber-500/20 animate-ping" />
              <div className="absolute inset-2 rounded-full border-4 border-t-amber-500 border-r-transparent border-b-transparent border-l-transparent animate-spin" />
              <span className="text-4xl">🎲</span>
            </div>
            <h3 className="text-2xl font-bold mb-2 font-display text-white">Finding Opponents...</h3>
            <p className="text-xs text-slate-400 mb-8">Searching for {quickPlayerCount} players in the queue.</p>
            <button onClick={cancelMatchmaking} className="px-6 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer">
              Cancel Matchmaking
            </button>
          </div>
        )}

        {screen === 'ai_setup' && (
          <div className="w-full max-w-md bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-black mb-2 font-display text-white">Play Against AI</h3>
            <p className="text-xs text-slate-400 mb-6">Choose AI difficulty and player count.</p>

            <div className="space-y-6 mb-8">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">Total Players</label>
                <div className="grid grid-cols-3 gap-3">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      onClick={() => setQuickPlayerCount(count as any)}
                      className={`py-3 rounded-2xl font-bold text-sm border ${
                        quickPlayerCount === count ? 'bg-amber-500 text-white border-amber-500 shadow-lg' : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {count}P Total
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">AI Difficulty</label>
                <div className="grid grid-cols-3 gap-3">
                  {(['easy', 'medium', 'hard'] as AiDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      onClick={() => setAiDifficulty(diff)}
                      className={`py-3 rounded-2xl font-bold text-xs uppercase tracking-wider border ${
                        aiDifficulty === diff ? 'bg-amber-500 text-white border-amber-500 shadow-lg' : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button onClick={startAiMatch} className="w-full py-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-xl cursor-pointer flex items-center justify-center gap-2">
              <Bot className="w-4 h-4" /> Start AI Match
            </button>
          </div>
        )}

        {screen === 'offline_setup' && (
          <div className="w-full max-w-md bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-black mb-2 font-display text-white">Offline Local Multiplayer</h3>
            <p className="text-xs text-slate-400 mb-6">Pass-and-play local match on one device.</p>

            <div className="space-y-6 mb-8">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">Player Count</label>
                <div className="grid grid-cols-3 gap-3">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      onClick={() => setQuickPlayerCount(count as any)}
                      className={`py-3 rounded-2xl font-bold text-sm border ${
                        quickPlayerCount === count ? 'bg-purple-600 text-white border-purple-600 shadow-lg' : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      {count} Players
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button onClick={startOfflineMatch} className="w-full py-4 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm shadow-xl cursor-pointer flex items-center justify-center gap-2">
              <Gamepad2 className="w-4 h-4" /> Start Local Pass & Play
            </button>
          </div>
        )}

        {/* Customization Screen (Themes, Dice, Tokens matching screenshots) */}
        {screen === 'customization' && (
          <div className="w-full max-w-3xl bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-3xl font-black mb-2 font-display text-white flex items-center gap-3">
              <Palette className="w-8 h-8 text-amber-400" /> Themes, Dice & Token Customizer
            </h3>
            <p className="text-xs text-slate-400 mb-8">Personalize your Ludo Buzz match experience with custom assets.</p>

            <div className="space-y-8">
              {/* Board Theme */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-400 mb-3">Board Theme</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { id: 'classic', label: 'Classic Wood', desc: 'Traditional Felt' },
                    { id: 'royal', label: 'Royal Gold', desc: 'Luxury Accents' },
                    { id: 'neon', label: 'Cyber Neon', desc: 'Glowing Dark Mode' },
                    { id: 'candy', label: 'Candy Land', desc: 'Vibrant Pastel' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setBoardTheme(t.id as any)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        boardTheme === t.id ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/10' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="text-sm font-bold text-white mb-1">{t.label}</div>
                      <div className="text-[10px] text-slate-400">{t.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dice Style */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-400 mb-3">Custom Dice Style</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { id: 'classic', label: 'Classic White' },
                    { id: 'football', label: 'Football Dice' },
                    { id: 'star', label: 'Golden Star' },
                    { id: 'purple', label: 'Purple Glow' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setDiceStyle(d.id as any)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        diceStyle === d.id ? 'bg-amber-500/20 border-amber-400 shadow-lg' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="text-sm font-bold text-white">{d.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Token Piece */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-400 mb-3">Token Piece Style</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { id: 'pawn', label: 'Classic Pawns' },
                    { id: 'pin', label: 'Map Pins' },
                    { id: 'football', label: 'Footballs' },
                    { id: 'star', label: 'Star Tokens' },
                  ].map((tp) => (
                    <button
                      key={tp.id}
                      onClick={() => setTokenStyle(tp.id as any)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        tokenStyle === tp.id ? 'bg-amber-500/20 border-amber-400 shadow-lg' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="text-sm font-bold text-white">{tp.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button onClick={() => setScreen('home')} className="mt-8 w-full py-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-xl cursor-pointer">
              Save Customizations & Return
            </button>
          </div>
        )}

        {/* Active Game Screen with 3D Board, Turn Timer & Move History */}
        {screen === 'game' && gameState && (
          <div className="w-full max-w-7xl flex flex-col items-center animate-fade-in py-2">
            {/* Header HUD with Turn Timer Countdown */}
            <div className="w-full flex items-center justify-between bg-slate-900 border border-blue-500/30 px-6 py-3.5 rounded-2xl mb-4 shadow-xl">
              <div className="flex items-center gap-3">
                <button onClick={() => setScreen('home')} className="p-2.5 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {gameState.mode.replace('_', ' ')} · {gameState.tier.toUpperCase()}
                  </div>
                  <div className="text-sm font-extrabold text-white">
                    Prize Pool: <span className="text-amber-400 font-mono-num">{gameState.rewardPoolRsc} RSC</span>
                  </div>
                </div>
              </div>

              {/* Turn Banner & Turn Timer Countdown (30s) */}
              <div className="flex items-center gap-4 px-5 py-2 rounded-xl bg-slate-950 border border-slate-800 shadow-inner">
                <div className="flex items-center gap-2.5">
                  <span className="w-3.5 h-3.5 rounded-full shadow-md" style={{ backgroundColor: COLOR_META[gameState.players[gameState.currentTurnIndex].color].hex }} />
                  <span className="text-xs font-bold text-white">
                    Turn: {gameState.players[gameState.currentTurnIndex].username}
                  </span>
                </div>
                <div className="h-4 w-[1px] bg-slate-800" />
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400">
                  <Timer className="w-4 h-4 animate-pulse" />
                  <span>{timeLeft}s</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={rollDice}
                  disabled={gameState.phase !== 'waiting_roll' || gameState.players[gameState.currentTurnIndex].isAi}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
                    gameState.phase === 'waiting_roll' && !gameState.players[gameState.currentTurnIndex].isAi
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 text-white shadow-lg cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span className={isRolling ? 'animate-spin' : ''}>🎲</span> Roll Dice
                </button>
              </div>
            </div>

            {/* Main Game Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 w-full items-start">
              {/* Three.js 3D Board with Reactions */}
              <div className="lg:col-span-3 w-full">
                <ThreeLudoBoard
                  gameState={gameState}
                  onTokenClick={moveToken}
                  isRolling={isRolling}
                  currentDice={gameState.currentDice}
                  onEmojiReaction={handleEmojiReaction}
                  reactions={reactions}
                />
              </div>

              {/* Right Sidebar: Dice & Move History */}
              <div className="flex flex-col gap-6 w-full">
                <div className="bg-slate-900 border border-blue-500/30 p-5 rounded-3xl shadow-xl text-center">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">3D Dice Roller</div>
                  <div className={`relative w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-slate-800 to-slate-950 rounded-2xl border border-slate-700 flex items-center justify-center text-3xl font-black text-amber-400 shadow-inner ${isRolling ? 'animate-spin' : ''}`}>
                    {gameState.currentDice !== null ? gameState.currentDice : '⚄'}
                  </div>
                  <div className="text-xs font-medium text-slate-300 min-h-[32px] mb-3 bg-slate-950 p-2.5 rounded-xl border border-slate-800">{gameState.lastEventMessage}</div>
                  <button
                    onClick={rollDice}
                    disabled={gameState.phase !== 'waiting_roll' || gameState.players[gameState.currentTurnIndex].isAi}
                    className={`w-full py-3 rounded-xl font-bold text-xs shadow-lg transition-all ${
                      gameState.phase === 'waiting_roll' && !gameState.players[gameState.currentTurnIndex].isAi
                        ? 'bg-amber-500 hover:bg-amber-600 text-white cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Roll Dice
                  </button>
                </div>

                <div className="bg-slate-900 border border-blue-500/30 p-5 rounded-3xl shadow-xl flex flex-col h-[280px]">
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400" /> Move History Log
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">({gameState.moveHistory.length})</span>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
                    {gameState.moveHistory.length === 0 ? (
                      <div className="text-slate-500 text-center py-8">No moves recorded yet.</div>
                    ) : (
                      gameState.moveHistory.slice(-15).reverse().map((m, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLOR_META[m.color].hex }} />
                            <span className="font-bold text-slate-200">{m.color.toUpperCase()}</span>
                            <span className="text-slate-400">rolled {m.diceValue}</span>
                          </div>
                          {m.tokenId !== null && <span className="text-[10px] text-amber-400 font-mono">Token #{m.tokenId + 1}</span>}
                          {m.forfeitedThreeSixes && <span className="text-[10px] text-red-400 font-bold">3x6 Forfeit</span>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Victory Modal */}
            {gameState.status === 'completed' && (
              <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fade-in">
                <div className="bg-slate-900 border border-slate-800 max-w-md w-full p-8 rounded-3xl shadow-2xl text-center">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center mx-auto mb-5 text-4xl shadow-xl shadow-amber-500/30">
                    🏆
                  </div>
                  <h3 className="text-3xl font-black mb-2 text-white font-display">Victory!</h3>
                  <p className="text-xs text-slate-300 mb-6">Winner: {gameState.players.find((p) => p.id === gameState.winnerId)?.username}</p>

                  <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 mb-8 shadow-inner">
                    <div className="text-xs text-amber-400 uppercase tracking-widest font-extrabold mb-1">Verified RSC Reward</div>
                    <div className="text-3xl font-black text-amber-400 font-mono-num">+{gameState.rewardPoolRsc} RSC</div>
                  </div>

                  <button onClick={() => setScreen('home')} className="w-full py-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-xl cursor-pointer">
                    Return to Lobby
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Leaderboard Screen */}
        {screen === 'leaderboard' && (
          <div className="w-full max-w-3xl bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-bold mb-6 font-display text-white">Global Leaderboard</h3>
            <div className="space-y-3">
              {leaderboard.map((entry) => (
                <div key={entry.accountId} className="flex items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="flex items-center gap-4">
                    <div className="w-8 h-8 rounded-xl font-extrabold text-xs flex items-center justify-center bg-amber-500 text-white">#{entry.rank}</div>
                    <div>
                      <div className="text-sm font-bold text-white">{entry.username}</div>
                      <div className="text-xs text-slate-400">Wins: {entry.wins} · Win Rate: {entry.winRate}%</div>
                    </div>
                  </div>
                  <div className="text-sm font-bold font-mono-num text-amber-400">{entry.totalRscEarned} RSC</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Match History Screen */}
        {screen === 'history' && (
          <div className="w-full max-w-3xl bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-bold mb-6 font-display text-white">Match History</h3>
            <div className="space-y-3">
              {matchHistory.map((m) => (
                <div key={m.matchId} className="flex items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800">
                  <div>
                    <div className="text-xs font-bold text-white uppercase">{m.mode} · {m.tier}</div>
                    <div className="text-[11px] text-slate-400">Placement: #{m.placement}</div>
                  </div>
                  <div className="text-sm font-bold font-mono-num text-emerald-400">+{m.payoutRsc} RSC</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RSS COIN Wallet Screen */}
        {screen === 'wallet' && (
          <div className="w-full max-w-md bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-bold mb-6 font-display text-white">RSS COIN Wallet</h3>
            <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 mb-6 text-center">
              <div className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-1">Balance</div>
              <div className="text-4xl font-black font-mono-num text-amber-400">{wallet ? wallet.availableRsc.toLocaleString() : '2,500'} RSC</div>
            </div>
            <form onSubmit={transferRsc} className="space-y-4">
              <input type="text" placeholder="Recipient Username" value={transferRecipient} onChange={(e) => setTransferRecipient(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 text-sm text-white" />
              <input type="number" placeholder="Amount (RSC)" value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 text-sm text-white" />
              <button type="submit" className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs cursor-pointer">Send RSC</button>
            </form>
          </div>
        )}

        {/* Settings Screen */}
        {screen === 'settings' && (
          <div className="w-full max-w-md bg-slate-900 border border-blue-500/30 p-8 rounded-3xl shadow-2xl">
            <button onClick={() => setScreen('home')} className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Lobby
            </button>
            <h3 className="text-2xl font-bold mb-6 font-display text-white">Settings</h3>
            <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800">
              <span className="text-sm font-bold text-white">Sound Effects</span>
              <button onClick={() => setSoundEnabled(!soundEnabled)} className={`w-12 h-6 rounded-full p-1 ${soundEnabled ? 'bg-amber-500' : 'bg-slate-800'}`}>
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${soundEnabled ? 'translate-x-6' : 'translate-x-0'}`} />
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="py-5 text-center text-xs text-slate-400 border-t border-blue-500/20 bg-[#0A1124]">
        Razeen Secure Solution (RSS) · Official Telegram Games Hub (@RSSGamesHubBot)
      </footer>
    </div>
  );
}
