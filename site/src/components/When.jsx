// When is a moment shown in the reader's own time zone. The page is built
// ahead of time (in UTC, wherever it is built) and then drawn again in the
// reader's browser, and the two must agree on what they first draw: so it
// first shows the UTC date, the same everywhere, and once the page is live
// the moment as the reader's clock says it. Times are stored in UTC (ms).
import React, { useEffect, useState } from "react";

const STYLES = {
  day: { year: "numeric", month: "long", day: "numeric" },
  long: { dateStyle: "long", timeStyle: "short" },
  short: { dateStyle: "medium", timeStyle: "short" },
};

export default function When({ ts, as = "short", className }) {
  const iso = new Date(ts).toISOString();
  const [text, setText] = useState(as === "day" ? new Date(ts).toLocaleDateString("en-CA", { ...STYLES.day, timeZone: "UTC" }) : iso.slice(0, 10));
  useEffect(() => setText(new Date(ts).toLocaleString("en-CA", STYLES[as] || STYLES.short)), [ts, as]);
  // the exact moment, in UTC, on a long press or hover: the same for every reader
  return <time className={className} dateTime={iso} title={iso.replace("T", " ").replace(/\.\d+Z$/, " UTC")}>{text}</time>;
}
