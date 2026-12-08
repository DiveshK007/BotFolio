// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IstTime} from "./IstTime.sol";

/// @title CapGuard
/// @notice Spending caps for the testnet-only CappedVault prototype (#416, docs/real-trading-path.md): an
///         amount per trade, an amount per IST day, an expiry, and a revoke. An active grant can only be
///         lowered. To raise it, the owner revokes it (or lets it expire) and grants again: two deliberate txs.
/// @dev Amounts are in the vault's base token. Only the inheriting contract decides who may call these.
abstract contract CapGuard {
    struct Caps {
        uint128 perTx;
        uint128 perDay;
        uint64 expiry;
        bool revoked;
    }

    /// The longest a grant can run before the owner has to grant again.
    uint64 public constant MAX_GRANT = 30 days;

    mapping(address account => Caps) public capsOf;
    mapping(address account => mapping(uint256 istDay => uint256)) public spentOnDay;

    event CapsSet(address indexed account, uint128 perTx, uint128 perDay, uint64 expiry);
    event CapsLowered(address indexed account, uint128 perTx, uint128 perDay, uint64 expiry);
    event CapsRevoked(address indexed account);

    error CapsActive();
    error BadCaps();
    error CannotRaise();
    error NoActiveCaps();
    error OverPerTx(uint256 amount, uint128 cap);
    error OverPerDay(uint256 wouldSpend, uint128 cap);

    function capsActive(address account) public view returns (bool) {
        Caps storage c = capsOf[account];
        return !c.revoked && block.timestamp < c.expiry;
    }

    function spentToday(address account) external view returns (uint256) {
        return spentOnDay[account][IstTime.dayOf(block.timestamp)];
    }

    /// Ceilings no grant may exceed. The vault sets them per deployment.
    function _ceilings() internal view virtual returns (uint128 maxPerTx, uint128 maxPerDay);

    function _setCaps(address account, uint128 perTx, uint128 perDay, uint64 expiry) internal {
        if (capsActive(account)) revert CapsActive();
        (uint128 maxPerTx, uint128 maxPerDay) = _ceilings();
        if (
            perTx == 0 || perTx > perDay || perTx > maxPerTx || perDay > maxPerDay
                || expiry <= block.timestamp || expiry > block.timestamp + MAX_GRANT
        ) revert BadCaps();
        capsOf[account] = Caps(perTx, perDay, expiry, false);
        emit CapsSet(account, perTx, perDay, expiry);
    }

    function _lowerCaps(address account, uint128 perTx, uint128 perDay, uint64 expiry) internal {
        if (!capsActive(account)) revert NoActiveCaps();
        Caps storage c = capsOf[account];
        if (perTx > c.perTx || perDay > c.perDay || expiry > c.expiry) revert CannotRaise();
        if (perTx > perDay) revert BadCaps();
        (c.perTx, c.perDay, c.expiry) = (perTx, perDay, expiry);
        emit CapsLowered(account, perTx, perDay, expiry);
    }

    function _revoke(address account) internal {
        capsOf[account].revoked = true;
        emit CapsRevoked(account);
    }

    /// Records `amount` against today's cap, or reverts. Call it before moving any funds.
    function _spend(address account, uint256 amount) internal {
        if (!capsActive(account)) revert NoActiveCaps();
        Caps storage c = capsOf[account];
        if (amount > c.perTx) revert OverPerTx(amount, c.perTx);
        uint256 day = IstTime.dayOf(block.timestamp);
        uint256 wouldSpend = spentOnDay[account][day] + amount;
        if (wouldSpend > c.perDay) revert OverPerDay(wouldSpend, c.perDay);
        spentOnDay[account][day] = wouldSpend;
    }
}
