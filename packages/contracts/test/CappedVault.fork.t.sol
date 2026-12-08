// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {CappedVault} from "../src/CappedVault.sol";
import {CapGuard} from "../src/lib/CapGuard.sol";
import {ISwapRouterV2} from "../src/interfaces/ISwapRouterV2.sol";
import {ForkTest} from "./utils/ForkTest.sol";

interface IQiedexRouter is ISwapRouterV2 {
    function factory() external view returns (address);
    function WETH() external view returns (address);
    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory);
}

interface IWQIE is IERC20 {
    function deposit() external payable;
}

/// A4 (#423): CappedVault against QIEDEX's real router and pools, on a QIE mainnet fork.
///
/// The constructor refuses chain 1990, so the fork is relabelled 1983 before the deploy. That changes only
/// `block.chainid`: the router, the WQIE/QUSDC pool and their state are mainnet's. Nothing here is sent anywhere.
/// The pool is small (~$4k of QUSDC on Dec 8 2026), so the swaps are a few QIE.
contract CappedVaultForkTest is ForkTest {
    IQiedexRouter internal constant ROUTER = IQiedexRouter(0x08cd2e72e156D8563B4351eb4065C262A9f553Ef);
    address internal constant FACTORY = 0x8E23128a5511223bE6c0d64106e2D4508C08398C;
    IWQIE internal constant WQIE = IWQIE(0x0087904D95BEe9E5F24dc8852804b547981A9139);
    IERC20 internal constant QUSDC = IERC20(0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5);

    CappedVault internal vault;
    address internal runner;
    uint256 internal runnerPk;
    address internal alice = makeAddr("alice");
    uint256 internal nonce;

    function setUp() public override {
        super.setUp();
        vm.chainId(1983);
        (runner, runnerPk) = makeAddrAndKey("runner");
        address[] memory assets = new address[](1);
        assets[0] = address(QUSDC);
        vault =
            new CappedVault(makeAddr("admin"), runner, WQIE, ROUTER, 100e18, 1000e18, 10e18, 20e18, assets);
        vm.deal(alice, 50 ether);
        vm.startPrank(alice);
        WQIE.deposit{value: 50 ether}();
        WQIE.approve(address(vault), type(uint256).max);
        vault.deposit(alice, 30e18);
        vault.grant(10e18, 20e18, uint64(block.timestamp + 7 days));
        vm.stopPrank();
    }

    function _path(address a, address b) internal pure returns (address[] memory p) {
        p = new address[](2);
        (p[0], p[1]) = (a, b);
    }

    function _order(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut)
        internal
        returns (CappedVault.RealOrder memory)
    {
        return CappedVault.RealOrder({
            account: alice,
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            amountIn: amountIn,
            minOut: minOut,
            decisionId: keccak256(abi.encode(++nonce)),
            deadline: uint64(block.timestamp + 10 minutes)
        });
    }

    function _swap(CappedVault.RealOrder memory o) internal returns (uint256) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(runnerPk, vault.hashOrder(o));
        vm.prank(alice);
        return vault.swap(o, abi.encodePacked(r, s, v));
    }

    function _quote(address a, address b, uint256 amountIn) internal view returns (uint256) {
        return ROUTER.getAmountsOut(amountIn, _path(a, b))[1];
    }

    function test_routerIsUniswapV2Style() public view {
        assertEq(ROUTER.factory(), FACTORY);
        assertEq(ROUTER.WETH(), address(WQIE));
        assertGt(_quote(address(WQIE), address(QUSDC), 1e18), 0, "no WQIE/QUSDC liquidity");
    }

    function test_inCapBuyAndSellThroughQiedex() public {
        uint256 quote = _quote(address(WQIE), address(QUSDC), 5e18);
        uint256 out = _swap(_order(address(WQIE), address(QUSDC), 5e18, quote - quote / 100));
        assertEq(out, quote, "the vault credits what arrived, which is the router's quote here");
        assertEq(vault.balanceOf(alice, address(QUSDC)), out);
        assertEq(QUSDC.balanceOf(address(vault)), out);
        assertEq(WQIE.allowance(address(vault), address(ROUTER)), 0, "approval cleared");
        assertEq(vault.spentToday(alice), 5e18);

        // Selling back needs active caps but spends none.
        uint256 back = _quote(address(QUSDC), address(WQIE), out);
        assertEq(_swap(_order(address(QUSDC), address(WQIE), out, back - back / 100)), back);
        assertEq(vault.balanceOf(alice, address(QUSDC)), 0);
        assertEq(vault.spentToday(alice), 5e18);

        // The owner can always take everything out.
        uint256 all = vault.balanceOf(alice, address(WQIE));
        vm.prank(alice);
        vault.withdraw(address(WQIE), all);
        assertEq(WQIE.balanceOf(address(vault)), 0);
    }

    function test_overCapReachesNoRouter() public {
        CappedVault.RealOrder memory o = _order(address(WQIE), address(QUSDC), 11e18, 1);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(runnerPk, vault.hashOrder(o));
        vm.expectRevert(abi.encodeWithSelector(CapGuard.OverPerTx.selector, 11e18, 10e18));
        vm.prank(alice);
        vault.swap(o, abi.encodePacked(r, s, v));
    }

    function test_minOutAboveTheMarketReverts() public {
        uint256 quote = _quote(address(WQIE), address(QUSDC), 5e18);
        CappedVault.RealOrder memory o = _order(address(WQIE), address(QUSDC), 5e18, quote + 1);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(runnerPk, vault.hashOrder(o));
        vm.expectRevert(); // QIEDEX's own INSUFFICIENT_OUTPUT_AMOUNT
        vm.prank(alice);
        vault.swap(o, abi.encodePacked(r, s, v));
        assertEq(vault.balanceOf(alice, address(WQIE)), 30e18, "nothing moved");
    }
}
