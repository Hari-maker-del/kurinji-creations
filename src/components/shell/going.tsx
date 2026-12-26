"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** A thin bar at the top from the moment a link is tapped until the next page is there. On a slow phone it shows the tap worked. */
function Bar() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [going, setGoing] = useState(false);
  useEffect(() => setGoing(false), [path, query]);
  useEffect(() => {
    let stop: ReturnType<typeof setTimeout>;
    const start = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      setGoing(true); clearTimeout(stop); stop = setTimeout(() => setGoing(false), 12_000);
    };
    // Capture, because Next cancels the click before it reaches the document.
    document.addEventListener("click", start, true);
    return () => { document.removeEventListener("click", start, true); clearTimeout(stop); };
  }, []);
  return going ? <div className="going no-print" role="progressbar" aria-label="Loading the page" /> : null;
}
export const Going = () => <Suspense><Bar /></Suspense>;
