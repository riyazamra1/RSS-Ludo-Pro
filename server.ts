import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import dotenv from 'dotenv';
import {
  ServerGameConfig,
  LudoGameState,
  WalletSnapshot,
  RssAccountProfile,
  MatchHistoryRecord,
  LeaderboardEntry,
  PlayerColor,
  GameMode,
  MatchTier,
  AiDifficulty,
} from './src/shared/types';
import {
  createMatchState,
  applyDiceRoll,
  applyTokenMove,
  DEFAULT_LUDO_RULES,
} from './src/shared/ludoEngine';
import { chooseAiMove } from './src/shared/ludoAi';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const server = createServer(app);
const wss = new WebSocketServer({ server });

export const DEFAULT_SERVER_CONFIG: ServerGameConfig = {
  gameAvailable: true,
  maintenanceMode: false,
  maintenanceMessage: 'RSS LUDO is undergoing scheduled maintenance. Please check back shortly.',
  allowedPlayerCounts: [2, 3, 4],
  matchmakingTimeoutSeconds: 30,
  defaultAiDifficulty: 'medium',
  freeModeEnabled: true,
  competitiveModeEnabled: true,
  p2pTransfersEnabled: true,
  matchTiers: [
    { id: 'tier_free', label: 'Free Casual Match', tier: 'free', entryFeeRsc: 0, enabled: true },
    { id: 'tier_bronze', label: 'Bronze Arena (50 RSC)', tier: 'competitive', entryFeeRsc: 50, enabled: true },
    { id: 'tier_silver', label: 'Silver Grand Prix (200 RSC)', tier: 'competitive', entryFeeRsc: 200, enabled: true },
    { id: 'tier_gold', label: 'Gold Champions Cup (500 RSC)', tier: 'competitive', entryFeeRsc: 500, enabled: true },
  ],
  rules: DEFAULT_LUDO_RULES,
  rewardAllocation: [
    { playerCount: 2, payoutPercentages: [100] },
    { playerCount: 3, payoutPercentages: [70, 30] },
    { playerCount: 4, payoutPercentages: [60, 25, 15] },
  ],
  leaderboardEnabled: true,
  updatedAt: new Date().toISOString(),
};

export const serverConfig: ServerGameConfig = { ...DEFAULT_SERVER_CONFIG };

export const profilesDb = new Map<string, RssAccountProfile>();
export const walletsDb = new Map<string, WalletSnapshot>();
export const matchesDb = new Map<string, LudoGameState>();
export const matchHistoryDb = new Map<string, MatchHistoryRecord[]>(); // accountId -> history
export const privateRoomsDb = new Map<string, { roomCode: string; matchId: string; hostId: string; config: any; players: any[] }>();

// Seed default demo profile & wallet for preview testing
const DEMO_ACCOUNT_ID = 'rss_acc_demo_01';
profilesDb.set(DEMO_ACCOUNT_ID, {
  accountId: DEMO_ACCOUNT_ID,
  username: 'RazeenGamer',
  displayName: 'Razeen Gamer (RSS)',
  avatarSeed: 'razeengamer',
  telegramLinked: true,
  telegramId: '123456789',
  telegramUsername: 'razeengamer',
  authProvider: 'telegram',
  createdAt: new Date().toISOString(),
  stats: {
    gamesPlayed: 24,
    wins: 16,
    losses: 8,
    winRate: 66.7,
    currentStreak: 4,
    bestStreak: 7,
    competitivePlayed: 18,
    competitiveWins: 12,
    totalRscEarned: 2450,
    capturesMade: 39,
  },
});

walletsDb.set(DEMO_ACCOUNT_ID, {
  accountId: DEMO_ACCOUNT_ID,
  currency: 'RSC',
  availableRsc: 2500,
  reservedRsc: 0,
  transactions: [
    {
      txId: 'tx_seed_01',
      idempotencyKey: 'seed_init',
      accountId: DEMO_ACCOUNT_ID,
      type: 'deposit',
      amountRsc: 2500,
      balanceAfterRsc: 2500,
      reference: 'Welcome Bonus from RSS Games Hub',
      createdAt: new Date().toISOString(),
    },
  ],
  p2pEnabled: true,
});

