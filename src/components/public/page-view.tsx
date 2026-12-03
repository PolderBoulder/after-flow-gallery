"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { track } from "./share";

/** Cookieless page-view beacon (one per client-side route change). */
export function PageViewTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (/^\/events\/[^/]+\/photos\//.test(pathname)) return; // counted as photo_view by the viewer
    track("page_view");
  }, [pathname]);
  return null;
}

/** Fires once per gallery visit. */
export function EventViewTracker({ eventId, albumId }: { eventId: string; albumId?: string }) {
  useEffect(() => {
    track("event_view", { eventId, albumId });
  }, [eventId, albumId]);
  return null;
}
