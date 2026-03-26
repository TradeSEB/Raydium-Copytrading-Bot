import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync
} from "@solana/spl-token";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { keypairFromBase58 } from "../utils/keypair.js";

async function transferSol(
  connection: Connection,
  from: Keypair,
  treasury: PublicKey
): Promise<void> {
  const balance = await connection.getBalance(from.publicKey, "confirmed");
  const reserve = Math.floor(env.minSolReserve * LAMPORTS_PER_SOL);
  const amount = balance - reserve;
  if (amount <= 0) {
    return;
  }

  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: from.publicKey,
      toPubkey: treasury,
      lamports: amount
    })
  );
  const sig = await connection.sendTransaction(tx, [from]);
  await connection.confirmTransaction(sig, "confirmed");
  logger.info({ from: from.publicKey.toBase58(), sig, amount }, "SOL transferred to treasury");
}

async function transferSpl(
  connection: Connection,
  from: Keypair,
  treasury: PublicKey
): Promise<void> {
  const tokenAccounts = await connection.getParsedTokenAccountsByOwner(from.publicKey, {
    programId: TOKEN_PROGRAM_ID
  });

  for (const { pubkey, account } of tokenAccounts.value) {
    const parsed = account.data.parsed.info;
    const mint = new PublicKey(parsed.mint);
    const amountRaw = BigInt(parsed.tokenAmount.amount);
    if (amountRaw <= 0n) {
      continue;
    }

    const sourceAta = pubkey;
    const treasuryAta = getAssociatedTokenAddressSync(mint, treasury);
    const treasuryAtaInfo = await connection.getAccountInfo(treasuryAta, "confirmed");

    const tx = new Transaction();
    if (!treasuryAtaInfo) {
      tx.add(
        createAssociatedTokenAccountInstruction(
          from.publicKey,
          treasuryAta,
          treasury,
          mint
        )
      );
    }
    tx.add(
      createTransferInstruction(
        sourceAta,
        treasuryAta,
        from.publicKey,
        amountRaw
      )
    );

    const sig = await connection.sendTransaction(tx, [from]);
    await connection.confirmTransaction(sig, "confirmed");
    logger.info(
      { from: from.publicKey.toBase58(), mint: mint.toBase58(), sig, amountRaw: amountRaw.toString() },
      "SPL token transferred to treasury"
    );
  }
}

async function gatherFunds(): Promise<void> {
  if (!env.treasuryWallet) {
    throw new Error("TREASURY_WALLET is required for gather-funds script");
  }
  if (env.childPrivateKeys.length === 0) {
    throw new Error("CHILD_PRIVATE_KEYS is empty");
  }

  const connection = new Connection(env.rpcUrl, {
    commitment: "confirmed",
    wsEndpoint: env.wsUrl
  });
  const treasury = new PublicKey(env.treasuryWallet);
  const children = env.childPrivateKeys.map((key) => keypairFromBase58(key));

  for (const child of children) {
    await transferSpl(connection, child, treasury);
    await transferSol(connection, child, treasury);
  }
}

gatherFunds().catch((error) => {
  logger.error({ err: error }, "Gather funds failed");
  process.exit(1);
});
