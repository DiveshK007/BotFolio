// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {CappedVault} from "../src/CappedVault.sol";
import {ISwapRouterV2} from "../src/interfaces/ISwapRouterV2.sol";
import {CapGuard} from "../src/lib/CapGuard.sol";
import {IstTime} from "../src/lib/IstTime.sol";

contract MockToken is ERC20 {
    constructor(string memory symbol) ERC20(symbol, symbol) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Pays `amountIn * rate / 1e18` of path[1]. `honest = false` ignores amountOutMin, so the vault's own
/// output check is what stops a short payout.
contract MockRouter is ISwapRouterV2 {
    uint256 public rate = 1e18;
    bool public honest = true;

    function set(uint256 rate_, bool honest_) external {
        (rate, honest) = (rate_, honest_);
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256
    ) external returns (uint256[] memory amounts) {
        IERC20(path[0]).transferFrom(msg.sender, address(this), amountIn);
        uint256 out = amountIn * rate / 1e18;
        require(!honest || out >= amountOutMin, "INSUFFICIENT_OUTPUT_AMOUNT");
        MockToken(path[1]).mint(to, out);
        amounts = new uint256[](2);
        (amounts[0], amounts[1]) = (amountIn, out);
    }
}

abstract contract VaultFixture is Test {
    uint256 internal constant ACCOUNT_CAP = 5e18;
    uint256 internal constant GLOBAL_CAP = 12e18;
    uint128 internal constant MAX_PER_TX = 1e18;
    uint128 internal constant MAX_PER_DAY = 2e18;

    MockToken internal usd = new MockToken("tUSD");
    MockToken internal wqie = new MockToken("tWQIE");
    MockToken internal other = new MockToken("tOTHER");
    MockRouter internal router = new MockRouter();
    CappedVault internal vault;

    address internal admin = makeAddr("admin");
    address internal runner;
    uint256 internal runnerPk;
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    uint256 internal nonce;

    function setUp() public virtual {
        vm.warp(1_765_000_000);
        (runner, runnerPk) = makeAddrAndKey("runner");
        address[] memory assets = new address[](1);
        assets[0] = address(wqie);
        vault = new CappedVault(
            admin,
            runner,
            IERC20(address(usd)),
            router,
            ACCOUNT_CAP,
            GLOBAL_CAP,
            MAX_PER_TX,
            MAX_PER_DAY,
            assets
        );
        for (uint256 i; i < 2; ++i) {
            address who = i == 0 ? alice : bob;
            usd.mint(who, 100e18);
            vm.prank(who);
            usd.approve(address(vault), type(uint256).max);
        }
    }

    function _deposit(address who, uint256 amount) internal {
        vm.prank(who);
        vault.deposit(who, amount);
    }

    function _grant(address who) internal {
        vm.prank(who);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 7 days));
    }

    function _order(address who, address tokenIn, address tokenOut, uint256 amountIn)
        internal
        returns (CappedVault.RealOrder memory)
    {
        return CappedVault.RealOrder({
            account: who,
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            amountIn: amountIn,
            minOut: amountIn - amountIn / 100, // 1 % slippage, never 0
            decisionId: keccak256(abi.encode(++nonce)),
            deadline: uint64(block.timestamp + 10 minutes)
        });
    }

    function _sign(CappedVault.RealOrder memory o, uint256 pk) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, vault.hashOrder(o));
        return abi.encodePacked(r, s, v);
    }

    function _swap(CappedVault.RealOrder memory o) internal returns (uint256) {
        bytes memory sig = _sign(o, runnerPk);
        vm.prank(o.account);
        return vault.swap(o, sig);
    }

    function _buy(address who, uint256 amountIn) internal returns (uint256) {
        return _swap(_order(who, address(usd), address(wqie), amountIn));
    }
}

