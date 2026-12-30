"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import type { ScreenProps } from "../lab/types";
import { buildSendingDomains, buildSpareDomains, buildMailboxes, INBOXES_PER_DOMAIN, SENDING_INBOXES } from "../lib/domains";
import {
  useScrubClock,
  useDeckHandle,
  seg,
  easeOut,
  clamp01,
  lerp,
  phase,
} from "../lab/engine/useScrubClock";
import { NarrationRail, type NarrationStep } from "../lab/engine/NarrationRail";

// ── beat timeline (seconds) ──
// The weekly check: where test emails land → every inbox → the domains, with a
// tired one swapped for a warm spare → what next week looks like.
const T = {
  gaugeStart: 0.4,
  gaugeDur: 2.6,
  ringsStart: 2.4,
  ringStagger: 0.05,
  ringDur: 0.6,
  domainStart: 4.4,
  domainStagger: 0.1,
  swapAt: 6.6, // the weak domain rests, a spare steps in
  campStart: 7.2,
  campStagger: 0.45,
  campBarDur: 3.0,
};
const DURATION = 11.2;
const BASE = 3.6; // ambient period (canvas glow + packets)

const N_RINGS = SENDING_INBOXES; // 24

// OUR OWN inbox placement test, 1 September 2026: the same pitch at 54 and at
// 173 words. Same numbers as the outbound page (Machine.tsx, LEN).
const PLACEMENT = { gmail: 92.6, microsoft: 85.2, microsoftLong: 0 };

/** Which of the 12 domains gets rested in the example. */
const RESTING = 4;

type Campaign = { name: string; target: number; start: number };

