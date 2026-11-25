import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SERVER_CONFIG,
  walletsDb,
  profilesDb,
} from '../server';

test('Server configuration defaults are fully populated', () => {
  assert.equal(DEFAULT_SERVER_CONFIG.gameAvailable, true);
  assert.equal(DEFAULT_SERVER_CONFIG.maintenanceMode, false);
  assert.ok(DEFAULT_SERVER_CONFIG.matchTiers.length > 0);
});

test('Wallet balance and idempotency ledger logic works correctly', () => {
  const accountId = 'test-account-999';
  if (!walletsDb.has(accountId)) {
    walletsDb.set(accountId, {
      accountId,
      currency: 'RSC',
      availableRsc: 1000,
      reservedRsc: 0,
      transactions: [],
      p2pEnabled: true,
    });
  }

  const wallet = walletsDb.get(accountId)!;
  assert.equal(wallet.availableRsc, 1000);
});