contract CappedVaultTest is VaultFixture {
    // 1. Deposits
    function test_depositCreditsTheAccountFromAnySender() public {
        vm.expectEmit(address(vault));
        emit CappedVault.Deposited(alice, bob, 2e18);
        vm.prank(bob);
        vault.deposit(alice, 2e18);
        assertEq(vault.balanceOf(alice, address(usd)), 2e18);
        assertEq(vault.balanceOf(bob, address(usd)), 0);
        assertEq(vault.depositedFor(alice), 2e18);
        assertEq(usd.balanceOf(address(vault)), 2e18);
    }

    // 2. Deposit caps, lifetime: withdrawing doesn't free room
    function test_depositStopsAtTheAccountCapAndTheGlobalCap() public {
        _deposit(alice, ACCOUNT_CAP);
        vm.prank(alice);
        vault.withdraw(address(usd), ACCOUNT_CAP);
        vm.expectRevert(
            abi.encodeWithSelector(CappedVault.OverAccountCap.selector, ACCOUNT_CAP + 1, ACCOUNT_CAP)
        );
        _deposit(alice, 1);

        _deposit(bob, ACCOUNT_CAP);
        address carol = makeAddr("carol");
        vm.expectRevert(
            abi.encodeWithSelector(CappedVault.OverGlobalCap.selector, 2 * ACCOUNT_CAP + 3e18, GLOBAL_CAP)
        );
        vm.prank(bob);
        vault.deposit(carol, 3e18);
    }

    function test_depositRejectsZeroAndPause() public {
        vm.expectRevert(CappedVault.ZeroAmount.selector);
        _deposit(alice, 0);
        vm.expectRevert(CappedVault.ZeroAccount.selector);
        vm.prank(alice);
        vault.deposit(address(0), 1e18);
        vm.prank(admin);
        vault.setPaused(true);
        vm.expectRevert(CappedVault.IsPaused.selector);
        _deposit(alice, 1e18);
    }

    // 3. Withdraw pays the caller from their own balance only
    function test_withdrawIsOwnerOnlyAndPaysTheOwner() public {
        _deposit(alice, 3e18);
        vm.expectRevert(abi.encodeWithSelector(CappedVault.InsufficientBalance.selector, 0, 1e18));
        vm.prank(bob);
        vault.withdraw(address(usd), 1e18);

        uint256 before = usd.balanceOf(alice);
        vm.prank(alice);
        vault.withdraw(address(usd), 3e18);
        assertEq(usd.balanceOf(alice), before + 3e18);
        assertEq(vault.balanceOf(alice, address(usd)), 0);
    }

    // 4. Funds never lock
    function test_withdrawWorksRevokedExpiredPausedAndWithoutARunner() public {
        _deposit(alice, 4e18);
        _grant(alice);
        _buy(alice, 1e18);
        vm.prank(alice);
        vault.revoke();
        vm.warp(block.timestamp + 60 days);
        vm.startPrank(admin);
        vault.setPaused(true);
        vault.setTokenAllowed(address(wqie), false);
        vault.revokeRole(vault.RUNNER_ROLE(), runner);
        vm.stopPrank();

        vm.startPrank(alice);
        vault.withdraw(address(usd), 3e18);
        vault.withdraw(address(wqie), 1e18);
        vm.stopPrank();
        assertEq(wqie.balanceOf(alice), 1e18);
        assertEq(usd.balanceOf(address(vault)), 0);
    }

    // 5. Per-trade and per-day caps
    function test_swapStopsOverPerTxAndOverPerDay() public {
        _deposit(alice, 5e18);
        _grant(alice);
        CappedVault.RealOrder memory big = _order(alice, address(usd), address(wqie), MAX_PER_TX + 1);
        bytes memory sig = _sign(big, runnerPk);
        vm.expectRevert(abi.encodeWithSelector(CapGuard.OverPerTx.selector, MAX_PER_TX + 1, MAX_PER_TX));
        vm.prank(alice);
        vault.swap(big, sig);

        _buy(alice, 1e18);
        _buy(alice, 1e18);
        CappedVault.RealOrder memory third = _order(alice, address(usd), address(wqie), 1);
        sig = _sign(third, runnerPk);
        vm.expectRevert(abi.encodeWithSelector(CapGuard.OverPerDay.selector, MAX_PER_DAY + 1, MAX_PER_DAY));
        vm.prank(alice);
        vault.swap(third, sig);
    }

    // 6. The daily total resets at 00:00 IST
    function test_perDayResetsAtTheNextIstDay() public {
        _deposit(alice, 5e18);
        _grant(alice);
        _buy(alice, 1e18);
        _buy(alice, 1e18);
        assertEq(vault.spentToday(alice), 2e18);

        uint256 nextDay = IstTime.timeAt(IstTime.dayOf(block.timestamp) + 1, 0);
        vm.warp(nextDay - 1);
        CappedVault.RealOrder memory early = _order(alice, address(usd), address(wqie), 1);
        bytes memory sig = _sign(early, runnerPk);
        vm.expectRevert(abi.encodeWithSelector(CapGuard.OverPerDay.selector, MAX_PER_DAY + 1, MAX_PER_DAY));
        vm.prank(alice);
        vault.swap(early, sig);

        vm.warp(nextDay);
        assertEq(vault.spentToday(alice), 0);
        _buy(alice, 1e18);
        assertEq(vault.spentToday(alice), 1e18);
    }

    // 7. Every way a trade can be refused
    function test_swapRefusesABadSignatureADeadlineAndAReplay() public {
        _deposit(alice, 5e18);
        _grant(alice);
        CappedVault.RealOrder memory o = _order(alice, address(usd), address(wqie), 1e18);
        (, uint256 strangerPk) = makeAddrAndKey("stranger");
        bytes memory forged = _sign(o, strangerPk);
        vm.expectRevert(CappedVault.BadRunnerSig.selector);
        vm.prank(alice);
        vault.swap(o, forged);

        bytes memory sig = _sign(o, runnerPk);
        vm.expectRevert(CappedVault.NotAccountOwner.selector); // the runner alone can't trade
        vm.prank(runner);
        vault.swap(o, sig);

        vm.prank(alice);
        vault.swap(o, sig);
        vm.expectRevert(CappedVault.OrderUsed.selector);
        vm.prank(alice);
        vault.swap(o, sig);

        CappedVault.RealOrder memory late = _order(alice, address(usd), address(wqie), 1e17);
        sig = _sign(late, runnerPk);
        vm.warp(late.deadline + 1);
        vm.expectRevert(CappedVault.OrderExpired.selector);
        vm.prank(alice);
        vault.swap(late, sig);
    }

    function test_swapRefusesOffListTokensBadPairsAndAShortPayout() public {
        _deposit(alice, 5e18);
        _grant(alice);
        CappedVault.RealOrder memory o = _order(alice, address(usd), address(other), 1e17);
        bytes memory sig = _sign(o, runnerPk);
        vm.expectRevert(abi.encodeWithSelector(CappedVault.TokenNotAllowed.selector, address(other)));
        vm.prank(alice);
        vault.swap(o, sig);

        vm.prank(admin);
        vault.setTokenAllowed(address(other), true);
        o = _order(alice, address(wqie), address(other), 1e17); // neither side is the base token
        sig = _sign(o, runnerPk);
        vm.expectRevert(CappedVault.BadPair.selector);
        vm.prank(alice);
        vault.swap(o, sig);

        router.set(0.5e18, false); // pays half and ignores amountOutMin
        o = _order(alice, address(usd), address(wqie), 1e18);
        sig = _sign(o, runnerPk);
        vm.expectRevert(abi.encodeWithSelector(CappedVault.LowOutput.selector, 0.5e18, o.minOut));
        vm.prank(alice);
        vault.swap(o, sig);

        o.minOut = 0;
        sig = _sign(o, runnerPk);
        vm.expectRevert(CappedVault.ZeroAmount.selector);
        vm.prank(alice);
        vault.swap(o, sig);
    }

    function test_swapNeedsCapsAndTheMoney() public {
        _deposit(alice, 5e17);
        CappedVault.RealOrder memory o = _order(alice, address(usd), address(wqie), 5e17);
        bytes memory sig = _sign(o, runnerPk);
        vm.expectRevert(CapGuard.NoActiveCaps.selector);
        vm.prank(alice);
        vault.swap(o, sig);

        _grant(alice);
        o = _order(alice, address(usd), address(wqie), 6e17);
        sig = _sign(o, runnerPk);
        vm.expectRevert(abi.encodeWithSelector(CappedVault.InsufficientBalance.selector, 5e17, 6e17));
        vm.prank(alice);
        vault.swap(o, sig);
    }

    function test_sellingBackNeedsActiveCapsButSpendsNone() public {
        _deposit(alice, 5e18);
        _grant(alice);
        uint256 got = _buy(alice, 1e18);
        assertEq(vault.balanceOf(alice, address(wqie)), got);
        uint256 back = _swap(_order(alice, address(wqie), address(usd), got));
        assertEq(back, got);
        assertEq(vault.spentToday(alice), 1e18);
        assertEq(vault.balanceOf(alice, address(usd)), 5e18);

        uint256 more = _buy(alice, 1e18);
        vm.prank(alice);
        vault.revoke();
        CappedVault.RealOrder memory o = _order(alice, address(wqie), address(usd), more);
        bytes memory sig = _sign(o, runnerPk);
        vm.expectRevert(CapGuard.NoActiveCaps.selector);
        vm.prank(alice);
        vault.swap(o, sig);
    }

    // 8. Grants: lower-only while active, ceilings, revoke
    function test_capsOnlyGoDownWhileActive() public {
        _grant(alice);
        vm.startPrank(alice);
        vm.expectRevert(CapGuard.CapsActive.selector);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 1 days));
        vm.expectRevert(CapGuard.CannotRaise.selector);
        vault.lowerCaps(MAX_PER_TX, MAX_PER_DAY + 1, uint64(block.timestamp + 1 days));
        vm.expectRevert(CapGuard.CannotRaise.selector);
        vault.lowerCaps(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 8 days));
        vault.lowerCaps(1e17, 5e17, uint64(block.timestamp + 1 days));
        (uint128 perTx, uint128 perDay,,) = vault.capsOf(alice);
        assertEq(perTx, 1e17);
        assertEq(perDay, 5e17);

        vault.revoke();
        assertFalse(vault.capsActive(alice));
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 1 days)); // a fresh grant after revoking
        vm.stopPrank();
        assertTrue(vault.capsActive(alice));
    }

    function test_grantsStayUnderTheCeilings() public {
        uint64 week = uint64(block.timestamp + 7 days);
        vm.startPrank(alice);
        vm.expectRevert(CapGuard.BadCaps.selector);
        vault.grant(MAX_PER_TX + 1, MAX_PER_DAY, week);
        vm.expectRevert(CapGuard.BadCaps.selector);
        vault.grant(MAX_PER_TX, MAX_PER_DAY + 1, week);
        vm.expectRevert(CapGuard.BadCaps.selector);
        vault.grant(MAX_PER_TX, MAX_PER_TX - 1, week);
        vm.expectRevert(CapGuard.BadCaps.selector);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 31 days));
        vm.expectRevert(CapGuard.BadCaps.selector);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp));
        vm.stopPrank();
    }

    function test_pauseAndRevokeStopTrades() public {
        _deposit(alice, 5e18);
        _grant(alice);
        CappedVault.RealOrder memory o = _order(alice, address(usd), address(wqie), 1e17);
        bytes memory sig = _sign(o, runnerPk);
        vm.prank(admin);
        vault.setPaused(true);
        vm.expectRevert(CappedVault.IsPaused.selector);
        vm.prank(alice);
        vault.swap(o, sig);

        vm.prank(admin);
        vault.setPaused(false);
        vm.prank(alice);
        vault.revoke();
        vm.expectRevert(CapGuard.NoActiveCaps.selector);
        vm.prank(alice);
        vault.swap(o, sig);
    }

    function test_onlyTheAdminPausesOrListsTokens() public {
        vm.startPrank(alice);
        vm.expectRevert();
        vault.setPaused(true);
        vm.expectRevert();
        vault.setTokenAllowed(address(other), true);
        vm.stopPrank();
    }

    function test_refusesToDeployOnQieMainnet() public {
        vm.chainId(1990);
        vm.expectRevert(CappedVault.MainnetBlocked.selector);
        new CappedVault(admin, runner, IERC20(address(usd)), router, 1, 1, 1, 1, new address[](0));
    }

    // 9. Fuzz: whatever the trade sizes, one day's spending never passes perDay
    function testFuzz_oneDayNeverPassesPerDay(uint128[6] memory sizes) public {
        _deposit(alice, ACCOUNT_CAP);
        _grant(alice);
        for (uint256 i; i < sizes.length; ++i) {
            uint256 amount = bound(sizes[i], 1, MAX_PER_TX);
            CappedVault.RealOrder memory o = _order(alice, address(usd), address(wqie), amount);
            bytes memory sig = _sign(o, runnerPk);
            vm.prank(alice);
            try vault.swap(o, sig) {} catch {}
            assertLe(vault.spentToday(alice), MAX_PER_DAY);
        }
    }
}

