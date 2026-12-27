"use client";

import { SectionPage, mk } from "@/components/section-page";

const items = mk("activity", [
  ["strain", "S", { viz: "value" }], ["strain", "M", { viz: "bar" }], ["goals", "M"],
  ["workouts", "L", { viz: "list" }], ["strain-recovery", "L"],
  ["workouts", "M", { viz: "bysport" }], ["weekday-pattern", "M", { settings: { metric: "strain" } }],
]);

export default function Page() {
  return <SectionPage page="activity" titleKey="nav.activity" items={items} />;
}
