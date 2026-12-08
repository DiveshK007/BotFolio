# Independent wallets

QIE asked how many real players BotFolio has, apart from us. This page says how we count them, and lists the wallets we leave out.

## The definition

An **independent wallet** has signed at least one user action on QIE mainnet and isn't on the team list below.

A user action is one of the seven [`/stats`](https://bot-folio.vercel.app/stats) counts: create a bot, approve a new version, correct a call, approve a big move, make a Daily Call, send a challenge, accept a challenge. The wallet is the one each contract checked as the signer (`_msgSender`, the bot's owner), never the relayer that paid the gas. House bots never count, because the admin key owns them.

`/stats` shows the independent count next to all signers. The leaderboards show it with the number of bots those wallets created.

## The team list

These wallets are subtracted. The same list is in [`apps/worker/src/stats/team.ts`](../apps/worker/src/stats/team.ts), which is what `/stats` reads.

| Wallet | Role |
| :--- | :--- |
| `0x24bA066120Dbb76bd6EbF86bc66236E1D9CD7457` | Admin. Owns the three house bots. |
| `0x8a3d9aF32cDC25bD4996794116120733c2Db4307` | Deployer |
| `0x59556d09E63D96FF1053fE065c0f678906f58004` | Relayer. Pays gas for signed requests and never signs a user action. |
| `0x33b62A52e8522816bC6BCE0E9026eD01D622A181` | Runner. Sends trade batches. |
| `0xd27710cB6166560fe86d0aE4Ad412904F7f15D45` | Committer. Closes seasons and settles Daily Calls. |

No teammate's own wallet is on the list yet. Bots are made with passkey wallets that hold no funds, so the chain can't tell us whose they are. **Until every teammate has listed theirs, the independent count is an upper bound.**

## Adding your wallet

If you're on the team and you've signed anything on BotFolio, add your wallet in one PR to both places:

1. A line in `TEAM_WALLETS` in `apps/worker/src/stats/team.ts`.
2. A row in the table above, with your role.

Your wallet is the one after "Signed in as" on `/me` (hover it for the full address). Merging the PR redeploys the worker, and `/stats` updates within a minute.

## Checking it yourself

- Every count comes from contract events, so anyone can recount it on the [QIE explorer](https://mainnet.qie.digital). The `/stats` page lists the event behind each action.
- `GET https://botfolio-worker.onrender.com/stats` returns `userSigned.signers`, `userSigned.independent` and `userSigned.independentBots`.
- The test `apps/worker/test/stats/route.test.ts` checks that a listed wallet drops out of the independent count whatever its letter case, and that system transactions never count as users.
