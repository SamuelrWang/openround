"use client";

import { useState } from "react";
import { FilterField, MultiSelect, Toolbar } from "@/design/interactive";

const FUNCTIONS = [
  { value: "Engineering", label: "Engineering", count: 42 },
  { value: "Sales", label: "Sales", count: 18 },
  { value: "Research", label: "Research", count: 9 },
  { value: "Operations", label: "Operations", count: 6 },
];
const PLACES = [
  { value: "San Francisco", label: "San Francisco", count: 31 },
  { value: "New York", label: "New York", count: 14 },
  { value: "Remote", label: "Remote", count: 12 },
  { value: "London", label: "London", count: 5 },
];

export function MultiSelectDemo() {
  const [q, setQ] = useState("");
  const [fn, setFn] = useState<string[]>(["Sales"]);
  const [place, setPlace] = useState<string[]>([]);
  return (
    <Toolbar>
      <FilterField value={q} onChange={setQ} placeholder="Search roles" />
      <MultiSelect label="Function" options={FUNCTIONS} selected={fn} onChange={setFn} />
      <MultiSelect label="Location" options={PLACES} selected={place} onChange={setPlace} />
    </Toolbar>
  );
}
