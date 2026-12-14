# RSS LUDO PRO — Implementation TODO

**Repository:** [riyazamra1/RSS-Ludo-Pro](https://github.com/riyazamra1/RSS-Ludo-Pro)  
**Product:** RSS GAME HUB Telegram Mini App  
**Last updated:** 2026-12-14

This is the working delivery checklist. Items are marked complete only when implementation and verification are demonstrated. Existing UI, types, or mock endpoints do not count as production integration.

## Status legend

- [ ] Not started / not verified
- [x] Implemented and verified
- [!] Existing implementation needs correction or production hardening

## P0 — Security and financial correctness (release blockers)

- [ ] Implement real Telegram `initData` HMAC validation, timestamp/freshness checks, and server-issued authenticated sessions.
- [ ] Remove the fake Telegram user fallback and demo identity from production authentication.
- [ ] Remove seeded demo profiles, demo RSC balances, and automatic welcome-balance creation from production paths.
- [ ] Protect every REST and WebSocket operation with authenticated identity and authorization.
- [ ] Derive account identity from the verified session; reject client-forged `accountId` values.
- [ ] Protect `POST /api/admin/config` with an explicit admin permission check and validate allowed config fields.
- [ ] Replace local/mock wallet and P2P transfer logic with authenticated RSS Core ledger operations.
- [ ] Ensure the game server never creates or stores an authoritative RSC balance.
- [ ] Implement atomic RSC entry-fee reservation, cancellation refund, and verified result settlement through RSS Core.
- [ ] Add idempotency and replay protection for all financial operations; verify retries cannot double-reserve, refund, or pay.
- [ ] Prevent offline/local games from earning, transferring, reserving, or settling RSC.
- [ ] Validate player membership, room ownership, match status, tier, entry fee, turn ownership, and legal actions on every online game command.
- [ ] Add rate limits, payload validation, and safe error handling for REST and WebSocket endpoints.

## P1 — Durable online multiplayer

- [ ] Replace in-memory profile, wallet, match, private-room, and history Maps with durable storage or authoritative RSS Core services as appropriate.
- [ ] Move production match coordination and authoritative live state to Cloudflare Durable Objects.
- [ ] Implement Cloudflare Worker API/WebSocket entry points compatible with the existing client protocol.
- [ ] Add D1 persistence for non-financial game metadata and match history where appropriate.
- [ ] Implement reliable 2–4 player quick matchmaking, including queue expiry, duplicate-queue prevention, cancellation, and disconnect cleanup.
- [ ] Complete private-room lifecycle: create, join, leave, ready, host-only start, capacity enforcement, expiry, and invite sharing.
- [ ] Fix match broadcasting so updates are delivered only to sockets belonging to the relevant match/room.
- [ ] Implement reconnect/resume for a player returning to an active match.
- [ ] Persist match state and financial operation references so server restarts do not silently destroy active games or leave RSC reservations unresolved.
- [ ] Enforce turn deadlines and disconnect timeout behavior on the authoritative server.
- [ ] Test simultaneous matches and concurrent room joins under race conditions.

## P2 — Game rules, AI, and gameplay quality

- [ ] Expand automated tests for all configured Ludo rules and edge cases.
- [ ] Verify 2-, 3-, and 4-player board paths, color assignments, safe squares, and home lanes.
- [ ] Verify capture behavior, multiple tokens on a square, block rules/variants, and any unsupported rule decisions; document the selected rule set.
- [ ] Verify exact-home behavior, extra turns, consecutive sixes, no-legal-move turns, and final rankings.
- [ ] Verify Easy, Medium, and Hard AI decisions and ensure AI turns cannot execute twice or against stale state.
- [ ] Ensure AI matches work reliably for 2, 3, and 4 total players.
- [ ] Verify offline pass-and-play works without a server connection and is always marked unverified/non-rewarding.
- [ ] Add clear turn, legal move, capture, home, timeout, reconnect, and match-result feedback.
- [ ] Verify dice/token animations do not desynchronize the visual board from authoritative game state.
- [ ] Add test coverage for invalid, repeated, stale, and out-of-turn WebSocket messages.

## P3 — RSS GAME HUB and player features

- [ ] Complete Telegram Mini App launch and integration from `@RSSGamesHubBot`.
- [ ] Add RSS Core account linking and use the canonical RSS account ID.
- [ ] Connect profile data and player statistics to durable trusted storage.
- [ ] Connect match history to completed, server-verified match records.
- [ ] Implement global leaderboard from trusted persisted statistics.
- [ ] Implement friends leaderboard only when friend relationships are supplied by an authoritative RSS service.
- [ ] Complete player presence, ready state, private-room invite sharing, and reconnect status.
- [ ] Verify wallet display reads the live RSS Core balance and clearly separates available/reserved amounts.
- [ ] Ensure customization preferences (board, dice, token styles, sound) persist safely where intended.

## P4 — Admin, operations, and release quality

- [ ] Define authorized RSS admin roles and secure admin configuration access.
- [ ] Add configuration validation for allowed player counts, rules, match tiers, entry fees, and payout splits.
- [ ] Add service health/readiness checks and structured operational logs.
- [ ] Add monitoring for active matches, queue wait time, disconnects, failed actions, and RSC settlement failures.
- [ ] Add a reconciliation workflow for pending/unknown RSS Core financial operations.
- [ ] Add automated CI for install, type-check, tests, and production build.
- [ ] Add deployment configuration for the approved Cloudflare Free architecture.
- [ ] Verify secrets are configured only as server-side environment secrets.
- [ ] Test Telegram mobile, standalone mobile browser, and desktop browser layouts.
- [ ] Perform end-to-end tests with multiple real Telegram accounts before public release.
- [ ] Write deployment, environment setup, rollback, and incident recovery documentation.

## Existing repository baseline — verified, not production-complete

The following capabilities/files exist in the current codebase. They must still pass the relevant tests and security requirements above.

- [x] React + TypeScript + Vite application scaffold exists.
- [x] Shared TypeScript Ludo game engine exists.
- [x] Shared board-coordinate logic exists.
- [x] AI move selector exposes Easy, Medium, and Hard difficulty.
- [x] Frontend includes screens/flows for quick match, matchmaking, private rooms, AI setup, offline setup, game, leaderboard, history, wallet, customization, and settings.
- [x] Server code includes WebSocket handlers for matchmaking, private rooms, AI matches, dice rolls, and token moves.
- [x] Server code includes REST routes for health, config, Telegram auth, wallet, transfers, leaderboard, history, and admin config.
- [x] Basic engine and server test files exist.
- [!] Current server stores profiles, wallets, matches, rooms, and history in process-memory Maps; this is not durable production storage.
- [!] Current Telegram auth route does not validate the supplied `initData` signature and accepts a fallback identity.
- [!] Current code seeds a demo profile and demo wallet and creates a default local wallet balance; these must not be used in production.
- [!] Current wallet and transfer routes mutate local in-memory balances instead of using RSS Core.
- [!] Current admin config route has no visible authorization check.
- [!] Current quick-match and private-room flows require authorization, race-condition, and reconnect hardening.
- [!] Current WebSocket broadcast helper sends match updates to every open socket instead of filtering by match membership.
- [!] Current architecture is Express + `ws`; Cloudflare Workers/Durable Objects/D1 production migration is not present in the inspected repository baseline.
- [!] No root `REQUIREMENTS.md` or `TODO.md` existed at the time this checklist was added.

## Release gate

Do not declare RSS LUDO PRO production-ready until all P0 items are complete, the P1 multiplayer/persistence requirements are met, automated tests pass, and an end-to-end match plus RSS Core settlement have been verified. Offline play must remain non-rewarding.
