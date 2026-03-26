import { Connection } from "@solana/web3.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { KNOWN_QUOTE_DECIMALS } from "../constants/raydium.js";
import { parseRaydiumTradeSignal } from "../raydium/tx-parser.js";
import { RaydiumSwapExecutor } from "../raydium/swap-executor.js";
import { Position, TradeSignal } from "../types/trade.js";
import { toRawAmount, pctChange } from "../utils/math.js";
import { WalletStream } from "./wallet-stream.js";
import { PositionStore } from "./position-store.js";
import { PriceService } from "./price-service.js";

export class CopyTraderService {
  private readonly positionStore = new PositionStore("positions.json");
  private readonly priceService = new PriceService();
  private priceTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly connection: Connection,
    private readonly stream: WalletStream,
    private readonly swapExecutor: RaydiumSwapExecutor
  ) {}

  start(): void {
    this.stream.on("signature", (signature) => void this.handleSignature(signature));
    this.stream.start();

    if (env.autoSell) {
      this.priceTimer = setInterval(() => void this.evaluateAutoSell(), env.pricePollIntervalMs);
    }
  }

  async stop(): Promise<void> {
    if (this.priceTimer) {
      clearInterval(this.priceTimer);
      this.priceTimer = null;
    }
    await this.stream.stop();
  }

  private async handleSignature(signature: string): Promise<void> {
    try {
      const tx = await this.connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0
      });
      if (!tx) {
        return;
      }

      const signal = parseRaydiumTradeSignal(tx, signature, {
        targetWallet: env.targetWallet,
        quoteMints: env.quoteMints
      });
      if (!signal) {
        return;
      }

      logger.info({ signal }, "Target trade detected");
      if (signal.side === "BUY") {
        await this.copyBuy(signal);
      } else if (!env.autoSell) {
        await this.copySell(signal);
      }
    } catch (error) {
      logger.error({ err: error, signature }, "Failed to process target signature");
    }
  }

  private async copyBuy(signal: TradeSignal): Promise<void> {
    const quoteDecimals = KNOWN_QUOTE_DECIMALS[signal.quoteMint] ?? 9;
    const amountInRaw =
      env.copyBuyMode === "FIXED_AMOUNT"
        ? toRawAmount(env.fixedBuyAmount, quoteDecimals)
        : BigInt(Math.floor(Number(signal.quoteAmountRaw) * env.copyRatio));

    if (amountInRaw <= 0n) {
      return;
    }

    await this.swapExecutor.executeSwap({
      inputMint: signal.quoteMint,
      outputMint: signal.baseMint,
      amountInRaw,
      slippageBps: env.slippageBps,
      priorityFeeMicroLamports: env.priorityFeeMicroLamports
    });

    const previous = this.positionStore.getByMint(signal.baseMint);
    const currentAmount = BigInt(previous?.amountRaw ?? "0") + BigInt(signal.baseAmountRaw);
    const entryPriceUsd = await this.priceService.getRaydiumTokenPriceUsd(signal.baseMint);
    this.positionStore.upsert({
      mint: signal.baseMint,
      amountRaw: currentAmount.toString(),
      quoteMint: signal.quoteMint,
      entryPriceUsd: entryPriceUsd ?? previous?.entryPriceUsd ?? null,
      openedAt: Date.now()
    });
  }

  private async copySell(signal: TradeSignal): Promise<void> {
    const position = this.positionStore.getByMint(signal.baseMint);
    if (!position) {
      return;
    }

    const amountRaw = this.computeCopySellAmount(signal, position);
    if (amountRaw <= 0n) {
      return;
    }

    await this.swapExecutor.executeSwap({
      inputMint: signal.baseMint,
      outputMint: env.defaultSellQuoteMint,
      amountInRaw: amountRaw,
      slippageBps: env.slippageBps,
      priorityFeeMicroLamports: env.priorityFeeMicroLamports
    });

    const remaining = BigInt(position.amountRaw) - amountRaw;
    if (remaining <= 0n) {
      this.positionStore.remove(position.mint);
      return;
    }

    this.positionStore.upsert({
      ...position,
      amountRaw: remaining.toString()
    });
  }

  private computeCopySellAmount(signal: TradeSignal, position: Position): bigint {
    if (
      env.copySellMode === "PROPORTIONAL" &&
      signal.targetOwnerBasePreRaw &&
      signal.targetOwnerBasePostRaw
    ) {
      const pre = BigInt(signal.targetOwnerBasePreRaw);
      const post = BigInt(signal.targetOwnerBasePostRaw);
      if (pre > 0n && pre > post) {
        const sold = pre - post;
        return (BigInt(position.amountRaw) * sold) / pre;
      }
    }
    return BigInt(position.amountRaw);
  }

  private async evaluateAutoSell(): Promise<void> {
    const positions = this.positionStore.getAll();
    for (const position of positions) {
      if (!position.entryPriceUsd) {
        continue;
      }

      const currentPrice = await this.priceService.getRaydiumTokenPriceUsd(position.mint);
      if (!currentPrice) {
        continue;
      }

      const movePct = pctChange(currentPrice, position.entryPriceUsd);
      if (movePct >= env.takeProfitPct || movePct <= -env.stopLossPct) {
        logger.info(
          { mint: position.mint, movePct, entryPriceUsd: position.entryPriceUsd, currentPrice },
          "Auto-sell condition reached"
        );
        await this.swapExecutor.executeSwap({
          inputMint: position.mint,
          outputMint: env.defaultSellQuoteMint,
          amountInRaw: BigInt(position.amountRaw),
          slippageBps: env.slippageBps,
          priorityFeeMicroLamports: env.priorityFeeMicroLamports
        });
        this.positionStore.remove(position.mint);
      }
    }
  }
}
