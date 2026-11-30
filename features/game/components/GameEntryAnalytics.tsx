"use client";

import { Analytics } from "@vercel/analytics/next";

export function GameEntryAnalytics() {
  return (
    <Analytics
      debug={false}
      beforeSend={(event) => {
        // Keep auth tokens and query parameters out of analytics payloads.
        const url = new URL(event.url, window.location.origin);
        url.search = "";
        url.hash = "";
        return { ...event, url: url.href };
      }}
    />
  );
}
