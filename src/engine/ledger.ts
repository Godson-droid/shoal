import type { LedgerEntry } from "./types";

/**
 * Append only record of every model call a run makes. Entries are never
 * edited or removed after they land, so an exported ledger is a faithful
 * account of what the engine spent and where each call actually ran.
 */
export class Ledger {
  private entries: LedgerEntry[] = [];
  private seq = 0;

  append(entry: Omit<LedgerEntry, "seq">): LedgerEntry {
    const full: LedgerEntry = { ...entry, seq: ++this.seq };
    this.entries.push(full);
    return full;
  }

  all(): LedgerEntry[] {
    return [...this.entries];
  }

  get length(): number {
    return this.entries.length;
  }

  toJSON(): LedgerEntry[] {
    return this.all();
  }
}