// Helper for wallet reservation & settlement
function getOrCreateWallet(accountId: string): WalletSnapshot {
  if (!walletsDb.has(accountId)) {
    walletsDb.set(accountId, {
      accountId,
      currency: 'RSC',
      availableRsc: 1000, // starting balance for new accounts
      reservedRsc: 0,
      transactions: [
        {
          txId: 'tx_' + Math.random().toString(36).slice(2, 9),
          idempotencyKey: 'init_' + accountId,
          accountId,
          type: 'deposit',
          amountRsc: 1000,
          balanceAfterRsc: 1000,
          reference: 'New RSS Core Account Welcome Bonus',
          createdAt: new Date().toISOString(),
        },
      ],
      p2pEnabled: true,
    });
  }
  return walletsDb.get(accountId)!;
}

// REST API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'RSS LUDO Server', timestamp: new Date().toISOString() });
});

app.get('/api/config', (req, res) => {
  res.json(serverConfig);
});

app.post('/api/auth/telegram', (req, res) => {
  const { initData, user } = req.body;
  // Verify or bind Telegram user to RSS Account
  const telegramId = user?.id ? String(user.id) : 'tg_' + Math.random().toString(36).slice(2, 8);
  const username = user?.username || user?.first_name || 'TelegramUser';
  const accountId = `rss_acc_${telegramId}`;

  if (!profilesDb.has(accountId)) {
    profilesDb.set(accountId, {
      accountId,
      username,
      displayName: user?.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : username,
      avatarSeed: username,
      telegramLinked: true,
      telegramId,
      telegramUsername: user?.username,
      authProvider: 'telegram',
      createdAt: new Date().toISOString(),
      stats: {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        currentStreak: 0,
        bestStreak: 0,
        competitivePlayed: 0,
        competitiveWins: 0,
        totalRscEarned: 0,
        capturesMade: 0,
      },
    });
  }

  const profile = profilesDb.get(accountId)!;
  const wallet = getOrCreateWallet(accountId);

  res.json({
    success: true,
    profile,
    wallet,
    token: Buffer.from(accountId + ':' + Date.now()).toString('base64'),
  });
});

app.get('/api/wallet/:accountId', (req, res) => {
  const { accountId } = req.params;
  const wallet = getOrCreateWallet(accountId);
  res.json(wallet);
});

app.post('/api/wallet/transfer', (req, res) => {
  const { senderAccountId, recipientUsername, amountRsc, idempotencyKey } = req.body;
  if (!serverConfig.p2pTransfersEnabled) {
    return res.status(403).json({ error: 'P2P RSC transfers are currently disabled by server configuration.' });
  }
  const amount = Number(amountRsc);
  if (isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Invalid transfer amount.' });
  }

  const senderWallet = getOrCreateWallet(senderAccountId);
  if (senderWallet.availableRsc < amount) {
    return res.status(400).json({ error: 'Insufficient RSC balance for transfer.' });
  }

  // Find recipient by username
  let recipientAccountId: string | null = null;
  for (const [accId, prof] of profilesDb.entries()) {
    if (prof.username.toLowerCase() === String(recipientUsername).toLowerCase() && accId !== senderAccountId) {
      recipientAccountId = accId;
      break;
    }
  }

  if (!recipientAccountId) {
    return res.status(404).json({ error: `Recipient username "${recipientUsername}" not found in RSS Core network.` });
  }

  const recipientWallet = getOrCreateWallet(recipientAccountId);
  const txKey = idempotencyKey || 'p2p_' + Date.now();

  // Deduct from sender
  senderWallet.availableRsc -= amount;
  senderWallet.transactions.unshift({
    txId: 'tx_' + Math.random().toString(36).slice(2, 9),
    idempotencyKey: txKey + '_out',
    accountId: senderAccountId,
    type: 'transfer_out',
    amountRsc: -amount,
    balanceAfterRsc: senderWallet.availableRsc,
    reference: `Transfer to @${recipientUsername}`,
    createdAt: new Date().toISOString(),
  });

  // Credit recipient
  recipientWallet.availableRsc += amount;
  recipientWallet.transactions.unshift({
    txId: 'tx_' + Math.random().toString(36).slice(2, 9),
    idempotencyKey: txKey + '_in',
    accountId: recipientAccountId,
    type: 'transfer_in',
    amountRsc: amount,
    balanceAfterRsc: recipientWallet.availableRsc,
    reference: `Transfer from RSS Ludo`,
    createdAt: new Date().toISOString(),
  });

  res.json({ success: true, senderWallet, recipientUsername });
});

