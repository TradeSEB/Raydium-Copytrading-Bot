import axios from "axios";

interface DexScreenerPair {
  dexId: string;
  priceUsd?: string;
}

interface DexScreenerResponse {
  pairs?: DexScreenerPair[];
}

export class PriceService {
  async getRaydiumTokenPriceUsd(mint: string): Promise<number | null> {
    const response = await axios.get<DexScreenerResponse>(
      `https://api.dexscreener.com/latest/dex/tokens/${mint}`,
      { timeout: 15_000 }
    );
    const pair = response.data.pairs?.find((entry) => entry.dexId === "raydium");
    if (!pair?.priceUsd) {
      return null;
    }
    const parsed = Number(pair.priceUsd);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
