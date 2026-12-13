import { describe, expect, it } from "vitest";
import { ARCHETYPE_IDS } from "../config/Archetypes";
import { formatBalance, runBalance } from "../sim/Balance";

// Guards against one archetype running away with the game, or the pacing
// drifting back to an early wipe followed by a long stall. Bands are loose on
// purpose: 100 matches still carries real noise. Use `npm run sim` to tune.
describe("balance and pacing", () => {
  it(
    "keeps every archetype near a fair share of wins",
    { timeout: 120_000 },
    () => {
      const report = runBalance(100);
      console.log(formatBalance(report));

      for (const id of ARCHETYPE_IDS) {
        const index = report.winIndex[id] ?? 0;
        expect(index, `${id} win index`).toBeGreaterThan(0.4);
        expect(index, `${id} win index`).toBeLessThan(1.8);
      }

      expect(report.halfOutMedian).toBeGreaterThan(28);
      expect(report.duration.median).toBeLessThan(110);
      expect(report.duration.max).toBeLessThan(160);
    },
  );
});
