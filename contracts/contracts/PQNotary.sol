// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// ML-DSA-87 verification precompile, QoreChain testnet address 0x...0A01.
interface IPqcVerify {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);
}

/// Key registry precompile, QoreChain testnet address 0x...0A02.
interface IPqcKeyStatus {
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title PQNotary
/// @notice A document notary whose every seal carries a post quantum receipt.
///         The sealer signs (digest, account, nonce, deadline, chain, contract)
///         with the ML-DSA-87 key the chain has registered for the account, and
///         the contract checks that signature itself through the pqcVerify
///         precompile before it stores anything. Nobody holding only the
///         classical secp256k1 key can produce a seal, and anyone can later
///         re-verify a receipt on chain with `verifyReceipt`.
contract PQNotary {
    IPqcVerify internal constant PQC_VERIFY = IPqcVerify(address(uint160(0x0A01)));
    IPqcKeyStatus internal constant PQC_KEYS = IPqcKeyStatus(address(uint160(0x0A02)));
    uint8 internal constant ML_DSA_87 = 1;
    string internal constant DOMAIN = "HybridNotary.seal.v2";

    struct Seal {
        address sealer;
        uint64 blockNumber;
        uint64 timestamp;
        uint64 nonce;
        uint64 deadline;
        bytes32 keyHash; // keccak256 of the ML-DSA-87 public key that signed
        string label;
    }

    mapping(bytes32 => Seal) private seals;
    mapping(address => uint64) public nonces;
    uint256 public sealCount;

    event SealedSigned(
        bytes32 indexed digest,
        address indexed sealer,
        bytes32 indexed keyHash,
        uint64 nonce,
        uint64 deadline,
        string label,
        bytes pqSignature
    );

    error EmptyDigest();
    error AlreadySealed(bytes32 digest);
    error Expired(uint64 deadline);
    error NoProvenPqcKey(address account);
    error BadSignature();

    /// @notice The exact bytes the sealer signs with ML-DSA-87.
    function receiptMessage(bytes32 digest, address sealer, uint64 nonce, uint64 deadline)
        public
        view
        returns (bytes memory)
    {
        return abi.encodePacked(DOMAIN, block.chainid, address(this), digest, sealer, nonce, deadline);
    }

    /// @param digest SHA-256 of the document, computed off chain.
    /// @param label Short human note, for example a file name.
    /// @param deadline Unix time after which this signed receipt is void.
    /// @param pqSignature ML-DSA-87 signature over receiptMessage(...) for msg.sender's next nonce.
    function sealSigned(bytes32 digest, string calldata label, uint64 deadline, bytes calldata pqSignature) external {
        if (digest == bytes32(0)) revert EmptyDigest();
        if (seals[digest].sealer != address(0)) revert AlreadySealed(digest);
        if (block.timestamp > deadline) revert Expired(deadline);

        (bool registered, uint8 alg, bytes memory pubkey, bool proven) = PQC_KEYS.pqcKeyStatus(msg.sender);
        // Registration may skip the proof of possession, so check it too.
        if (!registered || alg != ML_DSA_87 || !proven) revert NoProvenPqcKey(msg.sender);

        uint64 nonce = nonces[msg.sender];
        bytes memory message = receiptMessage(digest, msg.sender, nonce, deadline);
        if (!PQC_VERIFY.pqcVerify(pubkey, pqSignature, message)) revert BadSignature();

        nonces[msg.sender] = nonce + 1;
        bytes32 keyHash = keccak256(pubkey);
        seals[digest] = Seal(msg.sender, uint64(block.number), uint64(block.timestamp), nonce, deadline, keyHash, label);
        sealCount += 1;
        emit SealedSigned(digest, msg.sender, keyHash, nonce, deadline, label, pqSignature);
    }

    /// @notice Look up a digest. sealer is the zero address when it is unknown.
    function lookup(bytes32 digest)
        external
        view
        returns (
            address sealer,
            uint64 blockNumber,
            uint64 timestamp,
            string memory label,
            bytes32 keyHash,
            bool keyStillRegistered
        )
    {
        Seal storage s = seals[digest];
        sealer = s.sealer;
        if (sealer != address(0)) {
            (bool registered, , bytes memory pubkey, ) = PQC_KEYS.pqcKeyStatus(sealer);
            keyStillRegistered = registered && keccak256(pubkey) == s.keyHash;
        }
        return (sealer, s.blockNumber, s.timestamp, s.label, s.keyHash, keyStillRegistered);
    }

    /// @notice Re-verify a stored seal from its receipt, any time, by anyone.
    ///         Pass the public key and signature taken from the SealedSigned event.
    function verifyReceipt(bytes32 digest, bytes calldata pubkey, bytes calldata pqSignature)
        external
        view
        returns (bool)
    {
        Seal storage s = seals[digest];
        if (s.sealer == address(0) || keccak256(pubkey) != s.keyHash) return false;
        return PQC_VERIFY.pqcVerify(pubkey, pqSignature, receiptMessage(digest, s.sealer, s.nonce, s.deadline));
    }
}
