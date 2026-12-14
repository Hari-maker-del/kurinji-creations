"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SORT_OPTIONS, type SortKey } from "@/lib/catalog-shared";

export function SortSelect({ value }: { value: SortKey }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <label className="ui-toolbar__controls">
      <span className="ui-sr">Sort by</span>
      <select
        className="ui-select"
        value={value}
        onChange={(event) => {
          const search = new URLSearchParams(params.toString());
          search.set("sort", event.target.value);
          search.delete("page");
          router.push(`${pathname}?${search.toString()}`, { scroll: false });
        }}
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            Sort: {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
