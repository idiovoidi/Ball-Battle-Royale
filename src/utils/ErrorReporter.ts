import { GameError } from "../errors/GameErrors";

export interface ErrorReport {
  where: string;
  error: unknown;
  count: number;
}

type ReportListener = (report: ErrorReport) => void;

const LOG_THROTTLE_MS = 2000;

/**
 * Central sink for recovered errors. Throttles repeated logs so a system
 * failing every frame does not flood the console.
 */
class ErrorReporterImpl {
  private readonly counts = new Map<string, number>();
  private readonly lastLogged = new Map<string, number>();
  private readonly listeners = new Set<ReportListener>();

  report(error: unknown, where: string): void {
    const kind = error instanceof Error ? error.name : typeof error;
    const key = `${where}:${kind}`;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);

    const now = Date.now();
    const last = this.lastLogged.get(key) ?? 0;
    if (now - last >= LOG_THROTTLE_MS) {
      this.lastLogged.set(key, now);
      const suffix = count > 1 ? ` (x${count})` : "";
      if (error instanceof GameError) {
        console.warn(
          `[${where}] ${error.name}: ${error.message}${suffix}`,
          error.context,
        );
      } else {
        console.error(`[${where}]${suffix}`, error);
      }
    }

    const report = { where, error, count };
    this.listeners.forEach((listener) => listener(report));
  }

  onReport(listener: ReportListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  totalReports(): number {
    let total = 0;
    this.counts.forEach((c) => (total += c));
    return total;
  }

  reset(): void {
    this.counts.clear();
    this.lastLogged.clear();
  }
}

export const ErrorReporter = new ErrorReporterImpl();
