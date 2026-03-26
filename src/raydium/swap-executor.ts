import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransaction
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { WSOL_MINT } from "../constants/raydium.js";
import { logger } from "../config/logger.js";
import { RaydiumSwapApiClient } from "./swap-api-client.js";

export interface ExecuteSwapParams {
  inputMint: string;
  outputMint: string;
  amountInRaw: bigint;
  slippageBps: number;
  priorityFeeMicroLamports: number;
}

export class RaydiumSwapExecutor {
  constructor(
    private readonly connection: Connection,
    private readonly owner: Keypair,
    private readonly apiClient: RaydiumSwapApiClient
  ) {}

  async executeSwap(params: ExecuteSwapParams): Promise<string[]> {
    const ownerPubkey = this.owner.publicKey;
    const isInputSol = params.inputMint === WSOL_MINT;
    const isOutputSol = params.outputMint === WSOL_MINT;

    const inputAccount = !isInputSol
      ? getAssociatedTokenAddressSync(new PublicKey(params.inputMint), ownerPubkey).toBase58()
      : undefined;
    const outputAccount = !isOutputSol
      ? getAssociatedTokenAddressSync(new PublicKey(params.outputMint), ownerPubkey).toBase58()
      : undefined;

    const swapResponse = await this.apiClient.quoteBaseIn({
      inputMint: params.inputMint,
      outputMint: params.outputMint,
      amount: params.amountInRaw.toString(),
      slippageBps: params.slippageBps
    });

    const transactions = await this.apiClient.buildSwapTransactions({
      txVersion: "V0",
      wallet: ownerPubkey.toBase58(),
      wrapSol: isInputSol,
      unwrapSol: isOutputSol,
      inputAccount,
      outputAccount,
      computeUnitPriceMicroLamports: String(params.priorityFeeMicroLamports),
      swapResponse
    });

    const signatures: string[] = [];
    for (const txBase64 of transactions) {
      const tx = VersionedTransaction.deserialize(Buffer.from(txBase64, "base64"));
      tx.sign([this.owner]);
      const signature = await this.connection.sendTransaction(tx, {
        skipPreflight: false,
        maxRetries: 3
      });
      await this.connection.confirmTransaction(signature, "confirmed");
      signatures.push(signature);
    }

    logger.info(
      {
        inputMint: params.inputMint,
        outputMint: params.outputMint,
        amountInRaw: params.amountInRaw.toString(),
        txCount: signatures.length
      },
      "Swap executed via Raydium API"
    );

    return signatures;
  }
}
