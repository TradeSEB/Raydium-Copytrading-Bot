export type RaydiumProtocol = "LAUNCHLAB" | "AMM" | "CPMM" | "CLMM" | "UNKNOWN";
export type TradeSide = "BUY" | "SELL";

export interface TradeSignal {
  signature: string;
  slot: number;
  protocol: RaydiumProtocol;
  side: TradeSide;
  baseMint: string;
  quoteMint: string;
  baseAmountRaw: string;
  quoteAmountRaw: string;
  targetOwnerBasePreRaw?: string;
  targetOwnerBasePostRaw?: string;
  blockTime?: number | null;
}

export interface Position {
  mint: string;
  amountRaw: string;
  quoteMint: string;
  entryPriceUsd: number | null;
  openedAt: number;
}
