// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ISwapRouterV2} from "./interfaces/ISwapRouterV2.sol";
import {CapGuard} from "./lib/CapGuard.sol";
import {Roles} from "./lib/Roles.sol";

/// @title CappedVault (TESTNET PROTOTYPE, #416)
/// @notice A path to real, capped trading (docs/real-trading-path.md). An owner deposits a small amount of the
///         base token, grants caps, and approves each trade the bot proposes. The runner signs the trade the gate
///         passed; the owner sends it. Nothing moves without both.
/// @dev Refuses to deploy on QIE mainnet (1990): BotFolio is play money there, and real money needs a legal
///      check first (SPEC §11). Owners call it directly, not through BotForwarder, so the relay allowlist is unchanged.
///      Funds never lock: `withdraw` works when paused, revoked, expired or with the runner key lost.
contract CappedVault is AccessControl, ReentrancyGuard, EIP712, CapGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant RUNNER_ROLE = Roles.RUNNER;
    bytes32 public constant REAL_ORDER_TYPEHASH = keccak256(
        "RealOrder(address account,address tokenIn,address tokenOut,uint256 amountIn,uint256 minOut,bytes32 decisionId,uint64 deadline)"
    );
    uint256 internal constant QIE_MAINNET = 1990;

    struct RealOrder {
        address account;
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
        uint256 minOut;
        bytes32 decisionId;
        uint64 deadline;
    }

    IERC20 public immutable base;
    ISwapRouterV2 public immutable router;
    /// Lifetime base deposits one account can receive, and the whole vault. They never go back down.
    uint256 public immutable ACCOUNT_CAP;
    uint256 public immutable GLOBAL_CAP;
    uint128 internal immutable MAX_PER_TX;
    uint128 internal immutable MAX_PER_DAY;

    bool public paused;
    uint256 public totalDeposited;
    mapping(address account => uint256) public depositedFor;
    mapping(address account => mapping(address token => uint256)) public balanceOf;
    mapping(address token => bool) public tokenAllowed;
    mapping(bytes32 orderId => bool) public usedOrder;

    event Deposited(address indexed account, address indexed from, uint256 amount);
    event Withdrawn(address indexed account, address indexed token, uint256 amount);
    event Swapped(
        address indexed account,
        bytes32 indexed orderId,
        bytes32 decisionId,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOut
    );
    event TokenAllowed(address indexed token, bool allowed);
    event PausedSet(bool paused);

    error MainnetBlocked();
    error ZeroAmount();
    error ZeroAccount();
    error OverAccountCap(uint256 wouldHold, uint256 cap);
    error OverGlobalCap(uint256 wouldHold, uint256 cap);
    error InsufficientBalance(uint256 balance, uint256 amount);
    error IsPaused();
    error NotAccountOwner();
    error OrderExpired();
    error TokenNotAllowed(address token);
    error BadPair();
    error OrderUsed();
    error BadRunnerSig();
    error LowOutput(uint256 received, uint256 minOut);

    constructor(
        address admin,
        address runner,
        IERC20 base_,
        ISwapRouterV2 router_,
        uint256 accountCap,
        uint256 globalCap,
        uint128 maxPerTx,
        uint128 maxPerDay,
        address[] memory assets
    ) EIP712("BotFolio CappedVault (testnet)", "1") {
        if (block.chainid == QIE_MAINNET) revert MainnetBlocked();
        if (accountCap == 0 || accountCap > globalCap || maxPerTx == 0 || maxPerTx > maxPerDay) {
            revert BadCaps();
        }
        base = base_;
        router = router_;
        (ACCOUNT_CAP, GLOBAL_CAP, MAX_PER_TX, MAX_PER_DAY) = (accountCap, globalCap, maxPerTx, maxPerDay);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(RUNNER_ROLE, runner);
        tokenAllowed[address(base_)] = true;
        emit TokenAllowed(address(base_), true);
        for (uint256 i; i < assets.length; ++i) {
            tokenAllowed[assets[i]] = true;
            emit TokenAllowed(assets[i], true);
        }
    }

    // ---- Owner money: in and out ----

    /// Anyone may fund an account (a passkey wallet holds no gas), and only that account can take it out.
    /// The before/after read is deliberate, as in `_route`, and runs under the same nonReentrant lock.
    // slither-disable-start reentrancy-balance
    function deposit(address account, uint256 amount) external nonReentrant {
        if (paused) revert IsPaused();
        if (amount == 0) revert ZeroAmount();
        if (account == address(0)) revert ZeroAccount();
        uint256 before = base.balanceOf(address(this));
        base.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = base.balanceOf(address(this)) - before; // a fee-on-transfer token credits what arrived
        uint256 forAccount = depositedFor[account] + received;
        if (forAccount > ACCOUNT_CAP) revert OverAccountCap(forAccount, ACCOUNT_CAP);
        uint256 total = totalDeposited + received;
        if (total > GLOBAL_CAP) revert OverGlobalCap(total, GLOBAL_CAP);
        (depositedFor[account], totalDeposited) = (forAccount, total);
        balanceOf[account][address(base)] += received;
        emit Deposited(account, msg.sender, received);
    }

    // slither-disable-end reentrancy-balance

    /// Always pays the caller from their own balance. No pause, cap or role check, on purpose.
    function withdraw(address token, uint256 amount) external nonReentrant {
        uint256 balance = balanceOf[msg.sender][token];
        if (amount == 0) revert ZeroAmount();
        if (amount > balance) revert InsufficientBalance(balance, amount);
        balanceOf[msg.sender][token] = balance - amount;
        IERC20(token).safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, token, amount);
    }

    // ---- Owner caps ----

    function grant(uint128 perTx, uint128 perDay, uint64 expiry) external {
        _setCaps(msg.sender, perTx, perDay, expiry);
    }

    function lowerCaps(uint128 perTx, uint128 perDay, uint64 expiry) external {
        _lowerCaps(msg.sender, perTx, perDay, expiry);
    }

    function revoke() external {
        _revoke(msg.sender);
    }

    // ---- The trade: runner-signed, owner-sent ----

    /// Swaps between the base token and one allowlisted asset. Spending the base token counts against the caps;
    /// selling an asset back needs active caps but spends none. The output is measured, not taken from the router.
    function swap(RealOrder calldata o, bytes calldata runnerSig)
        external
        nonReentrant
        returns (uint256 out)
    {
        if (paused) revert IsPaused();
        if (msg.sender != o.account) revert NotAccountOwner();
        if (block.timestamp > o.deadline) revert OrderExpired();
        if (!tokenAllowed[o.tokenIn]) revert TokenNotAllowed(o.tokenIn);
        if (!tokenAllowed[o.tokenOut]) revert TokenNotAllowed(o.tokenOut);
        if (o.tokenIn == o.tokenOut || (o.tokenIn != address(base) && o.tokenOut != address(base))) {
            revert BadPair();
        }
        if (o.amountIn == 0 || o.minOut == 0) revert ZeroAmount();

        bytes32 id = hashOrder(o);
        if (usedOrder[id]) revert OrderUsed();
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(id, runnerSig);
        if (err != ECDSA.RecoverError.NoError || !hasRole(RUNNER_ROLE, signer)) revert BadRunnerSig();

        if (o.tokenIn == address(base)) _spend(o.account, o.amountIn);
        else if (!capsActive(o.account)) revert NoActiveCaps();
        uint256 balance = balanceOf[o.account][o.tokenIn];
        if (o.amountIn > balance) revert InsufficientBalance(balance, o.amountIn);
        usedOrder[id] = true;
        balanceOf[o.account][o.tokenIn] = balance - o.amountIn;

        out = _route(o.tokenIn, o.tokenOut, o.amountIn, o.minOut, o.deadline);
        balanceOf[o.account][o.tokenOut] += out;
        emit Swapped(o.account, id, o.decisionId, o.tokenIn, o.tokenOut, o.amountIn, out);
    }

    /// Approves exactly `amountIn`, swaps, clears the approval, and returns what actually arrived.
    /// Slither's reentrancy-balance flags the before/after balance read. It's deliberate: the vault trusts what arrived,
    /// not what the router reports. Its only caller, `swap`, holds the same nonReentrant lock as `deposit` and
    /// `withdraw`, so nothing can re-enter the vault to move its balance mid-swap. A plain transfer in only adds a gift.
    // slither-disable-start reentrancy-balance
    function _route(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut, uint64 deadline)
        private
        returns (uint256 out)
    {
        uint256 before = IERC20(tokenOut).balanceOf(address(this));
        address[] memory path = new address[](2);
        (path[0], path[1]) = (tokenIn, tokenOut);
        IERC20(tokenIn).forceApprove(address(router), amountIn);
        router.swapExactTokensForTokens(amountIn, minOut, path, address(this), deadline);
        IERC20(tokenIn).forceApprove(address(router), 0);
        out = IERC20(tokenOut).balanceOf(address(this)) - before;
        if (out < minOut) revert LowOutput(out, minOut);
    }

    // slither-disable-end reentrancy-balance

    /// The EIP-712 digest the runner signs. It is also the order id, so each order runs once.
    function hashOrder(RealOrder calldata o) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    REAL_ORDER_TYPEHASH,
                    o.account,
                    o.tokenIn,
                    o.tokenOut,
                    o.amountIn,
                    o.minOut,
                    o.decisionId,
                    o.deadline
                )
            )
        );
    }

    // ---- Admin: can stop trading and pick assets, never touch balances ----

    function setTokenAllowed(address token, bool allowed) external onlyRole(DEFAULT_ADMIN_ROLE) {
        tokenAllowed[token] = allowed;
        emit TokenAllowed(token, allowed);
    }

    function setPaused(bool paused_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        paused = paused_;
        emit PausedSet(paused_);
    }

    function _ceilings() internal view override returns (uint128, uint128) {
        return (MAX_PER_TX, MAX_PER_DAY);
    }
}
