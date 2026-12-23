import { address, getAddressEncoder, getProgramDerivedAddress } from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { mint as mintAddress } from "./train.js";

export const stakeMint = address(mintAddress);

export async function stakeAccounts(programAddress, ownerAddress) {
  const owner = address(ownerAddress);
  const program = address(programAddress);
  const [position] = await getProgramDerivedAddress({
    programAddress: program,
    seeds: ["r3d-stake", getAddressEncoder().encode(owner)],
  });
  const associated = (wallet) => findAssociatedTokenPda({
    owner: wallet, mint: stakeMint, tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  const [[vault], [tokens]] = await Promise.all([associated(position), associated(owner)]);
  return { owner, program, position, vault, tokens };
}
