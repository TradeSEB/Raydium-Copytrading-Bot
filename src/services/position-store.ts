import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Position } from "../types/trade.js";

interface PersistedState {
  positions: Position[];
}

export class PositionStore {
  private readonly positions = new Map<string, Position>();

  constructor(private readonly filePath: string) {
    this.load();
  }

  getAll(): Position[] {
    return [...this.positions.values()];
  }

  getByMint(mint: string): Position | undefined {
    return this.positions.get(mint);
  }

  upsert(position: Position): void {
    this.positions.set(position.mint, position);
    this.persist();
  }

  remove(mint: string): void {
    this.positions.delete(mint);
    this.persist();
  }

  private load(): void {
    if (!existsSync(this.filePath)) {
      return;
    }

    const raw = readFileSync(this.filePath, "utf8");
    const parsed = JSON.parse(raw) as PersistedState;
    for (const pos of parsed.positions ?? []) {
      this.positions.set(pos.mint, pos);
    }
  }

  private persist(): void {
    const state: PersistedState = {
      positions: [...this.positions.values()]
    };
    writeFileSync(this.filePath, JSON.stringify(state, null, 2), "utf8");
  }
}
