// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Script, console2} from "forge-std/Script.sol";
import {CappedVault} from "../src/CappedVault.sol";
import {MockRouter, MockToken} from "../test/CappedVault.t.sol";

/// TESTNET ONLY (#416, docs/real-trading-path.md). Deploys the CappedVault prototype on QIE testnet (1983) with
/// two mock tokens and a mock router, then runs the happy path: deposit, grant, one trade inside the caps.
/// It prints an over-cap trade for you to send by hand, so the explorer shows the vault refusing it (OverPerTx).
///
/// The sending wallet is admin, runner and owner at once: fine for a demo, never for real use.
/// This script never reads a private key. Pass a funded testnet wallet (faucet: qie.digital/faucet):
///   forge script script/DeployCapped.s.sol --rpc-url qie_testnet --account <name> --sender <address> --broadcast
contract DeployCapped is Script {
    uint256 internal constant QIE_TESTNET = 1983;
    // Placeholder caps in mock-token units. Keep the whole vault tiny.
    uint256 internal constant ACCOUNT_CAP = 5e18;
    uint256 internal constant GLOBAL_CAP = 50e18;
    uint128 internal constant MAX_PER_TX = 1e18;
    uint128 internal constant MAX_PER_DAY = 2e18;

    function run() external {
        require(block.chainid == QIE_TESTNET, "DeployCapped: QIE testnet (1983) only");
        address me = msg.sender;

        vm.startBroadcast(me);
        MockToken usd = new MockToken("tUSD");
        MockToken wqie = new MockToken("tWQIE");
        MockRouter router = new MockRouter();
        address[] memory assets = new address[](1);
        assets[0] = address(wqie);
        CappedVault vault = new CappedVault(
            me, me, IERC20(address(usd)), router, ACCOUNT_CAP, GLOBAL_CAP, MAX_PER_TX, MAX_PER_DAY, assets
        );

        usd.mint(me, 3e18);
        usd.approve(address(vault), 3e18);
        vault.deposit(me, 3e18);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 7 days));
        CappedVault.RealOrder memory ok = _order(me, address(usd), address(wqie), 0.5e18, 600);
        vault.swap(ok, _sign(me, vault.hashOrder(ok)));
        vm.stopBroadcast();

        // Over the 1e18 per-trade cap. It lives a day so there's time to send it before revoking.
        CappedVault.RealOrder memory over = _order(me, address(usd), address(wqie), 1.5e18, 1 days);
        bytes memory overCall = abi.encodeCall(CappedVault.swap, (over, _sign(me, vault.hashOrder(over))));

        console2.log("tUSD       ", address(usd));
        console2.log("tWQIE      ", address(wqie));
        console2.log("MockRouter ", address(router));
        console2.log("CappedVault", address(vault));
        console2.log("Next, in this order (each is its own tx on the explorer):");
        console2.log("1. Over-cap trade, forced on chain so it reverts with OverPerTx:");
        console2.log(
            "   cast send <vault> <calldata below> --gas-limit 300000 --rpc-url qie_testnet --account <name>"
        );
        console2.logBytes(overCall);
        console2.log("2. cast send <vault> 'revoke()' --rpc-url qie_testnet --account <name>");
        console2.log(
            "3. cast send <vault> 'withdraw(address,uint256)' <tUSD> 2500000000000000000 --rpc-url qie_testnet --account <name>"
        );
        console2.log(
            "4. cast send <vault> 'withdraw(address,uint256)' <tWQIE> 500000000000000000 --rpc-url qie_testnet --account <name>"
        );
    }

    function _order(address me, address tokenIn, address tokenOut, uint256 amountIn, uint256 ttl)
        internal
        view
        returns (CappedVault.RealOrder memory)
    {
        return CappedVault.RealOrder({
            account: me,
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            amountIn: amountIn,
            minOut: amountIn - amountIn / 100,
            decisionId: keccak256(abi.encode("testnet demo", amountIn)),
            deadline: uint64(block.timestamp + ttl)
        });
    }

    function _sign(address signer, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signer, digest);
        return abi.encodePacked(r, s, v);
    }
}
