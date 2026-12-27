"use client";

import { SectionPage, mk } from "@/components/section-page";

const items = mk("health", [
  ["health-monitor", "XL"],
  ["hrv", "M", { viz: "band" }], ["rhr", "M", { viz: "band" }],
  ["spo2", "M", { viz: "band" }], ["skin-temp", "M", { viz: "band" }],
  ["resp", "M", { viz: "band" }], ["huella-radar", "L"],
]);

export default function Page() {
  return <SectionPage page="health" titleKey="nav.health" items={items} />;
}
