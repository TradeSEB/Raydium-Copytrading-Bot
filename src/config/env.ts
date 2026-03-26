import "dotenv/config";
import { z } from "zod";
import { USDC_MINT, WSOL_MINT } from "../constants/raydium.js";
import { parseBoolean } from "../utils/math.js";

const EnvSchema = z.object({
  RPC_URL: z.string().url(),
  WS_URL: z.string().optional(),
  PRIVATE_KEY: z.string().min(1),
  TARGET_WALLET: z.string().min(32),
  COPY_RATIO: z.coerce.number().positive().default(1),
  COPY_BUY_MODE: z.enum(["TARGET_AMOUNT", "FIXED_AMOUNT"]).default("TARGET_AMOUNT"),
  FIXED_BUY_AMOUNT: z.coerce.number().positive().default(0.1),
  COPY_SELL_MODE: z.enum(["FULL", "PROPORTIONAL"]).default("PROPORTIONAL"),
  AUTO_SELL: z.string().default("true"),
  TAKE_PROFIT_PCT: z.coerce.number().positive().default(25),
  STOP_LOSS_PCT: z.coerce.number().positive().default(15),
  PRICE_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
  SLIPPAGE_BPS: z.coerce.number().int().positive().default(100),
  PRIORITY_FEE_MICRO_LAMPORTS: z.coerce.number().int().positive().default(400000),
  MIN_SOL_RESERVE: z.coerce.number().nonnegative().default(0.01),
  QUOTE_MINTS: z.string().default(`${WSOL_MINT},${USDC_MINT}`),
  DEFAULT_SELL_QUOTE_MINT: z.string().default(USDC_MINT),
  RAYDIUM_API_URL: z.string().url().default("https://transaction-v1.raydium.io"),
  CHILD_PRIVATE_KEYS: z.string().optional(),
  TREASURY_WALLET: z.string().optional()
});

const parsed = EnvSchema.parse(process.env);

export const env = {
  rpcUrl: parsed.RPC_URL,
  wsUrl: parsed.WS_URL,
  privateKey: parsed.PRIVATE_KEY,
  targetWallet: parsed.TARGET_WALLET,
  copyRatio: parsed.COPY_RATIO,
  copyBuyMode: parsed.COPY_BUY_MODE,
  fixedBuyAmount: parsed.FIXED_BUY_AMOUNT,
  copySellMode: parsed.COPY_SELL_MODE,
  autoSell: parseBoolean(parsed.AUTO_SELL),
  takeProfitPct: parsed.TAKE_PROFIT_PCT,
  stopLossPct: parsed.STOP_LOSS_PCT,
  pricePollIntervalMs: parsed.PRICE_POLL_INTERVAL_MS,
  slippageBps: parsed.SLIPPAGE_BPS,
  priorityFeeMicroLamports: parsed.PRIORITY_FEE_MICRO_LAMPORTS,
  minSolReserve: parsed.MIN_SOL_RESERVE,
  quoteMints: parsed.QUOTE_MINTS.split(",").map((mint) => mint.trim()),
  defaultSellQuoteMint: parsed.DEFAULT_SELL_QUOTE_MINT,
  raydiumApiUrl: parsed.RAYDIUM_API_URL,
  childPrivateKeys: parsed.CHILD_PRIVATE_KEYS?.split(",")
    .map((value) => value.trim())
    .filter(Boolean) ?? [],
  treasuryWallet: parsed.TREASURY_WALLET
};
