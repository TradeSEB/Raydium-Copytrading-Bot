export const RAYDIUM_PROGRAM_IDS = {
  launchLab: "LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj",
  ammV4: "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8",
  cpmm: "CPMMoo8L3F4NbTegBCKVN2XnD4E9P5M6AtA8V6yB2Qd",
  clmm: "CAMMCzo5YL8w4VFF8KVHrK22GGUQx5x9q8fF4Rk6h4v5"
} as const;

export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCER8Li1zHhK9o6wQ6UkNzxaz2YsmiFjCw7";

export const KNOWN_QUOTE_DECIMALS: Record<string, number> = {
  [WSOL_MINT]: 9,
  [USDC_MINT]: 6,
  [USDT_MINT]: 6
};
