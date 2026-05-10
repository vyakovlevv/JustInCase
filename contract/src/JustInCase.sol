// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract JustInCase {

    error NotOwner();
    error NotHeir();
    error StillAlive();
    error AlreadyClaimed();
    error InvalidHeir();
    error InvalidShare();
    error ShareSumExceeds100();
    error ZeroInterval();
    error HeirNotFound();
    error Unauthorized();
    error NoWill();
    error ClaimAlreadyStarted();
    error InvalidToken();
    error TokenAlreadyAdded();
    error TokenNotFound();
    error TokenNotInWill();

    event Pinged(address indexed owner, uint256 nextDeadline);
    event HeirAdded(address indexed owner, address indexed heir, uint16 shareBps);
    event HeirRemoved(address indexed owner, address indexed heir);
    event Claimed(address indexed heir, address indexed token, uint256 amount);
    event IntervalUpdated(address indexed owner, uint256 newInterval);
    event WillCancelled(address indexed owner);
    event TokenAdded(address indexed owner, address indexed token);
    event TokenRemoved(address indexed owner, address indexed token);

    struct Heir {
        address addr;
        uint16 shareBps;
    }

    struct Will {
        uint256   lastPing;
        uint256   interval;
        bool      claimStarted;
        Heir[]    heirs;
        address[] tokens;
        mapping(address token => mapping(address heir => bool)) claimed;
    }

    mapping(address => Will) private wills;

    function setup(uint256 interval, Heir[] calldata heirs, address[] calldata tokens) external {
        if (interval == 0) revert ZeroInterval();
        _validateHeirs(heirs);

        Will storage w = wills[msg.sender];
        if (w.claimStarted) revert ClaimAlreadyStarted();
        w.lastPing = block.timestamp;
        w.interval = interval;

        delete w.heirs;
        for (uint256 i; i < heirs.length; ++i) {
            w.heirs.push(heirs[i]);
        }

        delete w.tokens;
        for (uint256 i; i < tokens.length; ++i) {
            if (tokens[i] == address(0)) revert InvalidToken();
            w.tokens.push(tokens[i]);
        }

        emit Pinged(msg.sender, block.timestamp + interval);
    }

    function ping() external {
        Will storage w = wills[msg.sender];
        w.lastPing = block.timestamp;
        emit Pinged(msg.sender, block.timestamp + w.interval);
    }

    function addHeir(address heir, uint16 shareBps) external {
        if (heir == address(0) || heir == msg.sender) revert InvalidHeir();
        if (shareBps == 0 || shareBps > 10000) revert InvalidShare();

        Will storage w = wills[msg.sender];
        if (w.claimStarted) revert ClaimAlreadyStarted();
        uint256 total = shareBps;
        bool found;

        for (uint256 i; i < w.heirs.length; ++i) {
            if (w.heirs[i].addr == heir) {
                total = total - w.heirs[i].shareBps;
                w.heirs[i].shareBps = shareBps;
                found = true;
            } else {
                total += w.heirs[i].shareBps;
            }
        }
        if (total > 10000) revert ShareSumExceeds100();
        if (!found) w.heirs.push(Heir({addr: heir, shareBps: shareBps}));
        emit HeirAdded(msg.sender, heir, shareBps);
    }

    function removeHeir(address heir) external {
        Will storage w = wills[msg.sender];
        if (w.claimStarted) revert ClaimAlreadyStarted();
        uint256 len = w.heirs.length;
        for (uint256 i; i < len; ++i) {
            if (w.heirs[i].addr == heir) {
                w.heirs[i] = w.heirs[len - 1];
                w.heirs.pop();
                emit HeirRemoved(msg.sender, heir);
                return;
            }
        }
        revert HeirNotFound();
    }

    function addToken(address token) external {
        if (token == address(0)) revert InvalidToken();
        Will storage w = wills[msg.sender];
        if (w.claimStarted) revert ClaimAlreadyStarted();
        for (uint256 i; i < w.tokens.length; ++i) {
            if (w.tokens[i] == token) revert TokenAlreadyAdded();
        }
        w.tokens.push(token);
        emit TokenAdded(msg.sender, token);
    }

    function removeToken(address token) external {
        Will storage w = wills[msg.sender];
        if (w.claimStarted) revert ClaimAlreadyStarted();
        uint256 len = w.tokens.length;
        for (uint256 i; i < len; ++i) {
            if (w.tokens[i] == token) {
                w.tokens[i] = w.tokens[len - 1];
                w.tokens.pop();
                emit TokenRemoved(msg.sender, token);
                return;
            }
        }
        revert TokenNotFound();
    }

    function setInterval(uint256 newInterval) external {
        if (newInterval == 0) revert ZeroInterval();
        Will storage w = wills[msg.sender];
        if (w.claimStarted) revert ClaimAlreadyStarted();
        w.interval = newInterval;
        emit IntervalUpdated(msg.sender, newInterval);
    }

    function cancelWill() external {
        Will storage w = wills[msg.sender];
        if (w.interval == 0) revert NoWill();
        w.lastPing = 0;
        w.interval = 0;
        w.claimStarted = false;
        delete w.heirs;
        delete w.tokens;
        emit WillCancelled(msg.sender);
    }

    function claim(address owner, address token) external {
        Will storage w = wills[owner];
        if (block.timestamp < w.lastPing + w.interval) revert StillAlive();

        (bool isHeir, uint16 shareBps) = _findHeir(w, msg.sender);
        if (!isHeir) revert NotHeir();
        if (w.claimed[token][msg.sender]) revert AlreadyClaimed();

        bool tokenInWill;
        for (uint256 i; i < w.tokens.length; ++i) {
            if (w.tokens[i] == token) { tokenInWill = true; break; }
        }
        if (!tokenInWill) revert TokenNotInWill();

        w.claimStarted = true;
        w.claimed[token][msg.sender] = true;

        uint256 balance = IERC20(token).balanceOf(owner);
        uint256 amount  = (balance * shareBps) / 10000;

        IERC20(token).transferFrom(owner, msg.sender, amount);

        emit Claimed(msg.sender, token, amount);
    }

    function getWill(address owner)
        external
        view
        returns (
            uint256   lastPing,
            uint256   interval,
            uint256   deadline,
            Heir[]    memory heirs,
            address[] memory tokens
        )
    {
        Will storage w = wills[owner];
        lastPing = w.lastPing;
        interval = w.interval;
        deadline = w.lastPing + w.interval;
        heirs    = w.heirs;
        tokens   = w.tokens;
    }

    function isExpired(address owner) external view returns (bool) {
        Will storage w = wills[owner];
        return w.interval > 0 && block.timestamp >= w.lastPing + w.interval;
    }

    function hasClaimed(address owner, address token, address heir) external view returns (bool) {
        return wills[owner].claimed[token][heir];
    }

    function _validateHeirs(Heir[] calldata heirs) internal pure {
        uint256 total;
        for (uint256 i; i < heirs.length; ++i) {
            if (heirs[i].addr == address(0)) revert InvalidHeir();
            if (heirs[i].shareBps == 0)      revert InvalidShare();
            total += heirs[i].shareBps;
        }
        if (total > 10000) revert ShareSumExceeds100();
    }

    function _findHeir(Will storage w, address addr)
        internal
        view
        returns (bool found, uint16 shareBps)
    {
        for (uint256 i; i < w.heirs.length; ++i) {
            if (w.heirs[i].addr == addr) return (true, w.heirs[i].shareBps);
        }
    }
}
