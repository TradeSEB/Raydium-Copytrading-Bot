import { PublicKey, VersionedTransactionResponse } from "@solana/web3.js";
import { RAYDIUM_PROGRAM_IDS, WSOL_MINT } from "../constants/raydium.js";
import { RaydiumProtocol, TradeSignal } from "../types/trade.js";

interface TokenBalanceSnapshot {
  mint: string;
  amountRaw: bigint;
  decimals: number;
}

interface ParseContext {
  targetWallet: string;
  quoteMints: string[];
}

function resolveProtocol(programIds: Set<string>): RaydiumProtocol {
  if (programIds.has(RAYDIUM_PROGRAM_IDS.launchLab)) {
    return "LAUNCHLAB";
  }
  if (programIds.has(RAYDIUM_PROGRAM_IDS.clmm)) {
    return "CLMM";
  }
  if (programIds.has(RAYDIUM_PROGRAM_IDS.cpmm)) {
    return "CPMM";
  }
  if (programIds.has(RAYDIUM_PROGRAM_IDS.ammV4)) {
    return "AMM";
  }
  return "UNKNOWN";
}

function collectAllProgramIds(tx: VersionedTransactionResponse): Set<string> {
  const ids = new Set<string>();
  const message = tx.transaction.message;
  for (const key of message.staticAccountKeys) {
    ids.add(key.toBase58());
  }

  for (const key of tx.meta?.loadedAddresses?.readonly ?? []) {
    ids.add(key.toBase58());
  }
  for (const key of tx.meta?.loadedAddresses?.writable ?? []) {
    ids.add(key.toBase58());
  }
  return ids;
}

function tokenBalancesForOwner(
  tx: VersionedTransactionResponse,
  owner: string,
  side: "pre" | "post"
): Map<string, TokenBalanceSnapshot> {
  const balances = side === "pre" ? tx.meta?.preTokenBalances ?? [] : tx.meta?.postTokenBalances ?? [];
  const map = new Map<string, TokenBalanceSnapshot>();
  for (const item of balances) {
    if (item.owner !== owner) {
      continue;
    }
    map.set(item.mint, {
      mint: item.mint,
      amountRaw: BigInt(item.uiTokenAmount.amount),
      decimals: item.uiTokenAmount.decimals
    });
  }
  return map;
}

function ownerLamportDelta(tx: VersionedTransactionResponse, owner: string): bigint {
  const message = tx.transaction.message;
  const ownerIndex = message.staticAccountKeys.findIndex((value: PublicKey) => value.toBase58() === owner);
  if (ownerIndex < 0 || !tx.meta) {
    return 0n;
  }
  return BigInt(tx.meta.postBalances[ownerIndex] ?? 0) - BigInt(tx.meta.preBalances[ownerIndex] ?? 0);
}

export function parseRaydiumTradeSignal(
  tx: VersionedTransactionResponse,
  signature: string,
  context: ParseContext
): TradeSignal | null {
  if (!tx.meta) {
    return null;
  }

  const programIds = collectAllProgramIds(tx);
  const protocol = resolveProtocol(programIds);
  if (protocol === "UNKNOWN") {
    return null;
  }

  const pre = tokenBalancesForOwner(tx, context.targetWallet, "pre");
  const post = tokenBalancesForOwner(tx, context.targetWallet, "post");
  const quoteSet = new Set(context.quoteMints);
  const mints = new Set<string>([...pre.keys(), ...post.keys()]);

  const deltas = [...mints].map((mint) => {
    const before = pre.get(mint)?.amountRaw ?? 0n;
    const after = post.get(mint)?.amountRaw ?? 0n;
    return { mint, delta: after - before, pre: before, post: after };
  });

  const positive = deltas.filter((item) => item.delta > 0n);
  const negative = deltas.filter((item) => item.delta < 0n);
  const quoteGain = positive.find((item) => quoteSet.has(item.mint));
  const quoteSpend = negative.find((item) => quoteSet.has(item.mint));
  const baseGain = positive.find((item) => !quoteSet.has(item.mint));
  const baseSpend = negative.find((item) => !quoteSet.has(item.mint));

  if (quoteSpend && baseGain) {
    return {
      signature,
      slot: tx.slot,
      blockTime: tx.blockTime,
      protocol,
      side: "BUY",
      baseMint: baseGain.mint,
      quoteMint: quoteSpend.mint,
      baseAmountRaw: baseGain.delta.toString(),
      quoteAmountRaw: (-quoteSpend.delta).toString(),
      targetOwnerBasePreRaw: baseGain.pre.toString(),
      targetOwnerBasePostRaw: baseGain.post.toString()
    };
  }

  if (quoteGain && baseSpend) {
    return {
      signature,
      slot: tx.slot,
      blockTime: tx.blockTime,
      protocol,
      side: "SELL",
      baseMint: baseSpend.mint,
      quoteMint: quoteGain.mint,
      baseAmountRaw: (-baseSpend.delta).toString(),
      quoteAmountRaw: quoteGain.delta.toString(),
      targetOwnerBasePreRaw: baseSpend.pre.toString(),
      targetOwnerBasePostRaw: baseSpend.post.toString()
    };
  }

  // Fallback for native SOL transfers if token balances are incomplete.
  const lamportDelta = ownerLamportDelta(tx, context.targetWallet);
  if (lamportDelta < 0n && baseGain) {
    return {
      signature,
      slot: tx.slot,
      blockTime: tx.blockTime,
      protocol,
      side: "BUY",
      baseMint: baseGain.mint,
      quoteMint: WSOL_MINT,
      baseAmountRaw: baseGain.delta.toString(),
      quoteAmountRaw: (-lamportDelta).toString(),
      targetOwnerBasePreRaw: baseGain.pre.toString(),
      targetOwnerBasePostRaw: baseGain.post.toString()
    };
  }
  if (lamportDelta > 0n && baseSpend) {
    return {
      signature,
      slot: tx.slot,
      blockTime: tx.blockTime,
      protocol,
      side: "SELL",
      baseMint: baseSpend.mint,
      quoteMint: WSOL_MINT,
      baseAmountRaw: (-baseSpend.delta).toString(),
      quoteAmountRaw: lamportDelta.toString(),
      targetOwnerBasePreRaw: baseSpend.pre.toString(),
      targetOwnerBasePostRaw: baseSpend.post.toString()
    };
  }

  return null;
}

export function isRaydiumProgram(programId: string): boolean {
  const key = new PublicKey(programId).toBase58();
  return Object.values(RAYDIUM_PROGRAM_IDS).some((value) => value === key);
}
