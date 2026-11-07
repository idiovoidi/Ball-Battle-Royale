import type { MatchSession } from "../app/MatchSession";
import { attempt } from "../utils/Decorators";

const MUTE_KEY = "bbr.muted";

/**
 * Procedural WebAudio sound effects; no asset files. The context is created
 * lazily on the first user gesture to satisfy autoplay policies.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly unsubscribers: (() => void)[] = [];
  private lastPlayed = new Map<string, number>();
  muted: boolean;

  constructor() {
    this.muted = attempt(
      "audio.loadMute",
      () => localStorage.getItem(MUTE_KEY) === "1",
      false,
    );
    const unlock = () => {
      this.ensureContext();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
  }

  private ensureContext(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    attempt(
      "audio.init",
      () => {
        const ctx = new AudioContext();
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : 0.5;
        const comp = ctx.createDynamicsCompressor();
        master.connect(comp).connect(ctx.destination);
        const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
        this.master = master;
        this.noise = noise;
      },
      undefined,
    );
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    attempt(
      "audio.saveMute",
      () => localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0"),
      undefined,
    );
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(
        this.muted ? 0 : 0.5,
        this.ctx.currentTime,
        0.05,
      );
    return this.muted;
  }

  attach(session: MatchSession): void {
    this.detach();
    const { bus } = session;
    this.unsubscribers.push(
      bus.on("impact", ({ strength, tags }) => {
        if (tags.includes("blocked")) this.clank(strength);
        else this.thud(strength);
      }),
      bus.on("dashTelegraph", () =>
        this.tone("charge", 220, 440, 0.3, "sawtooth", 0.04),
      ),
      bus.on("dashStarted", () => this.whoosh()),
      bus.on("dodged", () => this.tone("dodge", 900, 1500, 0.08, "sine", 0.05)),
      bus.on("braced", () =>
        this.tone("brace", 160, 120, 0.15, "square", 0.04),
      ),
      bus.on("bumperHit", () => this.boing()),
      bus.on("pickupCollected", () => this.chime([660, 880, 1320])),
      bus.on("pickupSpawned", () => this.chime([1320, 1760], 0.04)),
      bus.on("eliminated", ({ cause }) =>
        cause === "ringout" ? this.slideWhistle() : this.pop(),
      ),
      bus.on("ringWarning", () => this.alarm()),
      bus.on("ringCollapseStart", () => this.rumble(1.6)),
      bus.on("segmentCollapsed", () => this.rumble(0.35, 0.08)),
      bus.on("countdown", ({ value }) =>
        this.tone(
          "count",
          value > 0 ? 520 : 1040,
          value > 0 ? 520 : 1040,
          value > 0 ? 0.15 : 0.45,
          "triangle",
          0.18,
        ),
      ),
      bus.on("suddenDeath", () => this.alarm(true)),
      bus.on(
        "matchEnded",
        ({ winner }) =>
          winner !== null &&
          this.chime([523, 659, 784, 1047, 1319], 0.16, 0.12),
      ),
    );
  }

  detach(): void {
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers.length = 0;
  }

  private ready(key: string, minGap = 0.03): AudioContext | null {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return null;
    const last = this.lastPlayed.get(key) ?? -1;
    if (ctx.currentTime - last < minGap) return null;
    this.lastPlayed.set(key, ctx.currentTime);
    return ctx;
  }

  private envelope(
    ctx: AudioContext,
    peak: number,
    attack: number,
    decay: number,
  ): GainNode {
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(this.master!);
    return g;
  }

  private tone(
    key: string,
    from: number,
    to: number,
    dur: number,
    type: OscillatorType,
    vol: number,
  ): void {
    const ctx = this.ready(key);
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + dur);
    osc.connect(this.envelope(ctx, vol, 0.01, dur));
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.05);
  }

  private noiseBurst(
    ctx: AudioContext,
    filterType: BiquadFilterType,
    freq: number,
    endFreq: number,
    vol: number,
    dur: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(
      endFreq,
      ctx.currentTime + dur,
    );
    src.connect(filter).connect(this.envelope(ctx, vol, 0.01, dur));
    src.start();
    src.stop(ctx.currentTime + dur + 0.05);
  }

  private thud(strength: number): void {
    const ctx = this.ready("thud", 0.04);
    if (!ctx) return;
    const k = Math.min(1, strength / 14);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140 + k * 60, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.18);
    osc.connect(this.envelope(ctx, 0.15 + k * 0.45, 0.005, 0.2));
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    this.noiseBurst(ctx, "lowpass", 2400, 300, 0.05 + k * 0.2, 0.12);
  }

  private clank(strength: number): void {
    const ctx = this.ready("clank", 0.05);
    if (!ctx) return;
    const k = Math.min(1, strength / 14);
    for (const f of [520, 1180]) {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = f;
      osc.connect(this.envelope(ctx, 0.04 + k * 0.08, 0.003, 0.22));
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  }

  private whoosh(): void {
    const ctx = this.ready("whoosh", 0.06);
    if (ctx) this.noiseBurst(ctx, "bandpass", 400, 2800, 0.18, 0.28);
  }

  private boing(): void {
    this.tone("boing", 180, 620, 0.22, "triangle", 0.25);
  }

  private chime(notes: number[], vol = 0.1, step = 0.07): void {
    const ctx = this.ready(`chime${notes[0]}`, 0.08);
    if (!ctx) return;
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = ctx.currentTime + i * step;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(g).connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  private pop(): void {
    const ctx = this.ready("pop", 0.05);
    if (!ctx) return;
    this.noiseBurst(ctx, "lowpass", 5000, 200, 0.45, 0.35);
    this.tone("popTone", 90, 40, 0.4, "sine", 0.4);
  }

  private slideWhistle(): void {
    this.tone("whistle", 1400, 180, 0.9, "sine", 0.12);
  }

  private alarm(urgent = false): void {
    const ctx = this.ready(urgent ? "alarmU" : "alarm", 0.5);
    if (!ctx) return;
    const repeats = urgent ? 4 : 2;
    for (let i = 0; i < repeats; i++) {
      const osc = ctx.createOscillator();
      osc.type = "square";
      const t = ctx.currentTime + i * 0.28;
      osc.frequency.setValueAtTime(urgent ? 880 : 660, t);
      osc.frequency.setValueAtTime(urgent ? 660 : 495, t + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(g).connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.28);
    }
  }

  private rumble(dur: number, vol = 0.22): void {
    const ctx = this.ready(`rumble${dur}`, 0.15);
    if (ctx) this.noiseBurst(ctx, "lowpass", 220, 50, vol, dur);
  }

  dispose(): void {
    this.detach();
    void this.ctx?.close();
  }
}
