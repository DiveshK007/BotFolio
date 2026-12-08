// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice The one Uniswap-V2-style router call CappedVault makes (#416). QIEDEX's mainnet router
///         0x08cd2e72e156D8563B4351eb4065C262A9f553Ef matches it: checked read-only on Dec 8 2026 (factory(), WETH()
///         and getAmountsOut answer as Uniswap V2's do) and by test/CappedVault.fork.t.sol (#423).
interface ISwapRouterV2 {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}
