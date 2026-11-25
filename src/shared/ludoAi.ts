import { getGlobalTrackIndex, isSafeMainTrackIndex } from './boardCoords';
import { MAIN_TRACK_LAST_STEP } from './ludoEngine';
import { AiDifficulty, LegalMove, LudoGameState, PlayerColor } from './types';

/**
 * Estimates how many opponent tokens are within 1..6 squares behind `globalTrackIdx`
 * and could capture our token on their next turn.
 */
function countImmediateThreats(
  state: LudoGameState,
  selfId: string,
  globalTrackIdx: number
): number {
  if (isSafeMainTrackIndex(globalTrackIdx, state.rules.safeSquaresEnabled)) {
    return 0;
  }
  let threats = 0;
  for (const opp of state.players) {
    if (opp.id === selfId || opp.finishedRank !== null) continue;
    for (const tok of opp.tokens) {
      if (tok.steps < 0 || tok.steps > MAIN_TRACK_LAST_STEP) continue;
      const oppGlobal = getGlobalTrackIndex(opp.color, tok.steps);
      if (oppGlobal === null) continue;
      const dist = (globalTrackIdx - oppGlobal + 52) % 52;
      if (dist >= 1 && dist <= 6 && tok.steps + dist <= MAIN_TRACK_LAST_STEP) {
        threats += 1;
      }
    }
  }
  return threats;
}

function evaluateMove(
  state: LudoGameState,
  playerId: string,
  color: PlayerColor,
  move: LegalMove,
  difficulty: AiDifficulty
): number {
  if (difficulty === 'easy') {
    let base = Math.random() * 40;
    if (move.reachesHome) base += 25;
    if (move.entersBoard) base += 18;
    if (move.captures.length > 0) base += 15;
    return base;
  }

  let score = 0;

  // Reaching final home position is highest value
  if (move.reachesHome) score += 160;

  // Entering the safe home column (steps 51..55)
  if (move.fromSteps <= MAIN_TRACK_LAST_STEP && move.toSteps > MAIN_TRACK_LAST_STEP && !move.reachesHome) {
    score += 95;
  }

  // Capturing opponent tokens
  if (move.captures.length > 0) {
    score += 120 * move.captures.length;
  }

  // Bringing a new token out of the starting yard on a 6
  if (move.entersBoard) {
    score += difficulty === 'hard' ? 85 : 70;
  }

  // Landing on a safe star/start square
  if (move.landsOnSafe && move.toSteps <= MAIN_TRACK_LAST_STEP) {
    score += 48;
  }

  // Forward progress value
  score += Math.max(0, move.toSteps) * (difficulty === 'hard' ? 1.15 : 0.9);

  if (difficulty === 'hard') {
    const fromGlobal = getGlobalTrackIndex(color, move.fromSteps);
    const toGlobal = getGlobalTrackIndex(color, move.toSteps);

    // Reward escaping danger
    if (fromGlobal !== null) {
      const currentThreats = countImmediateThreats(state, playerId, fromGlobal);
      if (currentThreats > 0) {
        score += currentThreats * 52;
      }
      // Mild penalty for vacating a safe square into an exposed square
      if (
        isSafeMainTrackIndex(fromGlobal, state.rules.safeSquaresEnabled) &&
        toGlobal !== null &&
        !isSafeMainTrackIndex(toGlobal, state.rules.safeSquaresEnabled)
      ) {
        score -= 22;
      }
    }

    // Penalize landing within opponent capture range
    if (toGlobal !== null) {
      const landingThreats = countImmediateThreats(state, playerId, toGlobal);
      score -= landingThreats * 58;
    }

    // Slight tie-breaker jitter (keeps games varied without weakening play)
    score += Math.random() * 4;
  } else {
    // Medium difficulty adds slight noise
    score += Math.random() * 14;
  }

  return score;
}

/**
 * Selects a legal move for an AI opponent strictly from `state.legalMoves`.
 * Never inspects or alters dice randomness.
 */
export function chooseAiMove(state: LudoGameState, difficulty: AiDifficulty): LegalMove | null {
  if (state.legalMoves.length === 0) return null;
  if (state.legalMoves.length === 1) return state.legalMoves[0];

  const active = state.players[state.currentTurnIndex];
  let bestMove = state.legalMoves[0];
  let bestScore = -Infinity;

  for (const move of state.legalMoves) {
    const s = evaluateMove(state, active.id, active.color, move, difficulty);
    if (s > bestScore) {
      bestScore = s;
      bestMove = move;
    }
  }

  return bestMove;
}