export default function MonitoringScreen({ businessName, slug, deckHandleRef, onDone }: ScreenProps) {
  const reduce = !!useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const lastTRef = useRef(0);
  const pushedRef = useRef(-1);
  const [dt, setDt] = useState(0);

  const domainNames = useMemo(() => buildSendingDomains(slug), [slug]);
  const mailboxes = useMemo(() => buildMailboxes(domainNames, INBOXES_PER_DOMAIN), [domainNames]);

  const rings = useMemo(() => {
    const dipIdx = new Set([4, 20]);
    // both inboxes of the domain that rests below
    const pausedIdx = new Set([RESTING * INBOXES_PER_DOMAIN, RESTING * INBOXES_PER_DOMAIN + 1]);
    return Array.from({ length: N_RINGS }, (_, i) => ({
      i,
      handle: mailboxes[i]?.handle ?? `inbox-${i}`,
      appear: T.ringsStart + i * T.ringStagger,
      dips: dipIdx.has(i),
      paused: pausedIdx.has(i),
    }));
  }, [mailboxes]);

  // 12 sending + 2 spares. Bars are an example and carry no number.
  const domains = useMemo(
    () => [
      ...domainNames.map((d, i) => ({ name: d, health: i === RESTING ? 42 : [96, 91, 98, 88, 94, 90, 97, 92, 95, 89, 93, 96][i] ?? 92, spare: false, resting: i === RESTING })),
      ...buildSpareDomains(slug).map((d) => ({ name: d, health: 97, spare: true, resting: false })),
    ],
    [domainNames, slug]
  );

  const campaigns: Campaign[] = useMemo(
    () => [
      { name: `${businessName} · Founders`, target: 0.74, start: T.campStart },
      { name: `${businessName} · Heads of sales`, target: 0.52, start: T.campStart + T.campStagger },
      { name: `${businessName} · Old leads`, target: 0.31, start: T.campStart + T.campStagger * 2 },
    ],
    [businessName]
  );

  const steps: NarrationStep[] = useMemo(
    () => [
      { n: "01", title: "Where do the emails land?", detail: <p>A sent email isn&apos;t a seen one. So we send test emails to inboxes we can open, and look: inbox or spam.</p> },
      { n: "02", title: "Every inbox gets a score", detail: <p>If one of {businessName}&apos;s inboxes drops under <span className="text-white/80">98 out of 100</span>, it comes out and rests before it pulls the others down.</p> },
      { n: "03", title: "Domains get swapped, not saved", detail: <p>We compare them with each other. The weak one rests and <span className="text-white/80">a warm spare steps in the same day</span>. Bounces at 3%, or a place on a blocklist, and it&apos;s out at once.</p> },
      { n: "04", title: "Then we pick next week", detail: <p>The group with real interest gets more people, the flat one stops. You hear what came back, counted in people, on your call and in a report.</p> },
    ],
    [businessName]
  );

  const drawCanvas = useCallback((t: number) => {
    const ctx = ctxRef.current;
    const { w, h } = sizeRef.current;
    if (!ctx || !w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const railW = Math.min(w * 0.34, 440);
    const panelX = railW + 16;
    const panelW = w - panelX - 24;

    const ax = panelX + panelW * 0.27;
    const bx = panelX + panelW * 0.76;
    const topY = h * 0.3;
    const cy = h * 0.8;
    const cxm = panelX + panelW * 0.5;

    const glow = (gx: number, gy: number, on: number, hex: string) => {
      if (on <= 0) return;
      const breathe = 1 + 0.06 * Math.sin((t / BASE) * Math.PI * 2);
      const r = 150 * breathe;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      g.addColorStop(0, `${hex}${(0.09 * on).toFixed(3)})`);
      g.addColorStop(1, hex + "0)");
      ctx.fillStyle = g;
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    };
    // Row 1 glow (behind the deliverability card, now spanning full width)
    glow(cxm, topY, easeOut(seg(t, T.gaugeStart, T.gaugeStart + 1.2)), "rgba(255,90,77,");
    glow(bx, topY, easeOut(seg(t, T.ringsStart, T.domainStart)), "rgba(255,90,77,");
    glow(cxm, cy, easeOut(seg(t, T.campStart, T.campStart + 1.2)), "rgba(124,92,255,");

    // connectors between regions: draw once, then flow packets forever (seamless)
    const link = (x1: number, y1: number, x2: number, y2: number, prog: number, color: string, pk: string, off: number) => {
      if (prog <= 0) return;
      const midx = (x1 + x2) / 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      const segs = 36;
      const last = Math.max(1, Math.floor(segs * clamp01(prog)));
      for (let s = 1; s <= last; s++) {
        const f = s / segs;
        ctx.lineTo(bez(x1, midx, midx, x2, f), bez(y1, y1, y2, y2, f));
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (prog >= 1) {
        for (let p = 0; p < 2; p++) {
          const f = phase(t, BASE, off + p / 2);
          const fade = Math.sin(Math.PI * f);
          ctx.beginPath();
          ctx.arc(bez(x1, midx, midx, x2, f), bez(y1, y1, y2, y2, f), 1.9, 0, Math.PI * 2);
          ctx.fillStyle = pk.replace("A", (0.85 * fade).toFixed(3));
          ctx.fill();
        }
      }
    };
    link(ax, topY + 12, bx, topY + 12, easeOut(seg(t, T.ringsStart - 0.2, T.ringsStart + 0.8)), "rgba(255,90,77,0.16)", "rgba(255,150,135,A)", 0.0);
    link(bx, topY + 12, cxm, cy - 14, easeOut(seg(t, T.campStart - 0.2, T.campStart + 0.8)), "rgba(124,92,255,0.18)", "rgba(167,143,255,A)", 0.4);
  }, []);

  const onFrame = useCallback(
    (t: number) => {
      const prev = lastTRef.current;
      if (t < prev - 0.5) pushedRef.current = -1;
      lastTRef.current = t;
      drawCanvas(t);
      if (pushedRef.current < DURATION) {
        const clamped = Math.min(t, DURATION);
        pushedRef.current = clamped;
        setDt(clamped);
      }
    },
    [drawCanvas]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctxRef.current = ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const w = root.clientWidth;
      const h = root.clientHeight;
      sizeRef.current = { w, h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCanvas(lastTRef.current);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [drawCanvas]);

  const controls = useScrubClock(onFrame, { duration: DURATION, reduced: reduce, autoPlay: !deckHandleRef, onDone, loop: true });
  useDeckHandle(controls, deckHandleRef);

  const activeNarration = dt >= T.campStart ? 4 : dt >= T.domainStart ? 3 : dt >= T.ringsStart ? 2 : dt >= T.gaugeStart ? 1 : 0;
  const ringsLive = rings.filter((r) => dt >= r.appear).length;
  const landed = easeOut(seg(dt, T.gaugeStart, T.gaugeStart + T.gaugeDur));
  const pct = (v: number) => `${(v * landed).toFixed(1)}%`;
  const campsLive = campaigns.filter((c) => dt >= c.start).length;

  return (
    <div ref={rootRef} className="relative h-full w-full overflow-hidden bg-ink-950">
      <div className="absolute inset-0 bg-grid-fine opacity-[0.16]" />
      <div className="absolute inset-0" style={{ background: "radial-gradient(70% 60% at 60% 45%, rgba(255,90,77,0.07), transparent 60%)" }} />
      <div className="noise" />
      <canvas ref={canvasRef} className="absolute inset-0" />

      <NarrationRail
        eyebrow={<><span className="dot" /> Step 10 · Weekly check</>}
        headline={<><span className="text-gradient">Every week</span><br /><span className="text-gradient-accent">we check the machine.</span></>}
        steps={steps}
        activeCount={activeNarration}
        reduced={reduce}
      />

      {/* DASHBOARD (right ~66%) */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        <div className="absolute top-0 bottom-0 right-0 flex flex-col gap-3 px-6 md:px-8 pt-[60px] pb-[74px]" style={{ left: "min(34%, 440px)" }}>
          {/* row 1: where our test emails land, full width */}
          <div style={{ flex: "0.85 1 0%", minHeight: 0 }}>
            <RegionCard appear={seg(dt, T.gaugeStart - 0.2, T.gaugeStart + 0.4)} reduced={reduce}>
              <RegionHead kicker="Inbox test" title="Where do the emails land?" badge="our own test" live={dt > T.gaugeStart + 0.5} />
              <div className="mt-2 flex items-center gap-6">
                <Gauge value={PLACEMENT.gmail * landed} appear={seg(dt, T.gaugeStart - 0.2, T.gaugeStart + 0.4)} />
                <div className="flex-1 min-w-0">
                  <Heartbeat />
                  <div className="mt-2 text-[11px] font-mono text-white/45 leading-relaxed max-w-[520px]">
                    We send test emails to inboxes we can open, and count. These are our own numbers for a 54 word email, 1 September 2026. The 173 word version of it reached no Microsoft inbox at all.
                  </div>
                </div>
                <div className="hidden lg:flex flex-col gap-2 shrink-0 border-l border-white/8 pl-6">
                  <StatMini label="Gmail, 54 words" value={pct(PLACEMENT.gmail)} tone="accent" />
                  <StatMini label="Microsoft, 54 words" value={pct(PLACEMENT.microsoft)} tone="accent" />
                  <StatMini label="Microsoft, 173 words" value={`${PLACEMENT.microsoftLong}%`} tone="muted" />
                </div>
              </div>
            </RegionCard>
          </div>

          {/* row 2: every inbox + the domains, spares included */}
          <RegionCard appear={seg(dt, T.ringsStart - 0.2, T.ringsStart + 0.4)} reduced={reduce} style={{ flex: "1 1 0%", minHeight: 0 }}>
            <div className="grid grid-cols-[minmax(0,0.62fr)_minmax(0,1fr)] gap-5 h-full">
              <div className="min-w-0">
                <RegionHead kicker="Inboxes" title="Every inbox gets a score" live={dt > T.ringsStart + 0.6} />
                <div className="mt-4 grid grid-cols-6 gap-x-2 gap-y-3">
                  {rings.map((r) => <HealthRing key={r.i} ring={r} dt={dt} />)}
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[9px] font-mono uppercase tracking-[0.14em]">
                  <span className="text-white/35 tabular-nums">{ringsLive}/{N_RINGS} inboxes</span>
                  <span className="inline-flex items-center gap-2">
                    <LegendDot color="#ff5a4d" label="healthy" />
                    <LegendDot color="#facc6b" label="watching" />
                    <LegendDot color="#5b6472" label="resting" />
                  </span>
                </div>
              </div>
              <div className="min-w-0 border-l border-white/8 pl-5">
                <RegionHead kicker="Domains" title="A tired one rests, a spare steps in" live={dt > T.domainStart + 0.6} />
                <div className="mt-3 grid grid-flow-col grid-rows-7 gap-x-5 gap-y-2">
                  {domains.map((d, i) => (
                    <DomainRow key={d.name} name={d.name} health={d.health} state={d.resting && dt >= T.swapAt ? "resting" : d.spare ? (i === domainNames.length && dt >= T.swapAt + 0.5 ? "stepped in" : "spare") : "sending"} appear={clamp01(seg(dt, T.domainStart + i * T.domainStagger, T.domainStart + i * T.domainStagger + 0.5))} />
                  ))}
                </div>
              </div>
            </div>
          </RegionCard>

          {/* row 3: next week */}
          <RegionCard appear={seg(dt, T.campStart - 0.2, T.campStart + 0.4)} reduced={reduce} className="shrink-0">
            <div className="flex items-center justify-between">
              <RegionHead kicker="Next week" title="More of what gets interest" live={campsLive > 0} inline />
              <span className="inline-flex items-center gap-1.5 chip !py-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/instantly.png" alt="" width={13} height={13} style={{ width: 13, height: 13 }} className="object-contain" /> Instantly
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {campaigns.map((c, idx) => {
                const prog = c.target * easeOut(seg(dt, c.start + 0.2, c.start + 0.2 + T.campBarDur));
                return <CampaignCard key={c.name} name={c.name} progress={prog} appear={clamp01(seg(dt, c.start, c.start + 0.5))} scaled={idx === 0 && dt >= T.campStart + 2} reduced={reduce} />;
              })}
            </div>
          </RegionCard>
        </div>
      </div>

      {!deckHandleRef && (
        <button onClick={() => controls.play()} className="absolute bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full glass px-4 py-2.5 text-[11px] font-mono uppercase tracking-[0.18em] text-white/70 hover:text-accent transition cursor-pointer">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Replay
        </button>
      )}
    </div>
  );
}

/* ── EKG heartbeat — pure SVG/SMIL, loops forever independent of React ── */
const EKG = "M0,18 L34,18 L40,8 L46,30 L52,18 L88,18 L94,8 L100,30 L106,18 L140,18";
function Heartbeat() {
  return (
    <svg viewBox="0 0 140 36" className="w-full h-9" preserveAspectRatio="none" aria-hidden>
      <path d={EKG} fill="none" stroke="rgba(255,90,77,0.35)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle r="2.6" fill="#ff5a4d" style={{ filter: "drop-shadow(0 0 5px #ff5a4d)" }}>
        <animateMotion dur="2.4s" repeatCount="indefinite" path={EKG} />
      </circle>
    </svg>
  );
}

/* ── Compact metric readout (right side of the deliverability card) ── */
function StatMini({ label, value, tone }: { label: string; value: string; tone: "accent" | "muted" }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[8.5px] font-mono uppercase tracking-[0.16em] text-white/40">{label}</span>
      <span className={`font-display text-[16px] tabular-nums ${tone === "accent" ? "text-accent" : "text-white/85"}`}>{value}</span>
    </div>
  );
}

type DomainState = "sending" | "resting" | "spare" | "stepped in";
function DomainRow({ name, health, state, appear }: { name: string; health: number; state: DomainState; appear: number }) {
  const a = clamp01(appear);
  const on = state === "sending" || state === "stepped in";
  const color = state === "resting" ? "#5b6472" : state === "spare" ? "#7c5cff" : "#ff5a4d";
  return (
    <div className="flex items-center gap-2 min-w-0" style={{ opacity: a, transform: `translateX(${(1 - easeOut(a)) * 12}px)` }}>
      <span className="w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-500" style={{ background: color, boxShadow: on ? `0 0 6px ${color}` : "none" }} />
      <span className={`font-mono text-[10.5px] truncate flex-1 min-w-0 transition-colors duration-500 ${state === "resting" ? "text-white/35" : "text-white/75"}`}>{name}</span>
      <div className="w-8 h-1.5 rounded-full bg-white/[0.07] overflow-hidden shrink-0 hidden xl:block">
        <div className="h-full rounded-full transition-colors duration-500" style={{ width: `${health}%`, background: color }} />
      </div>
      <span className="font-mono text-[9px] shrink-0 w-[58px] text-right transition-colors duration-500" style={{ color: state === "sending" ? "rgba(255,255,255,0.4)" : state === "resting" ? "#9aa3b2" : state === "spare" ? "#a78fff" : "#ff8a7d" }}>{state}</span>
    </div>
  );
}

function RegionCard({ appear, reduced, className, style, children }: { appear: number; reduced?: boolean; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const a = clamp01(appear);
  return (
    <div className={`rounded-2xl glass p-4 md:p-5 shadow-[0_20px_60px_rgba(0,0,0,0.45)] pointer-events-auto ${className ?? ""}`} style={{ opacity: a, transform: reduced ? undefined : `translateY(${(1 - easeOut(a)) * 16}px)`, ...style }}>
      {children}
    </div>
  );
}

function RegionHead({ kicker, title, live, inline, badge = "example" }: { kicker: string; title: string; live: boolean; inline?: boolean; badge?: string }) {
  return (
    <div className={inline ? "" : "flex items-center justify-between"}>
      <div>
        <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-accent/75">{kicker}</div>
        <div className="text-[13px] md:text-[14px] text-white font-medium leading-snug mt-0.5">{title}</div>
      </div>
      {!inline && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/12 border border-accent/35 px-2 py-1 text-[9px] font-mono uppercase tracking-[0.14em] text-accent transition-opacity" style={{ opacity: live ? 1 : 0 }}>
          <span className="w-1 h-1 rounded-full bg-accent animate-pulse" /> {badge}
        </span>
      )}
    </div>
  );
}

function Gauge({ value, appear }: { value: number; appear: number }) {
  const a = clamp01(appear);
  const R = 34;
  const C = 2 * Math.PI * R;
  const sweep = 0.75;
  const frac = clamp01(value / 100);
  const dash = C * sweep;
  const offset = dash * (1 - frac);
  return (
    <div className="shrink-0 flex flex-col items-center" style={{ opacity: a }}>
      <div className="relative" style={{ width: 88, height: 88 }}>
        <svg width="88" height="88" viewBox="0 0 96 96" className="-rotate-[135deg]">
          <circle cx="48" cy="48" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${dash} ${C}`} />
          <circle cx="48" cy="48" r={R} fill="none" stroke="url(#gaugeGrad)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${dash} ${C}`} strokeDashoffset={offset} style={{ filter: "drop-shadow(0 0 6px rgba(255,90,77,0.6))" }} />
          <defs><linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#ff5a4d" /><stop offset="100%" stopColor="#ff8a7d" /></linearGradient></defs>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[17px] text-white leading-none tabular-nums">{value.toFixed(1)}%</span>
          <span className="text-[8px] font-mono uppercase tracking-[0.16em] text-white/40 mt-0.5">gmail</span>
        </div>
      </div>
    </div>
  );
}

type Ring = { i: number; handle: string; appear: number; dips: boolean; paused: boolean };
function HealthRing({ ring, dt }: { ring: Ring; dt: number }) {
  const a = clamp01((dt - ring.appear) / T.ringDur);
  const fill = easeOut(a);
  let color = "#ff5a4d";
  let healthFrac = fill;
  if (ring.dips) {
    const dipStart = ring.appear + 1.2;
    const w = seg(dt, dipStart, dipStart + 1.6);
    const tri = 1 - Math.abs(w * 2 - 1);
    if (w > 0 && w < 1) {
      color = "#facc6b";
      healthFrac = fill * (1 - 0.45 * tri);
    }
  }
  const PAUSE_AT = T.swapAt;
  if (ring.paused) {
    const p = clamp01((dt - PAUSE_AT) / 0.6);
    color = p > 0 ? lerpColor("#facc6b", "#5b6472", p) : "#ff5a4d";
    if (dt >= PAUSE_AT - 0.9 && dt < PAUSE_AT) color = "#facc6b";
  }
  const R = 9;
  const C = 2 * Math.PI * R;
  const ringFrac = ring.paused && dt >= PAUSE_AT ? 1 : healthFrac;
  const offset = C * (1 - clamp01(ringFrac));
  return (
    <div className="relative flex items-center justify-center" style={{ opacity: a > 0 ? 1 : 0 }} title={ring.handle}>
      <svg width="24" height="24" viewBox="0 0 24 24" className="-rotate-90">
        <circle cx="12" cy="12" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2.4" />
        <circle cx="12" cy="12" r={R} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={offset} style={{ filter: `drop-shadow(0 0 3px ${color}88)` }} />
      </svg>
      {ring.paused && dt >= PAUSE_AT && (
        <svg width="9" height="9" viewBox="0 0 24 24" className="absolute" fill="#9aa3b2" aria-hidden>
          <rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" />
        </svg>
      )}
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1 text-white/35"><span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />{label}</span>;
}

function CampaignCard({ name, progress, appear, scaled, reduced }: { name: string; progress: number; appear: number; scaled: boolean; reduced?: boolean }) {
  const a = clamp01(appear);
  return (
    <div className={`rounded-xl border px-3 py-2.5 transition-colors ${scaled ? "bg-accent/[0.07] border-accent/35" : "bg-ink-800/70 border-white/10"}`} style={{ opacity: a, transform: reduced ? undefined : `translateY(${(1 - easeOut(a)) * 12}px)` }}>
      <div className="flex items-center justify-between mb-2">
        <span className="font-mono text-[11px] text-white/80 truncate">{name}</span>
        {scaled && <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-mono text-accent"><ArrowUp /> gets more</span>}
      </div>
      <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${clamp01(progress) * 100}%`, background: scaled ? "linear-gradient(90deg,#ff5a4d,#ff8a7d)" : "linear-gradient(90deg,#7c5cff,#9a82ff)" }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[9px] font-mono text-white/40 tabular-nums">
        <span>{Math.round(clamp01(progress) * 100)}% sent</span>
        <span className="inline-flex items-center gap-1 text-accent/80"><span className="w-1 h-1 rounded-full bg-accent animate-pulse" /> sending</span>
      </div>
    </div>
  );
}

function ArrowUp() {
  return <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M12 19V5M5 12l7-7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function CheckMini() {
  return <svg width="8" height="8" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function bez(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}
function lerpColor(a: string, b: string, t: number) {
  const pa = hexToRgb(a);
  const pb = hexToRgb(b);
  return `rgb(${Math.round(lerp(pa[0], pb[0], t))},${Math.round(lerp(pa[1], pb[1], t))},${Math.round(lerp(pa[2], pb[2], t))})`;
}
function hexToRgb(h: string): [number, number, number] {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
