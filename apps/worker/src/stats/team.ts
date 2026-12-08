/**
 * Wallets that aren't independent players (#415). /stats subtracts them from the signers to get the independent count.
 * Public on purpose: docs/independent-wallets.md lists the same addresses, and anyone can check them on the explorer.
 * A teammate adds their own wallet here and in the doc. Until every teammate has, the independent count is an upper bound.
 */
export const TEAM_WALLETS: readonly string[] = [
  "0x24bA066120Dbb76bd6EbF86bc66236E1D9CD7457", // admin (owns the house bots)
  "0x8a3d9aF32cDC25bD4996794116120733c2Db4307", // deployer
  "0x59556d09E63D96FF1053fE065c0f678906f58004", // relayer
  "0x33b62A52e8522816bC6BCE0E9026eD01D622A181", // runner
  "0xd27710cB6166560fe86d0aE4Ad412904F7f15D45", // committer
];
