import { EventEmitter } from "node:events";
import { Connection, Logs, PublicKey } from "@solana/web3.js";
import { logger } from "../config/logger.js";

interface WalletStreamEvents {
  signature: [string];
}

export class WalletStream extends EventEmitter {
  private readonly seenSignatures = new Set<string>();
  private subscriptionId: number | null = null;

  constructor(
    private readonly connection: Connection,
    private readonly targetWallet: string
  ) {
    super();
  }

  start(): void {
    this.subscriptionId = this.connection.onLogs(
      new PublicKey(this.targetWallet),
      (logs: Logs) => {
        if (logs.err || this.seenSignatures.has(logs.signature)) {
          return;
        }
        this.seenSignatures.add(logs.signature);
        this.emit("signature", logs.signature);
      },
      "confirmed"
    );
    logger.info({ targetWallet: this.targetWallet }, "Wallet streaming started");
  }

  async stop(): Promise<void> {
    if (this.subscriptionId !== null) {
      await this.connection.removeOnLogsListener(this.subscriptionId);
      this.subscriptionId = null;
    }
  }
}

export interface WalletStream {
  on<T extends keyof WalletStreamEvents>(
    event: T,
    listener: (...args: WalletStreamEvents[T]) => void
  ): this;
}
