# RSS LUDO PRO — Product & Technical Requirements

**Project:** RSS LUDO PRO  
**Repository:** [riyazamra1/RSS-Ludo-Pro](https://github.com/riyazamra1/RSS-Ludo-Pro)  
**Product owner:** Razeen Smart Solution  
**Parent ecosystem:** RSS GAME HUB — Telegram bot [@RSSGamesHubBot](https://t.me/RSSGamesHubBot)  
**Document status:** Living specification  
**Last updated:** 2026-12-14

---

## 1. Product vision

RSS LUDO PRO is a real, fully playable Ludo game delivered through RSS GAME HUB as a Telegram Mini App/web experience. It must support real players, not merely provide game information or a promotional page.

The game should be enjoyable in casual play, support friends and private matches, provide capable AI opponents, and integrate with the shared RSS account and RSS COIN (RSC) ecosystem through trusted server-side services.

## 2. Non-negotiable project constraints

- Continue development in this existing repository: `riyazamra1/RSS-Ludo-Pro`.
- Do not create a replacement repository.
- Do not move the project into or depend on the RSS-Apps-Website repository.
- Integrate the game into RSS GAME HUB and its Telegram Mini App entry point.
- Prefer free-tier infrastructure and avoid introducing paid subscriptions or paid hosting as a requirement.
- RSS Core is the central authority for RSS identity and the RSC ledger. The game must not create an independent authoritative RSC balance.
- Keep offline gameplay available without internet where technically possible.
- Never award transferable RSC for offline matches or unverified results.

## 3. Supported platforms and entry point

### Required
- Responsive web game suitable for mobile and desktop browsers.
- Telegram Mini App launch from `@RSSGamesHubBot`.
- Use the Telegram Mini Apps SDK and validate Telegram `initData` on the server before trusting user identity.
- Preserve a usable browser experience outside Telegram where supported.

### User experience
- Mobile-first layout with touch-friendly controls.
- Desktop layout with mouse and keyboard-friendly interaction.
- Clear loading, connection, matchmaking, room, turn, error, and reconnect states.
- Handle browser refresh, app suspension, temporary network loss, and return to an active match safely.

## 4. Gameplay requirements

### Player count and modes
- Support 2, 3, and 4 players.
- Online quick matchmaking against real players.
- Private rooms with shareable invite/room codes.
- Play with friends.
- AI opponents with Easy, Medium, and Hard difficulty.
- Offline local/pass-and-play mode where possible.
- Allow a human player to play against AI opponents.
- Clearly distinguish online verified matches from offline/local matches.

### Core Ludo rules
- Four tokens per player.
- A token leaves its yard on a six.
- Tokens follow the configured board path and enter their home column.
- Capture opposing tokens when landing on a capturable square; captured tokens return to their yard.
- Safe squares protect tokens from capture.
- Exact roll required to finish when enabled by the rules configuration.
- Configurable extra turns for rolling a six, capturing, and reaching home.
- Enforce the configured consecutive-sixes rule.
- Skip players who have completed all tokens.
- Detect legal moves, no-move turns, match completion, winner, and final rankings consistently.
- Keep the rules configuration explicit and testable; do not silently change regional rule variants.

### Match experience
- Animated dice and token movement with clear legal-move indication.
- Visible current player, turn timer, player status, token progress, and match result.
- Match event/history feedback for rolls, moves, captures, home arrivals, and wins.
- Reconnection to an active online match without resetting or duplicating moves.
- Prevent duplicate actions and stale/out-of-turn commands.

## 5. Player accounts and social features

- Authenticate through Telegram Mini App identity, with RSS account linking supported through RSS Core.
- Use the canonical RSS account ID as the account identity across RSS GAME HUB services.
- Player profile with username/display name, avatar, match statistics, wins/losses, win rate, streaks, and captures.
- Match history with mode, players, placement, duration, and verified status.
- Global and, when supported by trusted relationship data, friends leaderboards.
- Private-room invitations and clear player join/leave/ready states.
- In-game reactions or lightweight social interaction may be added without blocking core gameplay.

## 6. RSS COIN (RSC) requirements

- RSS Core is the sole authoritative ledger for RSC balances and transactions.
- Read balances and submit permitted reservations, refunds, and reward settlements through authenticated server-to-server RSS Core APIs.
- Never trust a client-supplied balance, entry fee, reward, winner, or settlement amount.
- Competitive entry fees must be validated and reserved atomically before a match begins.
- A cancelled or abandoned pre-match queue must release its reservation exactly once.
- Match results must be validated and finalized server-side before rewards are settled.
- Use idempotency keys for every reserve, refund, and reward operation.
- Apply configured payout rules transparently and validate that payout percentages are valid.
- Offline/local matches must never mint, transfer, reserve, or earn transferable RSC.
- P2P transfers, if enabled, must be delegated to RSS Core and must not be implemented as a local game-server ledger.
- Show users clear transaction status and handle failed/unknown settlement states safely; never display a reward as paid before RSS Core confirms it.

## 7. Technical architecture

### Current repository baseline (verified 2026-12-14)
- React 19 + TypeScript + Vite frontend.
- Node.js/Express server with the `ws` WebSocket package.
- Shared TypeScript game engine and board-coordinate logic.
- AI move selection with Easy, Medium, and Hard levels.
- Existing in-memory Maps for profiles, wallets, matches, private rooms, and match history.
- Existing API and WebSocket flows for Telegram sign-in, wallet views/transfers, matchmaking, private rooms, AI matches, game actions, leaderboard, and history.
- Existing `.env.example` names RSS Core, Telegram bot, and app URL configuration variables.
- The repository currently has no root requirements or TODO document.

### Target production architecture
- Keep game rules in a shared, deterministic, independently tested TypeScript game engine.
- Use Cloudflare Workers for the production API/runtime where feasible on the Free plan.
- Use Durable Objects for authoritative per-match state, matchmaking/room coordination, and real-time WebSocket sessions.
- Use D1 for durable player/game metadata and match history where appropriate.
- Use RSS Core for identity authority and all RSC ledger operations.
- Keep client rendering separate from authoritative game decisions.
- Do not introduce a paid database, paid hosting service, or a second RSC ledger without explicit approval.

The current Express/WebSocket and in-memory implementation is a development baseline, not proof that the production Cloudflare architecture or durable persistence is complete.

## 8. Security, integrity, and reliability

- Verify Telegram Mini App `initData` HMAC and freshness on the server. Never authenticate using `initDataUnsafe` alone.
- Remove demo/fallback identities and seeded demo balances from production behavior.
- Authenticate and authorize every REST and WebSocket action against a verified session.
- Derive the acting account from the authenticated session; do not trust arbitrary client-supplied account IDs.
- Protect admin configuration endpoints with explicit admin authorization.
- Validate all payloads, player counts, room membership, match state, turn ownership, legal moves, entry fees, and action rate limits.
- Generate dice results on the authoritative server using a cryptographically secure random source.
- Keep game state authoritative on the server for online matches.
- Prevent duplicate queue entries, duplicate reservations, double payouts, replayed actions, and cross-match message leakage.
- Persist active match state and financial operation references so restarts do not erase matches or corrupt balances.
- Add reconnect tokens/session recovery and clear disconnect/timeout rules.
- Do not expose bot tokens, RSS Core credentials, or other secrets to the browser.
- Add structured logs and operational health checks without logging secrets or sensitive Telegram data.

## 9. Quality and acceptance criteria

A release is not complete merely because the page loads or a build succeeds.

- TypeScript type-check, production build, and automated tests pass.
- Core game-engine tests cover legal/illegal moves, captures, safe squares, exact home, extra turns, consecutive sixes, player elimination, and match completion.
- Integration tests cover quick matchmaking, private-room lifecycle, AI turns, reconnect/disconnect, and multiple simultaneous matches.
- Security tests prove invalid Telegram signatures, unauthorized admin calls, forged account IDs, illegal moves, and duplicate financial actions are rejected.
- RSC integration tests verify reserve/refund/reward idempotency and failure recovery against a test/staging RSS Core environment.
- Offline play works without network and never produces transferable RSC.
- Mobile and desktop layouts are usable and tested.
- No feature is marked complete until its acceptance criteria are implemented and verified.

## 10. Out of scope unless separately approved

- Creating another Ludo repository.
- Using RSS-Apps-Website as the game source repository.
- A separate game-owned RSC wallet or balance database.
- Paid hosting/database services as a mandatory dependency.
- RSC rewards for offline, local, simulated, or unverified games.
- Real-money gambling or cash-out functionality.
