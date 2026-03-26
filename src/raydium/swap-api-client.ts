import axios, { AxiosInstance } from "axios";

export interface RaydiumSwapQuoteRequest {
  inputMint: string;
  outputMint: string;
  amount: string;
  slippageBps: number;
}

export interface RaydiumSwapPayload {
  txVersion: "V0";
  wallet: string;
  wrapSol: boolean;
  unwrapSol: boolean;
  inputAccount?: string;
  outputAccount?: string;
  computeUnitPriceMicroLamports: string;
  swapResponse: unknown;
}

export class RaydiumSwapApiClient {
  private readonly http: AxiosInstance;

  constructor(baseUrl: string) {
    this.http = axios.create({
      baseURL: baseUrl,
      timeout: 30_000
    });
  }

  async quoteBaseIn(request: RaydiumSwapQuoteRequest): Promise<unknown> {
    const response = await this.http.get("/compute/swap-base-in", {
      params: {
        inputMint: request.inputMint,
        outputMint: request.outputMint,
        amount: request.amount,
        slippageBps: request.slippageBps,
        txVersion: "V0"
      }
    });
    return response.data;
  }

  async buildSwapTransactions(payload: RaydiumSwapPayload): Promise<string[]> {
    const response = await this.http.post("/transaction/swap-base-in", payload);
    const serialized = response.data?.data?.map((entry: { transaction: string }) => entry.transaction);
    if (!Array.isArray(serialized)) {
      throw new Error("Invalid Raydium transaction response");
    }
    return serialized;
  }
}