/// Random deposits, withdrawals and trades by two owners, with a router that sometimes pays short.
contract VaultHandler is Test {
    CappedVault internal vault;
    MockRouter internal router;
    address[2] internal owners;
    address internal usd;
    address internal wqie;
    uint256 internal runnerPk;
    uint256 internal n;
    uint256 public swaps;

    constructor(CappedVault v, MockRouter r, address[2] memory who, address usd_, address wqie_, uint256 pk) {
        (vault, router, owners, usd, wqie, runnerPk) = (v, r, who, usd_, wqie_, pk);
    }

    function deposit(uint256 who, uint256 amount) external {
        address o = owners[who % 2];
        vm.prank(o);
        try vault.deposit(o, bound(amount, 1, 3e18)) {} catch {}
    }

    function withdraw(uint256 who, bool asset, uint256 amount) external {
        address o = owners[who % 2];
        address token = asset ? wqie : usd;
        vm.prank(o);
        try vault.withdraw(token, bound(amount, 1, 3e18)) {} catch {}
    }

    function trade(uint256 who, bool sell, uint256 amount, uint256 rate) external {
        address o = owners[who % 2];
        router.set(bound(rate, 0.5e18, 2e18), rate % 3 != 0);
        uint256 amountIn = bound(amount, 1, 1e18);
        CappedVault.RealOrder memory order = CappedVault.RealOrder({
            account: o,
            tokenIn: sell ? wqie : usd,
            tokenOut: sell ? usd : wqie,
            amountIn: amountIn,
            minOut: amountIn / 2 + 1,
            decisionId: keccak256(abi.encode(++n)),
            deadline: uint64(block.timestamp + 600)
        });
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(runnerPk, vault.hashOrder(order));
        vm.prank(o);
        try vault.swap(order, abi.encodePacked(r, s, v)) {
            ++swaps;
        } catch {}
    }

    function nextDay() external {
        vm.warp(block.timestamp + 1 days);
    }
}

