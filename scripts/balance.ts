// Usage: npm run sim -- [matches] [ballCount] [seedBase] [mode]
import { parseMode } from "../src/config/Modes";
import { formatBalance, runBalance } from "../src/sim/Balance";

const args = process.argv.slice(2).filter((a) => a !== "--");
const matches = Number(args[0]) || 150;
const ballCount = Number(args[1]) || 16;
const seedBase = Number(args[2]) || undefined;
const mode = parseMode(args[3]) ?? undefined;
const started = Date.now();
const report = runBalance(matches, { ballCount, seedBase, mode });
console.log(formatBalance(report));
console.log(`  (${((Date.now() - started) / 1000).toFixed(1)}s)`);
