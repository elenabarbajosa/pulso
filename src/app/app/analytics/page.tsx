"use client";

import { SectionPage, mk } from "@/components/section-page";

const items = mk("analytics", [
  ["kpi-strip", "W"], ["period-compare", "XL"],
  ["correlations", "L"], ["insights", "L"],
  ["strain-recovery", "M"], ["lifestyle-factors", "M"],
  ["weekday-pattern", "M", { settings: { metric: "hrv" } }], ["weekday-pattern", "M", { settings: { metric: "sleepHours" } }],
]);

export default function Page() {
  return <SectionPage page="analytics" titleKey="nav.analytics" items={items} defaultPeriod="90d" />;
}
