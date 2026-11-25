import {
  getColorsForPlayerCount,
  getGlobalTrackIndex,
  isSafeMainTrackIndex,
} from './boardCoords';
import {
  AiDifficulty,
  GameMode,
  LegalMove,
  LudoGameState,
  LudoPlayer,
  LudoRulesConfig,
  MatchTier,
  PlayerColor,
  TokenState,
} from './types';

export const FINISH_STEP = 56;
export const MAIN_TRACK_LAST_STEP = 50;

export const DEFAULT_LUDO_RULES: LudoRulesConfig = {
  extraTurnOnSix: true,
  extraTurnOnCapture: true,
  extraTurnOnHome: true,
  maxConsecutiveSixes: 3,
  safeSquaresEnabled: true,
  exactHomeRoll: true,
  turnDurationSeconds: 25,
  disconnectTimeoutSeconds: 60,
  matchMaxDurationSeconds: 1200,
};

export interface PlayerInitInput {
  id: string;
  username: string;
  avatarSeed: string;
  color?: PlayerColor;
  isAi?: boolean;
  aiDifficulty?: AiDifficulty;
  connected?: boolean;
  ready?: boolean;
}

export interface CreateMatchOptions {
  matchId: string;
  roomCode?: string;
  mode: GameMode;
  tier: MatchTier;
  entryFeeRsc: number;
  players: PlayerInitInput[];
  rules?: Partial<LudoRulesConfig>;
  hostId?: string;
  startImmediately?: boolean;
  now?: number;
}

export function createInitialTokens(color: PlayerColor): TokenState[] {
  return [0, 1, 2, 3].map((id) => ({
    id,
    color,
    steps: -1,
  }));
}

export function createMatchState(opts: CreateMatchOptions): LudoGameState {
  const count = opts.players.length;
  if (count < 2 || count > 4) {
    throw new Error(`Invalid player count: ${count}. Must be 2, 3, or 4.`);
  }
  const now = opts.now ?? Date.now();
  const rules: LudoRulesConfig = { ...DEFAULT_LUDO_RULES, ...(opts.rules ?? {}) };
  const palette = getColorsForPlayerCount(count as 2 | 3 | 4);

  const players: LudoPlayer[] = opts.players.map((p, idx) => {
    const color = p.color ?? palette[idx];
    return {
      id: p.id,
      username: p.username,
      avatarSeed: p.avatarSeed,
      color,
      isAi: Boolean(p.isAi),
      aiDifficulty: p.aiDifficulty,
      connected: p.connected ?? true,
      disconnectedAt: null,
      ready: p.ready ?? true,
      tokens: createInitialTokens(color),
      finishedRank: null,
      captures: 0,
      sixesRolled: 0,
      turnsTaken: 0,
    };
  });

  const isOffline = opts.mode === 'offline_local';
  const entryFee = isOffline ? 0 : Math.max(0, Math.floor(opts.entryFeeRsc));
  const startNow = opts.startImmediately ?? true;

  return {
    matchId: opts.matchId,
    roomCode: opts.roomCode,
    mode: opts.mode,
    tier: isOffline ? 'free' : opts.tier,
    entryFeeRsc: entryFee,
    rewardPoolRsc: isOffline ? 0 : entryFee * players.length,
    isOffline,
    status: startNow ? 'in_progress' : 'waiting',
    phase: 'waiting_roll',
    players,
    currentTurnIndex: 0,
    currentDice: null,
    consecutiveSixes: 0,
    legalMoves: [],
    rankings: [],
    winnerId: null,
    turnDeadline: startNow ? now + rules.turnDurationSeconds * 1000 : 0,
    startedAt: startNow ? now : null,
    completedAt: null,
    moveHistory: [],
    rules,
    hostId: opts.hostId ?? players[0].id,
    seq: 1,
    lastEventMessage: startNow
      ? `Match started. ${players[0].username} to roll.`
      : `Waiting room created. Host: ${players[0].username}.`,
  };
}

export function getActivePlayer(state: LudoGameState): LudoPlayer {
  return state.players[state.currentTurnIndex];
}

export function isPlayerFinished(player: LudoPlayer): boolean {
  return player.tokens.every((t) => t.steps === FINISH_STEP);
}

/**
 * Computes all legal token moves for the current player given a dice value (1..6).
 * Pure function — never mutates state.
 */
