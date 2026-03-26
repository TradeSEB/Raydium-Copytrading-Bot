import bs58 from "bs58";
import { Keypair } from "@solana/web3.js";

export function keypairFromBase58(privateKey: string): Keypair {
  const secret = bs58.decode(privateKey.trim());
  return Keypair.fromSecretKey(secret);
}
