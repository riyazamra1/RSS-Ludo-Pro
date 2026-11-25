import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatchState,
  applyDiceRoll,
  applyTokenMove,
  getLegalMoves,
} from './ludoEngine';

test('Ludo Engine initialization creates correct 4-player match', () => {
  const match = createMatchState({
    matchId: 'test-match-1',
    mode: 'quick_match',
    tier: 'competitive',
    entryFeeRsc: 50,
    players: [
      { id: 'p1', username: 'Razeen', avatarSeed: 'raz' },
      { id: 'p2', username: 'Secure', avatarSeed: 'sec' },
      { id: 'p3', username: 'Solution', avatarSeed: 'sol' },
      { id: 'p4', username: 'BotAI', avatarSeed: 'bot', isAi: true, aiDifficulty: 'medium' },
    ],
  });

  assert.equal(match.players.length, 4);
  assert.equal(match.status, 'in_progress');
  assert.equal(match.entryFeeRsc, 50);
  assert.equal(match.rewardPoolRsc, 200);
  assert.equal(match.players[0].tokens.length, 4);
  assert.equal(match.players[0].tokens[0].steps, -1);
});

test('Dice roll of 6 allows token to leave starting yard', () => {
  const match = createMatchState({
    matchId: 'test-match-2',
    mode: 'quick_match',
    tier: 'free',
    entryFeeRsc: 0,
    players: [
      { id: 'p1', username: 'Player1', avatarSeed: 'p1' },
      { id: 'p2', username: 'Player2', avatarSeed: 'p2' },
    ],
  });

  const { state: rolledState } = applyDiceRoll(match, 'p1', 6);
  assert.equal(rolledState.currentDice, 6);
  assert.equal(rolledState.phase, 'waiting_move');
  assert.ok(rolledState.legalMoves.length > 0);
  assert.equal(rolledState.legalMoves[0].fromSteps, -1);
  assert.equal(rolledState.legalMoves[0].toSteps, 0);

  const { state: movedState } = applyTokenMove(rolledState, 'p1', rolledState.legalMoves[0].tokenId);
  const movedPlayer = movedState.players[0];
  assert.equal(movedPlayer.tokens[rolledState.legalMoves[0].tokenId].steps, 0);
});

test('Exact home roll rule works correctly', () => {
  const match = createMatchState({
    matchId: 'test-match-3',
    mode: 'offline_local',
    tier: 'free',
    entryFeeRsc: 0,
    players: [
      { id: 'p1', username: 'Alice', avatarSeed: 'a' },
      { id: 'p2', username: 'Bob', avatarSeed: 'b' },
    ],
  });

  // Manually place player 1 token at step 53 (2 steps away from finish 56)
  match.players[0].tokens[0].steps = 53;
  match.phase = 'waiting_roll';

  const { state: roll5 } = applyDiceRoll(match, 'p1', 5);
  // Rolling 5 when 3 steps away exceeds finish 56 with exactHomeRoll = true -> 0 legal moves -> auto pass
  assert.equal(roll5.legalMoves.length, 0);

  // Reset phase and test exact roll of 3
  match.phase = 'waiting_roll';
  match.players[0].tokens[0].steps = 53;
  const { state: roll3 } = applyDiceRoll(match, 'p1', 3);
  assert.equal(roll3.legalMoves.length, 1);
  assert.equal(roll3.legalMoves[0].toSteps, 56);
  assert.equal(roll3.legalMoves[0].reachesHome, true);
});
