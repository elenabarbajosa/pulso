"use client";

import { SectionPage, mk } from "@/components/section-page";

const items = mk("sleep", [
  ["sleep-duration", "S", { viz: "value" }], ["sleep-quality", "S", { viz: "ring" }], ["resp", "S", { viz: "value" }], ["hrv", "S", { viz: "value" }],
  ["sleep-duration", "L", { viz: "bar", settings: { target: true, baseline: true } }], ["sleep-stages", "L"],
  ["weekday-pattern", "M", { settings: { metric: "sleepHours" } }], ["sleep-stages", "M", { viz: "share" }],
]);

export default function Page() {
  return <SectionPage page="sleep" titleKey="nav.sleep" items={items} />;
}
