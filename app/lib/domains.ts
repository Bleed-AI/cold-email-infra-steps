export function deterministicShuffle<T>(arr: T[], seed: string): T[] {
  let s = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    s = ((s ^ seed.charCodeAt(i)) * 16777619) >>> 0;
  }
  const result = arr.slice();
  for (let i = result.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** The sending set the outbound page shows: 12 domains, 2 inboxes each, plus
 *  2 warm spares. All .com: that is what we buy. */
export const SENDING_DOMAINS = 12;
export const INBOXES_PER_DOMAIN = 2;
export const SENDING_INBOXES = SENDING_DOMAINS * INBOXES_PER_DOMAIN;

export function buildSendingDomains(slug: string): string[] {
  const s = slug || "client";
  return [
    `join${s}.com`,
    `use${s}.com`,
    `${s}-hq.com`,
    `${s}sync.com`,
    `${s}flow.com`,
    `try${s}.com`,
    `get${s}.com`,
    `${s}team.com`,
    `go${s}.com`,
    `with${s}.com`,
    `hello${s}.com`,
    `${s}cloud.com`,
  ];
}

/** Spares: warmed up, not sending, ready to step in. */
export function buildSpareDomains(slug: string): string[] {
  const s = slug || "client";
  return [`meet${s}.com`, `${s}now.com`];
}

export function buildResearchPool(slug: string): {
  approved: string[];
  rejects: string[];
} {
  const s = slug || "client";
  const TLDS = [".com", ".co"];
  const ROOTS = [
    `get${s}`,
    `${s}-app`,
    `${s}grid`,
    `${s}verify`,
    `${s}team`,
    `join${s}`,
    `use${s}`,
    `${s}-hq`,
    `${s}sync`,
    `${s}flow`,
    `${s}-now`,
    `${s}-pro`,
    `${s}cloud`,
    `${s}soft`,
    `${s}tech`,
    `${s}-os`,
    `${s}-labs`,
    `${s}relay`,
    `${s}mail`,
    `try${s}`,
  ];
  const approved = ROOTS.map((r, i) => r + TLDS[i % TLDS.length]);
  const rejects = [
    `spammy-discount-${s}`,
    `${s}-cheap-offer`,
    `free-${s}-promo`,
    `buy-${s}-now`,
  ].map((r) => r + ".com");
  return { approved, rejects };
}

/** Every inbox carries the name of ONE person on the client's team (they pick
 *  who), written a few different ways. Jordan Avery is the example persona. */
const HANDLES = ["jordan", "jordan.avery", "j.avery", "javery", "jordan.a", "avery.jordan"];

export type Mailbox = {
  domain: string;
  handle: string;
  name: string;
  hue: number;
};

export function buildMailboxes(domains: string[], perDomain = INBOXES_PER_DOMAIN): Mailbox[] {
  let idx = 0;
  return domains.flatMap((domain) =>
    Array.from({ length: perDomain }).map(() => {
      const handle = HANDLES[idx % HANDLES.length];
      idx += 1;
      return {
        domain,
        handle: `${handle}@${domain}`,
        name: "Jordan Avery",
        hue: (idx * 47) % 360,
      };
    })
  );
}
