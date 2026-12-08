// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice The one Uniswap-V2-style router call CappedVault makes (#416). QIEDEX's router is expected to
///         match it; UNVERIFIED until its ABI is checked on chain (docs/real-trading-path.md, step A4).
interface ISwapRouterV2 {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}