app.get('/api/leaderboard', (req, res) => {
  const { period = 'global' } = req.query;
  const entries: LeaderboardEntry[] = [];
  let rank = 1;
  for (const profile of profilesDb.values()) {
    entries.push({
      rank: rank++,
      accountId: profile.accountId,
      username: profile.username,
      displayName: profile.displayName,
      avatarSeed: profile.avatarSeed,
      wins: profile.stats.wins,
      losses: profile.stats.losses,
      gamesPlayed: profile.stats.gamesPlayed,
      winRate: profile.stats.winRate,
      currentStreak: profile.stats.currentStreak,
      bestStreak: profile.stats.bestStreak,
      competitiveWins: profile.stats.competitiveWins,
      totalRscEarned: profile.stats.totalRscEarned,
    });
  }
  // Sort by wins descending
  entries.sort((a, b) => b.wins - a.wins);
  entries.forEach((e, idx) => (e.rank = idx + 1));
  res.json(entries);
});

app.get('/api/history/:accountId', (req, res) => {
  const { accountId } = req.params;
  const history = matchHistoryDb.get(accountId) || [];
  res.json(history);
});

// Admin config update
app.post('/api/admin/config', (req, res) => {
  const newConfig = req.body;
  Object.assign(serverConfig, newConfig, { updatedAt: new Date().toISOString() });
  res.json({ success: true, serverConfig });
});

// WebSocket Live Room & Matchmaking Manager
const matchmakingQueue: Array<{ socket: WebSocket; accountId: string; username: string; avatarSeed: string; playerCount: 2 | 3 | 4; tier: MatchTier; entryFee: number }> = [];