export function getLegalMoves(state: LudoGameState, diceValue: number): LegalMove[] {
  if (diceValue < 1 || diceValue > 6 || !Number.isInteger(diceValue)) {
    return [];
  }
  if (state.status !== 'in_progress' || state.phase === 'finished') {
    return [];
  }
  const active = getActivePlayer(state);
  if (!active || active.finishedRank !== null) {
    return [];
  }

  const moves: LegalMove[] = [];

  for (const token of active.tokens) {
    if (token.steps === FINISH_STEP) continue;

    // Leaving starting yard requires a 6
    if (token.steps === -1) {
      if (diceValue !== 6) continue;
      const toSteps = 0;
      const destGlobal = getGlobalTrackIndex(active.color, toSteps);
      const landsOnSafe = destGlobal !== null && isSafeMainTrackIndex(destGlobal, state.rules.safeSquaresEnabled);
      const captures = findCapturesAtStep(state, active.id, active.color, toSteps);
      moves.push({
        tokenId: token.id,
        fromSteps: -1,
        toSteps,
        entersBoard: true,
        reachesHome: false,
        landsOnSafe,
        captures,
      });
      continue;
    }

    const toSteps = token.steps + diceValue;

    // Exact roll check to enter final home position (56)
    if (toSteps > FINISH_STEP) {
      if (state.rules.exactHomeRoll) {
        continue;
      }
    }

    const clampedTo = Math.min(FINISH_STEP, toSteps);
    const destGlobal = getGlobalTrackIndex(active.color, clampedTo);
    const landsOnSafe =
      clampedTo > MAIN_TRACK_LAST_STEP ||
      (destGlobal !== null && isSafeMainTrackIndex(destGlobal, state.rules.safeSquaresEnabled));
    const captures = findCapturesAtStep(state, active.id, active.color, clampedTo);

    moves.push({
      tokenId: token.id,
      fromSteps: token.steps,
      toSteps: clampedTo,
      entersBoard: false,
      reachesHome: clampedTo === FINISH_STEP,
      landsOnSafe,
      captures,
    });
  }

  return moves;
}

export function findCapturesAtStep(
  state: LudoGameState,
  moverId: string,
  moverColor: PlayerColor,
  toSteps: number
): Array<{ playerId: string; color: PlayerColor; tokenId: number }> {
  // Home column (51..55) and Home goal (56) cannot capture or be captured
  if (toSteps < 0 || toSteps > MAIN_TRACK_LAST_STEP) return [];
  const targetGlobal = getGlobalTrackIndex(moverColor, toSteps);
  if (targetGlobal === null) return [];
  if (isSafeMainTrackIndex(targetGlobal, state.rules.safeSquaresEnabled)) {
    return [];
  }

  const captured: Array<{ playerId: string; color: PlayerColor; tokenId: number }> = [];
  for (const opponent of state.players) {
    if (opponent.id === moverId) continue;
    for (const token of opponent.tokens) {
      if (token.steps < 0 || token.steps > MAIN_TRACK_LAST_STEP) continue;
      const oppGlobal = getGlobalTrackIndex(opponent.color, token.steps);
      if (oppGlobal === targetGlobal) {
        captured.push({
          playerId: opponent.id,
          color: opponent.color,
          tokenId: token.id,
        });
      }
    }
  }
  return captured;
}

export function getNextActiveTurnIndex(state: LudoGameState, fromIndex: number): number {
  const total = state.players.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (state.players[idx].finishedRank === null) {
      return idx;
    }
  }
  return fromIndex;
}

export interface RollResult {
  state: LudoGameState;
  forfeitedThreeSixes: boolean;
  autoPassedNoMoves: boolean;
}

/**
 * Applies a server-generated (or offline local) dice roll to the LudoGameState.
 * Validates turn ownership, phase, and handles triple-six forfeit & no-legal-move auto-pass.
 */
