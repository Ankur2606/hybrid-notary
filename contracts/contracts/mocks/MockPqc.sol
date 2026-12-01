// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// Test double for the QoreChain PQC precompiles. The unit tests install its
/// runtime code at 0x...0A01 and 0x...0A02 on the simulated network. Real
/// ML-DSA-87 verification is exercised on the QoreChain testnet, see PROOF.md.
contract MockPqc {
    address public constant NO_KEY = address(0xdead);
    address public constant UNPROVEN = address(0xbeef);

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        pure
        returns (bool)
    {
        return signature.length == 32 && bytes32(signature) == keccak256(abi.encodePacked(pubkey, message));
    }

    function pqcKeyStatus(address account)
        external
        pure
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven)
    {
        if (account == NO_KEY) return (false, 0, "", false);
        return (true, 1, abi.encodePacked("key", account), account != UNPROVEN);
    }
}