wss.on('connection', (ws: WebSocket) => {
  let currentMatchId: string | null = null;
  let currentAccountId: string | null = null;

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString());
      const { type, payload } = msg;

      switch (type) {
        case 'JOIN_MATCHMAKING': {
          const { accountId, username, avatarSeed, playerCount = 4, tier = 'free', entryFee = 0 } = payload;
          currentAccountId = accountId;

          // Verify wallet if competitive
          if (tier === 'competitive' && entryFee > 0) {
            const wallet = getOrCreateWallet(accountId);
            if (wallet.availableRsc < entryFee) {
              ws.send(JSON.stringify({ type: 'ERROR', payload: { message: `Insufficient RSC. Entry fee is ${entryFee} RSC.` } }));
              return;
            }
            wallet.availableRsc -= entryFee;
            wallet.reservedRsc += entryFee;
            wallet.transactions.unshift({
              txId: 'tx_' + Math.random().toString(36).slice(2, 9),
              idempotencyKey: 'res_' + Date.now(),
              accountId,
              type: 'reserve',
              amountRsc: -entryFee,
              balanceAfterRsc: wallet.availableRsc,
              reference: `Match entry fee reservation`,
              createdAt: new Date().toISOString(),
            });
          }

          matchmakingQueue.push({ socket: ws, accountId, username, avatarSeed, playerCount, tier, entryFee });
          ws.send(JSON.stringify({ type: 'MATCHMAKING_QUEUED', payload: { playerCount, tier, entryFee } }));

          // Check if queue has enough players for playerCount
          const matchingGroup = matchmakingQueue.filter((q) => q.playerCount === playerCount && q.tier === tier);
          if (matchingGroup.length >= playerCount) {
            const selected = matchingGroup.splice(0, playerCount);
            // Remove from main queue
            for (const sel of selected) {
              const idx = matchmakingQueue.indexOf(sel);
              if (idx !== -1) matchmakingQueue.splice(idx, 1);
            }

            const matchId = 'match_' + Math.random().toString(36).slice(2, 9);
            currentMatchId = matchId;

            const matchPlayers = selected.map((s, idx) => ({
              id: s.accountId,
              username: s.username,
              avatarSeed: s.avatarSeed,
            }));

            const gameState = createMatchState({
              matchId,
              mode: 'quick_match',
              tier,
              entryFeeRsc: entryFee,
              players: matchPlayers,
            });

            matchesDb.set(matchId, gameState);

            for (const s of selected) {
              s.socket.send(JSON.stringify({ type: 'MATCH_STARTED', payload: gameState }));
            }
          }
          break;
        }

        case 'CANCEL_MATCHMAKING': {
          const idx = matchmakingQueue.findIndex((q) => q.socket === ws);
          if (idx !== -1) {
            const q = matchmakingQueue.splice(idx, 1)[0];
            if (q.tier === 'competitive' && q.entryFee > 0) {
              const wallet = getOrCreateWallet(q.accountId);
              wallet.reservedRsc -= q.entryFee;
              wallet.availableRsc += q.entryFee;
            }
          }
          ws.send(JSON.stringify({ type: 'MATCHMAKING_CANCELLED' }));
          break;
        }

        case 'CREATE_PRIVATE_ROOM': {
          const { accountId, username, avatarSeed, playerCount = 4, tier = 'free', entryFee = 0 } = payload;
          currentAccountId = accountId;
          const roomCode = Math.random().toString(36).slice(2, 8).toUpperCase();
          const matchId = 'room_' + roomCode;
          currentMatchId = matchId;

          const gameState = createMatchState({
            matchId,
            roomCode,
            mode: 'private_room',
            tier,
            entryFeeRsc: entryFee,
            players: [{ id: accountId, username, avatarSeed }],
            startImmediately: false,
          });

          matchesDb.set(matchId, gameState);
          privateRoomsDb.set(roomCode, {
            roomCode,
            matchId,
            hostId: accountId,
            config: { playerCount, tier, entryFee },
            players: [{ socket: ws, accountId, username }],
          });

          ws.send(JSON.stringify({ type: 'PRIVATE_ROOM_CREATED', payload: { roomCode, matchId, gameState } }));
          break;
        }

        case 'JOIN_PRIVATE_ROOM': {
          const { roomCode, accountId, username, avatarSeed } = payload;
          currentAccountId = accountId;
          const room = privateRoomsDb.get(roomCode);
          if (!room) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: `Private room "${roomCode}" not found.` } }));
            return;
          }

          const gameState = matchesDb.get(room.matchId);
          if (!gameState) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: 'Match state not found for room.' } }));
            return;
          }

          if (gameState.players.length >= room.config.playerCount) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: 'Private room is already full.' } }));
            return;
          }

          gameState.players.push({
            id: accountId,
            username,
            avatarSeed,
            color: gameState.players.length === 1 ? 'yellow' : gameState.players.length === 2 ? 'green' : 'blue',
            isAi: false,
            connected: true,
            disconnectedAt: null,
            ready: true,
            tokens: [{ id: 0, color: 'red', steps: -1 }, { id: 1, color: 'red', steps: -1 }, { id: 2, color: 'red', steps: -1 }, { id: 3, color: 'red', steps: -1 }],
            finishedRank: null,
            captures: 0,
            sixesRolled: 0,
            turnsTaken: 0,
          } as any);

          room.players.push({ socket: ws, accountId, username });
          currentMatchId = room.matchId;

          // Broadcast room update
          for (const p of room.players) {
            p.socket.send(JSON.stringify({ type: 'ROOM_UPDATED', payload: gameState }));
          }
          break;
        }

        case 'START_PRIVATE_ROOM': {
          const { roomCode, accountId } = payload;
          const room = privateRoomsDb.get(roomCode);
          if (!room || room.hostId !== accountId) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: 'Only the room host can start the match.' } }));
            return;
          }

          const gameState = matchesDb.get(room.matchId);
          if (!gameState) return;

          gameState.status = 'in_progress';
          gameState.startedAt = Date.now();
          gameState.lastEventMessage = `Private room match started! ${gameState.players[0].username} to roll.`;

          for (const p of room.players) {
            p.socket.send(JSON.stringify({ type: 'MATCH_STARTED', payload: gameState }));
          }
          break;
        }

        case 'START_AI_MATCH': {
          const { accountId, username, avatarSeed, playerCount = 4, aiDifficulty = 'medium', tier = 'free' } = payload;
          currentAccountId = accountId;
          const matchId = 'ai_' + Math.random().toString(36).slice(2, 9);
          currentMatchId = matchId;

          const aiNames = ['Bot Alpha', 'Bot Beta', 'Bot Gamma'];
          const aiSeeds = ['bot_a', 'bot_b', 'bot_c'];
          const playersInit = [{ id: accountId, username, avatarSeed, isAi: false }];

          for (let i = 1; i < playerCount; i++) {
            playersInit.push({
              id: `ai_${i}_${matchId}`,
              username: aiNames[i - 1],
              avatarSeed: aiSeeds[i - 1],
              isAi: true,
            } as any);
          }

          const gameState = createMatchState({
            matchId,
            mode: 'ai_solo',
            tier,
            entryFeeRsc: 0,
            players: playersInit,
          });

          // Set AI difficulty
          gameState.players.forEach((p) => {
            if (p.isAi) p.aiDifficulty = aiDifficulty;
          });

          matchesDb.set(matchId, gameState);
          ws.send(JSON.stringify({ type: 'MATCH_STARTED', payload: gameState }));
          break;
        }

        case 'ROLL_DICE': {
          const { matchId, accountId } = payload;
          const gameState = matchesDb.get(matchId);
          if (!gameState) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: 'Match not found.' } }));
            return;
          }

          // Server-authoritative cryptographic dice roll (1..6)
          const diceValue = crypto.randomInt(1, 7);
          const { state: nextState } = applyDiceRoll(gameState, accountId, diceValue);
          matchesDb.set(matchId, nextState);

          ws.send(JSON.stringify({ type: 'MATCH_STATE_UPDATED', payload: nextState }));

          // If next active player is an AI, schedule AI action
          checkAndTriggerAi(nextState, matchId, wss);
          break;
        }

        case 'MOVE_TOKEN': {
          const { matchId, accountId, tokenId } = payload;
          const gameState = matchesDb.get(matchId);
          if (!gameState) return;

          const { state: nextState, matchCompleted } = applyTokenMove(gameState, accountId, tokenId);
          matchesDb.set(matchId, nextState);

          ws.send(JSON.stringify({ type: 'MATCH_STATE_UPDATED', payload: nextState }));

          if (matchCompleted) {
            handleMatchCompletion(nextState);
          } else {
            checkAndTriggerAi(nextState, matchId, wss);
          }
          break;
        }
      }
    } catch (err: any) {
      console.error('WebSocket message error:', err);
      ws.send(JSON.stringify({ type: 'ERROR', payload: { message: err.message || 'Server error' } }));
    }
  });

  ws.on('close', () => {
    // Clean matchmaking queue
    const idx = matchmakingQueue.findIndex((q) => q.socket === ws);
    if (idx !== -1) matchmakingQueue.splice(idx, 1);
  });
});