export function applyDiceRoll(
  prevState: LudoGameState,
  playerId: string,
  diceValue: number,
  now = Date.now()
): RollResult {
  if (prevState.status !== 'in_progress') {
    throw new Error('Match is not currently in progress.');
  }
  if (prevState.phase !== 'waiting_roll') {
    throw new Error('Dice has already been rolled for this turn.');
  }
  if (!Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    throw new Error(`Invalid dice value: ${diceValue}`);
  }

  const active = getActivePlayer(prevState);
  if (active.id !== playerId) {
    throw new Error('It is not this player’s turn.');
  }

  const nextPlayers = prevState.players.map((p, idx) =>
    idx === prevState.currentTurnIndex
      ? {
          ...p,
          sixesRolled: diceValue === 6 ? p.sixesRolled + 1 : p.sixesRolled,
          turnsTaken: p.turnsTaken + 1,
        }
      : p
  );

  const nextConsecutiveSixes = diceValue === 6 ? prevState.consecutiveSixes + 1 : 0;

  // Triple-six forfeit check (if configured > 0)
  if (
    prevState.rules.maxConsecutiveSixes > 0 &&
    nextConsecutiveSixes >= prevState.rules.maxConsecutiveSixes
  ) {
    const nextIdx = getNextActiveTurnIndex(prevState, prevState.currentTurnIndex);
    const nextPlayer = nextPlayers[nextIdx];
    const seq = prevState.seq + 1;
    const state: LudoGameState = {
      ...prevState,
      players: nextPlayers,
      currentTurnIndex: nextIdx,
      currentDice: diceValue,
      consecutiveSixes: 0,
      legalMoves: [],
      phase: 'waiting_roll',
      turnDeadline: now + prevState.rules.turnDurationSeconds * 1000,
      seq,
      moveHistory: [
        ...prevState.moveHistory,
        {
          seq,
          playerId,
          color: active.color,
          diceValue,
          tokenId: null,
          fromSteps: null,
          toSteps: null,
          captured: [],
          reachedHome: false,
          forfeitedThreeSixes: true,
          timestamp: now,
        },
      ],
      lastEventMessage: `${active.username} rolled ${prevState.rules.maxConsecutiveSixes} sixes in a row — turn forfeited. ${nextPlayer.username} to roll.`,
    };
    return { state, forfeitedThreeSixes: true, autoPassedNoMoves: false };
  }

  const tempState: LudoGameState = {
    ...prevState,
    players: nextPlayers,
    currentDice: diceValue,
    consecutiveSixes: nextConsecutiveSixes,
  };

  const legalMoves = getLegalMoves(tempState, diceValue);

  if (legalMoves.length === 0) {
    const nextIdx = getNextActiveTurnIndex(tempState, tempState.currentTurnIndex);
    const nextPlayer = nextPlayers[nextIdx];
    const seq = prevState.seq + 1;
    const state: LudoGameState = {
      ...tempState,
      currentTurnIndex: nextIdx,
      consecutiveSixes: 0,
      legalMoves: [],
      phase: 'waiting_roll',
      turnDeadline: now + prevState.rules.turnDurationSeconds * 1000,
      seq,
      moveHistory: [
        ...prevState.moveHistory,
        {
          seq,
          playerId,
          color: active.color,
          diceValue,
          tokenId: null,
          fromSteps: null,
          toSteps: null,
          captured: [],
          reachedHome: false,
          forfeitedThreeSixes: false,
          timestamp: now,
        },
      ],
      lastEventMessage: `${active.username} rolled ${diceValue} with no legal moves. ${nextPlayer.username} to roll.`,
    };
    return { state, forfeitedThreeSixes: false, autoPassedNoMoves: true };
  }

  const seq = prevState.seq + 1;
  const state: LudoGameState = {
    ...tempState,
    legalMoves,
    phase: 'waiting_move',
    turnDeadline: now + prevState.rules.turnDurationSeconds * 1000,
    seq,
    lastEventMessage: `${active.username} rolled ${diceValue}. Select a highlighted token.`,
  };

  return { state, forfeitedThreeSixes: false, autoPassedNoMoves: false };
}

export interface MoveResult {
  state: LudoGameState;
  move: LegalMove;
  grantedExtraTurn: boolean;
  matchCompleted: boolean;
}

/**
 * Applies a validated token move to the game state.
 * Handles captures, returning captured tokens to yard (-1), extra turns, rankings, and win condition.
 */
