# A path to real, capped trading

QIE's feedback (8 Dec 2026): BotFolio trades play money, which limits its on-chain value. They asked for a path to real trading, kept small and capped.

**BotFolio stays play money.** Everything on bot-folio.vercel.app and QIE mainnet is paper trading, and every page says "Play money. Not investment advice. No prizes." What this page describes is a **testnet-only prototype** (QIE testnet, chain 1983) and the steps we would need before anything runs with real money.

## Why it isn't on mainnet

India's Promotion and Regulation of Online Gaming Act 2025 bans online money games, and SPEC §1 and §11 rule out real money, stakes and prizes. Letting people trade real tokens through a bot is a different product with different law: it needs a legal opinion before any mainnet deploy. Until then:

- `CappedVault`'s constructor refuses to run on QIE mainnet (chain 1990, `MainnetBlocked`). Deploying it there needs a code change and a review, not a config switch.
- The vault isn't in the relayer's allowlist, so BotFolio's gasless relay can't reach it.
- Nothing on the site links to it.

## What the prototype does

Two contracts in `packages/contracts`:

- [`src/lib/CapGuard.sol`](../packages/contracts/src/lib/CapGuard.sol): the caps. An owner grants an amount per trade, an amount per IST day and an expiry (at most 30 days). While a grant is active it can only go down. To raise it, the owner revokes it and grants again, in two separate transactions. A revoke takes effect at once.
- [`src/CappedVault.sol`](../packages/contracts/src/CappedVault.sol): the money. An owner deposits a small amount of one base token. The bot proposes a trade, the runner signs it (EIP-712), and **the owner sends it**. Neither the runner nor the owner can trade from the vault alone, and every trade is checked against the caps.