contract CappedVaultInvariantTest is StdInvariant, VaultFixture {
    VaultHandler internal handler;

    function setUp() public override {
        super.setUp();
        vm.prank(alice);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 30 days));
        vm.prank(bob);
        vault.grant(MAX_PER_TX, MAX_PER_DAY, uint64(block.timestamp + 30 days));
        handler = new VaultHandler(vault, router, [alice, bob], address(usd), address(wqie), runnerPk);
        targetContract(address(handler));
    }

    /// The vault always holds at least what it owes, in every token.
    function invariant_balancesNeverExceedHoldings() public view {
        assertLe(
            vault.balanceOf(alice, address(usd)) + vault.balanceOf(bob, address(usd)),
            usd.balanceOf(address(vault))
        );
        assertLe(
            vault.balanceOf(alice, address(wqie)) + vault.balanceOf(bob, address(wqie)),
            wqie.balanceOf(address(vault))
        );
    }

    /// The run made real trades, so the invariants above weren't checked on an idle vault.
    function afterInvariant() public view {
        assertGt(handler.swaps(), 0);
    }

    function invariant_depositsStayUnderTheCaps() public view {
        assertLe(vault.depositedFor(alice), ACCOUNT_CAP);
        assertLe(vault.depositedFor(bob), ACCOUNT_CAP);
        assertLe(vault.totalDeposited(), GLOBAL_CAP);
    }
}
