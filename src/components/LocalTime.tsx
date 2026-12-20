"use client";

import { useEffect, useState } from "react";

/** Shows a timestamp in the viewer's own time zone. Server and first client render agree (date only) to avoid hydration errors. */
export function LocalTime({ iso, className }: { iso: string; className?: string }) {
  const [text, setText] = useState(iso.slice(0, 10));
  useEffect(() => {
    setText(new Date(iso).toLocaleString());
  }, [iso]);
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}
