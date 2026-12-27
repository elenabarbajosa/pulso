"use client";

import { SectionPage, mk } from "@/components/section-page";

const items = mk("recovery", [
  ["recovery", "S", { viz: "ring" }], ["hrv", "S", { viz: "value" }], ["rhr", "S", { viz: "value" }], ["resp", "S", { viz: "value" }],
  ["recovery", "L", { viz: "line" }], ["hrv", "L", { viz: "band" }],
  ["rhr", "M", { viz: "band" }], ["weekday-pattern", "M", { settings: { metric: "recovery" } }],
  ["recovery-calendar", "XL"],
]);

export default function Page() {
  return <SectionPage page="recovery" titleKey="nav.recovery" items={items} />;
}
