"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Phone and upright tablet layout for a deck slide (narrower than 1024px and
 * taller than wide). The screens are drawn for a wide
 * canvas: on a phone the words and the picture used to land on top of each
 * other. Here the picture is drawn at its normal wide size and scaled down to
 * fit the phone's width, and the narration rail moves below it (through a
 * portal, see NarrationRail), where it can be read and scrolled.
 * On anything wider this component changes nothing: two plain full-size boxes.
 */
const STAGE_W = 1380; // the size the screens are happy at
const STAGE_H = 820;
const RAIL_W = 430; // the part of the picture the rail leaves empty
const NAV_H = 62; // the strip the top nav covers, left out of the crop

const RailSlot = createContext<HTMLElement | null>(null);
/** Where the narration goes on a phone; null means "stay in the picture". */
export const useRailSlot = () => useContext(RailSlot);

export default function PhoneFrame({ children }: { children: React.ReactNode }) {
  const [width, setWidth] = useState(0); // 0 = not a phone
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const prev = useRef(0);

  useLayoutEffect(() => {
    const read = () => {
      const { innerWidth: w, innerHeight: h } = window;
      setWidth(w < 1024 && h > w ? w : 0);
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  // The canvas box just changed size: let the screen measure itself again.
  useEffect(() => {
    if (prev.current === width) return;
    prev.current = width;
    window.dispatchEvent(new Event("resize"));
  }, [width]);

  const phone = width > 0;
  const k = phone ? width / (STAGE_W - RAIL_W) : 1;

  return (
    <RailSlot.Provider value={phone ? slot : null}>
      <div className={phone ? "h-full w-full flex flex-col bg-ink-950 pt-[66px]" : "h-full w-full"}>
        <div
          className={phone ? "relative shrink-0 w-full overflow-hidden" : "h-full w-full"}
          style={phone ? { height: (STAGE_H - NAV_H) * k } : undefined}
        >
          <div
            className={phone ? "absolute top-0 left-0 origin-top-left" : "h-full w-full"}
            style={
              phone
                ? ({
                    width: STAGE_W,
                    height: STAGE_H,
                    transform: `scale(${k}) translate(${-RAIL_W}px, ${-NAV_H}px)`,
                    // screens size a few cards in vw: give them the stage's own
                    "--stage-vw": `${STAGE_W / 100}px`,
                  } as React.CSSProperties)
                : undefined
            }
          >
            {children}
          </div>
        </div>
        <div ref={setSlot} className={phone ? "flex-1 min-h-0 w-full" : "hidden"} />
      </div>
    </RailSlot.Provider>
  );
}