export function applyTokenMove(
  prevState: LudoGameState,
  playerId: string,
  tokenId: number,
  now = Date.now()
): MoveResult {
  if (prevState.status !== 'in_progress') {
    throw new Error('Match is not currently in progress.');
  }
  if (prevState.phase !== 'waiting_move' || prevState.currentDice === null) {
    throw new Error('Must roll dice before moving a token.');
  }

  const active = getActivePlayer(prevState);
  if (active.id !== playerId) {
    throw new Error('It is not this player’s turn.');
  }

  const legal = prevState.legalMoves.find((m) => m.tokenId === tokenId);
  if (!legal) {
    throw new Error(`Illegal move for token ${tokenId} with dice ${prevState.currentDice}.`);
  }

  // Deep-clone players & tokens cleanly
  const nextPlayers: LudoPlayer[] = prevState.players.map((p) => ({
    ...p,
    tokens: p.tokens.map((t) => ({ ...t })),
  }));

  const mover = nextPlayers[prevState.currentTurnIndex];
  const movedToken = mover.tokens.find((t) => t.id === tokenId)!;
  movedToken.steps = legal.toSteps;

  // Send captured opponent tokens back to their yard (-1)
  if (legal.captures.length > 0) {
    mover.captures += legal.captures.length;
    for (const cap of legal.captures) {
      const victim = nextPlayers.find((p) => p.id === cap.playerId);
      if (victim) {
        const victimToken = victim.tokens.find((t) => t.id === cap.tokenId);
        if (victimToken) {
          victimToken.steps = -1;
        }
      }
    }
  }

  const rankings = [...prevState.rankings];
  let winnerId = prevState.winnerId;
  let matchCompleted = false;

  // Check if mover just finished all 4 tokens
  if (isPlayerFinished(mover) && mover.finishedRank === null) {
    rankings.push(mover.id);
    mover.finishedRank = rankings.length;
    if (rankings.length === 1) {
      winnerId = mover.id;
      // Standard competitive Ludo rule: first player to finish all 4 tokens wins immediately;
      // rank remaining players by total progress (tokens home * 100 + sum of steps).
      matchCompleted = true;
      const remaining = nextPlayers
        .filter((p) => p.finishedRank === null)
        .sort((a, b) => scorePlayerProgress(b) - scorePlayerProgress(a));
      for (const rem of remaining) {
        rankings.push(rem.id);
        rem.finishedRank = rankings.length;
      }
    }
  }

  const diceValue = prevState.currentDice;
  const seq = prevState.seq + 1;
  const historyEntry = {
    seq,
    playerId,
    color: mover.color,
    diceValue,
    tokenId,
    fromSteps: legal.fromSteps,
    toSteps: legal.toSteps,
    captured: legal.captures,
    reachedHome: legal.reachesHome,
    forfeitedThreeSixes: false,
    timestamp: now,
  };

  if (matchCompleted) {
    const state: LudoGameState = {
      ...prevState,
      players: nextPlayers,
      status: 'completed',
      phase: 'finished',
      legalMoves: [],
      rankings,
      winnerId,
      completedAt: now,
      seq,
      moveHistory: [...prevState.moveHistory, historyEntry],
      lastEventMessage: `${mover.username} finished all 4 tokens and won the match!`,
    };
    return { state, move: legal, grantedExtraTurn: false, matchCompleted: true };
  }

  const earnedExtraTurn =
    (diceValue === 6 && prevState.rules.extraTurnOnSix) ||
    (legal.captures.length > 0 && prevState.rules.extraTurnOnCapture) ||
    (legal.reachesHome && prevState.rules.extraTurnOnHome);

  const nextTurnIndex = earnedExtraTurn
    ? prevState.currentTurnIndex
    : getNextActiveTurnIndex({ ...prevState, players: nextPlayers }, prevState.currentTurnIndex);

  const nextConsecutiveSixes = earnedExtraTurn
    ? diceValue === 6
      ? prevState.consecutiveSixes
      : 0
    : 0;

  const nextPlayer = nextPlayers[nextTurnIndex];

  let eventMsg = `${mover.username} moved token ${tokenId + 1}.`;
  if (legal.captures.length > 0) {
    eventMsg = `${mover.username} captured an opponent token! Bonus roll awarded.`;
  } else if (legal.reachesHome) {
    eventMsg = `${mover.username} brought a token home! Bonus roll awarded.`;
  } else if (earnedExtraTurn) {
    eventMsg = `${mover.username} rolled a 6 and rolls again.`;
  } else {
    eventMsg = `${nextPlayer.username} to roll.`;
  }

  const state: LudoGameState = {
    ...prevState,
    players: nextPlayers,
    currentTurnIndex: nextTurnIndex,
    currentDice: null,
    consecutiveSixes: nextConsecutiveSixes,
    legalMoves: [],
    phase: 'waiting_roll',
    turnDeadline: now + prevState.rules.turnDurationSeconds * 1000,
    rankings,
    winnerId,
    seq,
    moveHistory: [...prevState.moveHistory, historyEntry],
    lastEventMessage: eventMsg,
  };

  return { state, move: legal, grantedExtraTurn: earnedExtraTurn, matchCompleted: false };
}

export function scorePlayerProgress(player: LudoPlayer): number {
  let score = 0;
  for (const t of player.tokens) {
    if (t.steps === FINISH_STEP) {
      score += 120;
    } else if (t.steps >= 0) {
      score += t.steps + 5;
    }
  }
  score += player.captures * 8;
  return score;
}

/**
 * Computes step-by-step intermediate step numbers for smooth hop animation.
 */
export function getStepPath(fromSteps: number, toSteps: number): number[] {
  if (fromSteps === -1 && toSteps === 0) {
    return [0];
  }
  const path: number[] = [];
  for (let s = fromSteps + 1; s <= toSteps; s++) {
    path.push(s);
  }
  return path;
}
