export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type GameMode = 'quick_match' | 'private_room' | 'ai_solo' | 'offline_local';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export type MatchTier = 'free' | 'competitive';

export type TurnPhase = 'waiting_roll' | 'waiting_move' | 'finished';

export type MatchStatus = 'waiting' | 'in_progress' | 'completed' | 'cancelled';

export interface LudoRulesConfig {
  extraTurnOnSix: boolean;
  extraTurnOnCapture: boolean;
  extraTurnOnHome: boolean;
  maxConsecutiveSixes: number;
  safeSquaresEnabled: boolean;
  exactHomeRoll: boolean;
  turnDurationSeconds: number;
  disconnectTimeoutSeconds: number;
  matchMaxDurationSeconds: number;
}

export interface RewardSplitRule {
  playerCount: 2 | 3 | 4;
  /** Percentages summing strictly to 100 — full reserved pool distributed per server config */
  payoutPercentages: number[];
}

export interface MatchTierOption {
  id: string;
  label: string;
  tier: MatchTier;
  entryFeeRsc: number;
  enabled: boolean;
}

export interface ServerGameConfig {
  gameAvailable: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowedPlayerCounts: Array<2 | 3 | 4>;
  matchmakingTimeoutSeconds: number;
  defaultAiDifficulty: AiDifficulty;
  freeModeEnabled: boolean;
  competitiveModeEnabled: boolean;
  p2pTransfersEnabled: boolean;
  matchTiers: MatchTierOption[];
  rules: LudoRulesConfig;
  rewardAllocation: RewardSplitRule[];
  leaderboardEnabled: boolean;
  updatedAt: string;
}

export interface TokenState {
  id: number; // 0..3
  color: PlayerColor;
  /** -1 = yard, 0..50 = main track relative progress, 51..55 = home column, 56 = finished home */
  steps: number;
}

export interface LudoPlayer {
  id: string;
  username: string;
  avatarSeed: string;
  color: PlayerColor;
  isAi: boolean;
  aiDifficulty?: AiDifficulty;
  connected: boolean;
  disconnectedAt?: number | null;
  ready: boolean;
  tokens: TokenState[];
  finishedRank: number | null; // 1 = winner, 2 = runner-up, etc.
  captures: number;
  sixesRolled: number;
  turnsTaken: number;
}

export interface MoveRecord {
  seq: number;
  playerId: string;
  color: PlayerColor;
  diceValue: number;
  tokenId: number | null;
  fromSteps: number | null;
  toSteps: number | null;
  captured: Array<{ playerId: string; color: PlayerColor; tokenId: number }>;
  reachedHome: boolean;
  forfeitedThreeSixes: boolean;
  timestamp: number;
}

export interface LegalMove {
  tokenId: number;
  fromSteps: number;
  toSteps: number;
  entersBoard: boolean;
  reachesHome: boolean;
  landsOnSafe: boolean;
  captures: Array<{ playerId: string; color: PlayerColor; tokenId: number }>;
}

export interface LudoGameState {
  matchId: string;
  roomCode?: string;
  mode: GameMode;
  tier: MatchTier;
  entryFeeRsc: number;
  rewardPoolRsc: number;
  isOffline: boolean;
  status: MatchStatus;
  phase: TurnPhase;
  players: LudoPlayer[];
  currentTurnIndex: number;
  currentDice: number | null;
  consecutiveSixes: number;
  legalMoves: LegalMove[];
  rankings: string[]; // ordered player IDs as they finish
  winnerId: string | null;
  turnDeadline: number;
  startedAt: number | null;
  completedAt: number | null;
  moveHistory: MoveRecord[];
  rules: LudoRulesConfig;
  hostId?: string;
  seq: number;
  lastEventMessage: string;
}

export interface RssAccountProfile {
  accountId: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  telegramLinked: boolean;
  telegramId?: string | null;
  telegramUsername?: string | null;
  authProvider: 'telegram' | 'rss_account';
  createdAt: string;
  stats: PlayerStats;
}

export interface PlayerStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  competitivePlayed: number;
  competitiveWins: number;
  totalRscEarned: number;
  capturesMade: number;
}

export type WalletTxType = 'reserve' | 'refund' | 'reward' | 'transfer_in' | 'transfer_out' | 'deposit';

export interface WalletTransaction {
  txId: string;
  idempotencyKey: string;
  accountId: string;
  type: WalletTxType;
  amountRsc: number;
  balanceAfterRsc: number;
  matchId?: string;
  reference: string;
  createdAt: string;
}

export interface WalletSnapshot {
  accountId: string;
  currency: 'RSC';
  availableRsc: number;
  reservedRsc: number;
  transactions: WalletTransaction[];
  p2pEnabled: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  accountId: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  competitiveWins: number;
  totalRscEarned: number;
  isFriend?: boolean;
}

export type LeaderboardPeriod = 'global' | 'friends' | 'weekly' | 'monthly';

export interface MatchHistoryRecord {
  matchId: string;
  mode: GameMode;
  tier: MatchTier;
  playerCount: number;
  entryFeeRsc: number;
  rewardPoolRsc: number;
  winnerId: string | null;
  winnerName: string;
  placement: number;
  payoutRsc: number;
  durationSeconds: number;
  completedAt: string;
  verifiedOnline: boolean;
  players: Array<{
    accountId: string;
    username: string;
    color: PlayerColor;
    rank: number;
    isAi: boolean;
    captures: number;
  }>;
}

export interface SecurityAuditEvent {
  id: string;
  timestamp: string;
  severity: 'info' | 'warn' | 'critical';
  category: string;
  accountId?: string;
  matchId?: string;
  detail: string;
}

export interface ActiveMatchPointer {
  matchId: string;
  roomCode?: string;
  mode: GameMode;
}
