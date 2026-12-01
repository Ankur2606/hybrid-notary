// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// @title Notary
/// @notice Anchors the SHA-256 digest of a document on QoreChain. The sender
///         account carries a registered ML-DSA-87 key, so every seal comes from
///         an account that is protected against a classical-key-only attacker.
contract Notary {
    struct Seal {
        address sealer;
        uint64 blockNumber;
        uint64 timestamp;
        string label;
    }

    mapping(bytes32 => Seal) private seals;
    uint256 public sealCount;

    event Sealed(bytes32 indexed digest, address indexed sealer, string label);

    error AlreadySealed(bytes32 digest);
    error EmptyDigest();

    /// @param digest SHA-256 of the document, computed off chain.
    /// @param label A short human note, for example a file name.
    function seal(bytes32 digest, string calldata label) external {
        if (digest == bytes32(0)) revert EmptyDigest();
        if (seals[digest].sealer != address(0)) revert AlreadySealed(digest);
        seals[digest] = Seal(msg.sender, uint64(block.number), uint64(block.timestamp), label);
        sealCount += 1;
        emit Sealed(digest, msg.sender, label);
    }

    /// @notice Look up a digest. sealer is the zero address when it is unknown.
    function lookup(bytes32 digest)
        external
        view
        returns (address sealer, uint64 blockNumber, uint64 timestamp, string memory label)
    {
        Seal storage s = seals[digest];
        return (s.sealer, s.blockNumber, s.timestamp, s.label);
    }
}