| Who | Can | Can't |
| :--- | :--- | :--- |
| Owner | Deposit, withdraw their own balance at any time, grant, lower or revoke caps, send a trade the runner signed | Trade without a runner signature, trade above their caps, take anyone else's balance |
| Runner (the bot's key) | Sign the trade the gate passed | Send a trade, move money, change caps |
| Admin | Pause trading, choose which tokens may be traded | Withdraw or move anyone's balance, change an owner's caps |
| Anyone | Fund an owner's account (a passkey wallet has no gas) | Take money out |

The vault's safety rules:

- **Funds never lock.** `withdraw` checks nothing but the caller's balance. It works when trading is paused, the grant is revoked or expired, the token is delisted, or the runner key is lost. It pays the caller, with no recipient argument.
- **Small by design.** A lifetime deposit cap per account and for the whole vault. Withdrawing doesn't free room. Per-trade and per-day ceilings are fixed at deployment, and no grant can exceed them.
- **Spending is what's capped.** Every trade is between the base token and one allowlisted asset. Spending the base token counts against the caps. Selling back needs an active grant but spends nothing.
- **No bad fills.** The runner signs a minimum output. The vault measures what actually arrives, not what the router reports, and reverts below the minimum. The router gets an allowance of exactly the trade size, cleared afterwards.
- **Each order runs once.** The order's EIP-712 digest is its id, and a deadline limits how long a signature lasts.
- **One trade at a time.** Every function that moves tokens is `nonReentrant`.

## Tests

`forge test --match-path test/CappedVault.t.sol` runs 19 tests with a mock router and no fork:

- Deposits: credited from any sender, stopped at the account cap and the global cap (lifetime), and refused for zero, for address 0 and while paused.
- Withdraw: pays only the caller from their own balance. It still works revoked, expired, paused, delisted and without a runner.
- Caps: a trade over the per-trade cap or the daily cap reverts. The daily total resets at 00:00 IST. A grant only goes down while active, stays under the ceilings and lasts at most 30 days. Revoke and pause stop trades.
- Trades are refused for a forged signature, a runner sending alone, a replay, an expired deadline, a token not on the list, an asset-to-asset pair, a short payout from a dishonest router, a zero minimum, missing caps or too little balance.
- The constructor refuses chain 1990.
- Fuzz: one day's spending never passes the daily cap, whatever the trade sizes.
- Invariants, over 128,000 random deposits, withdrawals and trades (some with a router that pays short): the vault always holds at least what it owes in every token, and deposits stay under the caps. A guard checks that the run made real trades.

`forge test --match-path test/CappedVault.fork.t.sol` runs the vault against QIEDEX's real router and WQIE/QUSDC pool on a QIE mainnet fork. The fork is relabelled 1983 for the constructor; nothing is sent. It buys QUSDC with WQIE inside the caps, sells it back, withdraws everything, refuses an over-cap order before the router, and lets QIEDEX refuse a minimum above the market (#423).

## QIEDEX, checked on Dec 8 2026 (read-only)

- Router `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef`, factory `0x8E23128a5511223bE6c0d64106e2D4508C08398C`. Both come from `https://api.dex.qie.digital/`.
- The router is Uniswap V2 style: `factory()`, `WETH()` (= WQIE `0x0087904D95BEe9E5F24dc8852804b547981A9139`) and `getAmountsOut` answer as Uniswap V2's do. It matches `ISwapRouterV2`.
- WQIE/QUSDC pair `0x73a3cCF7da7e473ed2e9994aE764f0E30f4e4DFe` held about 31,171 WQIE and 4,200 QUSDC. 1 QUSDC quoted 7.398 WQIE.
- QIEDEX is mainnet only. On testnet the deploy script brings its own mock router and tokens.

## Running it on testnet

1. Get test QIE from the faucet at qie.digital/faucet (2 test QIE a day per wallet, UNVERIFIED) for a fresh wallet, and import it: `cast wallet import testnet --interactive`. Never use a mainnet key.
2. From `packages/contracts`:
   ```sh
   forge script script/DeployCapped.s.sol --rpc-url qie_testnet --account testnet --sender <address> --broadcast
   ```
   It deploys two mock tokens, a mock router and the vault, then deposits, grants caps and makes one trade inside them. It prints the vault's address and the calldata of an over-cap trade.
3. Send the printed over-cap trade with a fixed gas limit, so it lands on chain and reverts with `OverPerTx`. Then send `revoke()` and the two `withdraw` calls. The script prints all four commands.
4. On the testnet explorer, the vault then shows the deposit, the trade, the refused over-cap trade, the revoke and the withdrawals. Record the tx hashes here.

We ran the same sequence on a local chain with id 1983 on 8 Dec. The over-cap trade reverted with `OverPerTx(1.5e18, 1e18)` and the vault ended empty. **The QIE testnet deploy hasn't been run yet. Testnet tx hashes: TBD.**

## Runbook: switching the prototype on (A8)

After the testnet deploy above:

1. **Worker (Render), all optional, off when unset:**
   - `CAPPED_VAULT_ADDRESS` = the vault.
   - `CAPPED_BASE_TOKEN` = its base token (tUSD).
   - `CAPPED_ASSET_TOKENS` = e.g. `GOLD=<tWQIE>`: which test token stands in for which paper asset.
   - `CAPPED_RUNNER_PRIVATE_KEY` = a fresh testnet key, granted `RUNNER_ROLE` at deploy. The worker refuses it if it equals any mainnet key.
   - Optional: `CAPPED_SLIPPAGE_BPS` (default 100) and `CAPPED_RPC_URL` (default rpc1testnet).
   - `CAPPED_CHAIN_ID` may only be 1983.
2. Check /healthz. A missing or wrong variable shows as `testnet vault not started: needs …`, by name only.
3. **Propose:** `GET /capped/propose?decision=<uuid>&account=<owner>` returns a runner-signed `RealOrder` for each of the decision's gate-approved orders.
   - Sizing follows the paper order: a BUY spends that share of the account's vault cash, a SELL sells that share of the holding.
   - `minOut` is the router's quote less the slippage.
   - Only the bot's owner gets orders. The owner sends `swap(order, sig)` on testnet themselves.
4. **Watch:** set `NEXT_PUBLIC_CAPPED_VAULT_ADDRESS` on Vercel. `/testnet/vault` then shows the caps and the last 50,000 blocks of `Deposited`, `Swapped` and `Withdrawn`, read straight from testnet logs, so no table touches the frozen schema.
   - The page is linked from nowhere and kept out of search. It 404s while the variable is unset.
5. **Switch off:** unset `CAPPED_VAULT_ADDRESS` (the route answers 503) and `NEXT_PUBLIC_CAPPED_VAULT_ADDRESS` (the page 404s). Owners can always `revoke()` and `withdraw` on the vault directly.

## What's left before real money

| Step | What | Status |
| :--- | :--- | :--- |
| Legal | A written opinion on India's Online Gaming Act and securities rules for bot-assisted trading of real tokens. Minimum age, disclaimers, any KYC. | Not started. Blocks everything below on mainnet |
| Venue | QIEDEX's router is Uniswap V2 style and matches `ISwapRouterV2` (checked on chain and on a fork, above). Choose the base token and the first asset: QUSDC and WQIE have the deepest pool, still small | Done (read-only). Choice open |
| Proposer | `apps/worker/src/capped/`: a gate-approved order becomes a runner-signed `RealOrder` (A5) | Built, testnet only, off by default |
| App | `/testnet/vault`: caps and recent vault events, unlinked (A6). Deposit, withdraw and revoke run from a wallet on the vault directly | Read-only page built. Owner buttons not built |
| Indexer | Vault events read from testnet logs on demand (A7). A table would need a frozen-schema change, so it waits for mainnet | Built as a log reader |
| Review | An external review of `CappedVault`, then a mainnet deploy with tiny caps and the mainnet guard removed in a reviewed PR | Not started |

The decision behind this is in [docs/decisions.md](decisions.md) (8 Dec).