function checkAndTriggerAi(state: LudoGameState, matchId: string, wssServer: WebSocketServer) {
  if (state.status !== 'in_progress' || state.phase === 'finished') return;
  const active = state.players[state.currentTurnIndex];
  if (!active || !active.isAi) return;

  // Simulate AI thinking delay (600ms)
  setTimeout(() => {
    const currentState = matchesDb.get(matchId);
    if (!currentState || currentState.status !== 'in_progress') return;
    const curActive = currentState.players[currentState.currentTurnIndex];
    if (!curActive || !curActive.isAi || curActive.id !== active.id) return;

    if (currentState.phase === 'waiting_roll') {
      const aiDice = crypto.randomInt(1, 7);
      const { state: rolledState } = applyDiceRoll(currentState, curActive.id, aiDice);
      matchesDb.set(matchId, rolledState);
      broadcastToMatch(matchId, rolledState, wssServer);

      if (rolledState.phase === 'waiting_move') {
        setTimeout(() => {
          triggerAiMove(matchId, curActive.aiDifficulty || 'medium', wssServer);
        }, 500);
      } else {
        // Auto-passed or extra turn
        checkAndTriggerAi(rolledState, matchId, wssServer);
      }
    } else if (currentState.phase === 'waiting_move') {
      triggerAiMove(matchId, curActive.aiDifficulty || 'medium', wssServer);
    }
  }, 700);
}

