"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function utcText(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

function localText(iso: string, long: boolean): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: long ? "full" : "medium",
    timeStyle: long ? "long" : "short",
  }).format(new Date(iso));
}

/**
 * Stored timestamps are UTC. They are rendered in the viewer's own locale and time zone in the
 * browser; the server render (and the first client render) uses UTC so hydration always matches.
 */
export function LocalTime({ iso, long = false }: { iso: string; long?: boolean }) {
  const text = useSyncExternalStore(
    subscribe,
    () => localText(iso, long),
    () => utcText(iso),
  );
  return (
    <time dateTime={iso} title={`${iso} (UTC)`}>
      {text}
    </time>
  );
}
