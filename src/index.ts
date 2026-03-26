import { Connection, PublicKey } from "@solana/web3.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { RaydiumSwapApiClient } from "./raydium/swap-api-client.js";
import { RaydiumSwapExecutor } from "./raydium/swap-executor.js";
import { CopyTraderService } from "./services/copytrader.js";
import { WalletStream } from "./services/wallet-stream.js";
import { keypairFromBase58 } from "./utils/keypair.js";

async function main(): Promise<void> {
  const owner = keypairFromBase58(env.privateKey);
  const connection = new Connection(env.rpcUrl, {
    commitment: "confirmed",
    wsEndpoint: env.wsUrl
  });

  const targetPubkey = new PublicKey(env.targetWallet).toBase58();
  const stream = new WalletStream(connection, targetPubkey);
  const api = new RaydiumSwapApiClient(env.raydiumApiUrl);
  const executor = new RaydiumSwapExecutor(connection, owner, api);
  const service = new CopyTraderService(connection, stream, executor);

  service.start();
  logger.info(
    {
      owner: owner.publicKey.toBase58(),
      targetWallet: targetPubkey,
      autoSell: env.autoSell
    },
    "Raydium copytrading bot started"
  );

  const shutdown = async (): Promise<void> => {
    logger.info("Shutdown requested");
    await service.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((error) => {
  logger.error({ err: error }, "Fatal startup error");
  process.exit(1);
});