function triggerAiMove(matchId: string, difficulty: AiDifficulty, wssServer: WebSocketServer) {
  const currentState = matchesDb.get(matchId);
  if (!currentState || currentState.phase !== 'waiting_move') return;
  const curActive = currentState.players[currentState.currentTurnIndex];
  if (!curActive || !curActive.isAi) return;

  const chosenMove = chooseAiMove(currentState, difficulty);
  if (!chosenMove) return;

  const { state: movedState, matchCompleted } = applyTokenMove(currentState, curActive.id, chosenMove.tokenId);
  matchesDb.set(matchId, movedState);
  broadcastToMatch(matchId, movedState, wssServer);

  if (matchCompleted) {
    handleMatchCompletion(movedState);
  } else {
    checkAndTriggerAi(movedState, matchId, wssServer);
  }
}

function broadcastToMatch(matchId: string, state: LudoGameState, wssServer: WebSocketServer) {
  const data = JSON.stringify({ type: 'MATCH_STATE_UPDATED', payload: state });
  // For AI / solo / quick match, broadcast to any connected client tracking this match
  for (const client of wssServer.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

function handleMatchCompletion(state: LudoGameState) {
  const winnerId = state.winnerId;
  if (!winnerId) return;

  // Settle competitive RSC reward pool if applicable
  if (state.tier === 'competitive' && state.rewardPoolRsc > 0) {
    const winnerWallet = walletsDb.get(winnerId);
    if (winnerWallet) {
      winnerWallet.reservedRsc = Math.max(0, winnerWallet.reservedRsc - state.entryFeeRsc);
      winnerWallet.availableRsc += state.rewardPoolRsc;
      winnerWallet.transactions.unshift({
        txId: 'tx_' + Math.random().toString(36).slice(2, 9),
        idempotencyKey: 'reward_' + state.matchId,
        accountId: winnerId,
        type: 'reward',
        amountRsc: state.rewardPoolRsc,
        balanceAfterRsc: winnerWallet.availableRsc,
        reference: `Victory Reward for RSS Ludo Match ${state.matchId}`,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Update profile stats for all human players
  for (const player of state.players) {
    if (player.isAi) continue;
    const profile = profilesDb.get(player.id);
    if (profile) {
      const isWinner = player.id === winnerId;
      profile.stats.gamesPlayed += 1;
      if (isWinner) {
        profile.stats.wins += 1;
        profile.stats.currentStreak += 1;
        if (profile.stats.currentStreak > profile.stats.bestStreak) {
          profile.stats.bestStreak = profile.stats.currentStreak;
        }
        if (state.tier === 'competitive') {
          profile.stats.competitiveWins += 1;
          profile.stats.totalRscEarned += state.rewardPoolRsc;
        }
      } else {
        profile.stats.losses += 1;
        profile.stats.currentStreak = 0;
      }
      profile.stats.winRate = Number(((profile.stats.wins / profile.stats.gamesPlayed) * 100).toFixed(1));
      profile.stats.capturesMade += player.captures;
      if (state.tier === 'competitive') {
        profile.stats.competitivePlayed += 1;
      }

      // Add to match history
      if (!matchHistoryDb.has(player.id)) {
        matchHistoryDb.set(player.id, []);
      }
      const historyList = matchHistoryDb.get(player.id)!;
      historyList.unshift({
        matchId: state.matchId,
        mode: state.mode,
        tier: state.tier,
        playerCount: state.players.length,
        entryFeeRsc: state.entryFeeRsc,
        rewardPoolRsc: state.rewardPoolRsc,
        winnerId,
        winnerName: state.players.find((p) => p.id === winnerId)?.username || 'Unknown',
        placement: player.finishedRank || 4,
        payoutRsc: isWinner ? state.rewardPoolRsc : 0,
        durationSeconds: Math.floor(((state.completedAt || Date.now()) - (state.startedAt || Date.now())) / 1000),
        completedAt: new Date().toISOString(),
        verifiedOnline: !state.isOffline,
        players: state.players.map((p) => ({
          accountId: p.id,
          username: p.username,
          color: p.color,
          rank: p.finishedRank || 4,
          isAi: p.isAi,
          captures: p.captures,
        })),
      });
    }
  }
}

// Vite middleware integration for development & static serving in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = process.env.PORT || 3000;
  server.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`RSS LUDO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(console.error);
