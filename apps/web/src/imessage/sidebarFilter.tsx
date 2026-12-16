import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";

import { useLocalStorage, writeLocalStorageValue } from "~/hooks/useLocalStorage";

export type ImessageSidebarFilter = "done" | "working" | "snoozed" | "settled";
export type ImessageSidebarFilterCounts = Readonly<Record<ImessageSidebarFilter, number>>;

const FILTERS = ["done", "working", "snoozed", "settled"] as const;
const FILTER_KEY = "t3code:imessage:sidebar-filter";
const FilterSchema = Schema.Literals(FILTERS);
// T3's shelf keys in Sidebar.tsx: a filtered shelf lists its threads only while expanded.
const SHELF_EXPANDED_KEY: Partial<Record<ImessageSidebarFilter, string>> = {
  working: "t3code:sidebar:working-expanded",
  snoozed: "t3code:sidebar:snoozed-expanded",
  settled: "t3code:sidebar:settled-expanded",
};

type FilterableThread = Parameters<typeof isThreadWorking>[0];

interface SectionedThreads<T> {
  readonly pinnedThreads: readonly T[];
  readonly activeThreads: readonly T[];
  readonly workingThreads: readonly T[];
  readonly snoozedThreads: readonly T[];
  readonly settledThreads: readonly T[];
}

export function useImessageSidebarFilter() {
  return useLocalStorage(FILTER_KEY, "done" as ImessageSidebarFilter, FilterSchema);
}

/**
 * Keeps the sections of T3's sidebar partition that match the filter. Done is pinned and active
 * threads with no agent running; Working adds running ones from those sections to the Working
 * shelf. The open thread stays listed so the user can see where they are.
 */
export function applyImessageSidebarFilter<
  T extends FilterableThread,
  P extends SectionedThreads<T>,
>(
  filter: ImessageSidebarFilter | null,
  partition: P & SectionedThreads<T>,
  isOpen: (thread: T) => boolean,
): { readonly partition: P; readonly counts: ImessageSidebarFilterCounts } {
  const inbox = [...partition.pinnedThreads, ...partition.activeThreads];
  const runningInInbox = inbox.filter(isThreadWorking).length;
  const counts = {
    done: inbox.length - runningInInbox,
    working: partition.workingThreads.length + runningInInbox,
    snoozed: partition.snoozedThreads.length,
    settled: partition.settledThreads.length,
  };
  if (filter === null) return { partition, counts };
  const keep = (list: readonly T[], matches: (thread: T) => boolean) =>
    list.filter((thread) => matches(thread) || isOpen(thread));
  const inboxMatches =
    filter === "done"
      ? (thread: T) => !isThreadWorking(thread)
      : filter === "working"
        ? isThreadWorking
        : () => false;
  const section = (name: ImessageSidebarFilter, list: readonly T[]) =>
    filter === name ? list : keep(list, () => false);
  return {
    partition: {
      ...partition,
      pinnedThreads: keep(partition.pinnedThreads, inboxMatches),
      activeThreads: keep(partition.activeThreads, inboxMatches),
      workingThreads: section("working", partition.workingThreads),
      snoozedThreads: section("snoozed", partition.snoozedThreads),
      settledThreads: section("settled", partition.settledThreads),
    },
    counts,
  };
}

export function ImessageSidebarFilterBar(props: { counts: ImessageSidebarFilterCounts }) {
  const gt = useGT();
  const [filter, setFilter] = useImessageSidebarFilter();
  const labels: Record<ImessageSidebarFilter, string> = {
    done: gt({ context: "thread status" })`Done`,
    working: gt({ context: "sidebar section" })`Working`,
    snoozed: gt({ context: "sidebar section" })`Snoozed`,
    settled: gt({ context: "sidebar section" })`Settled`,
  };
  const select = (next: ImessageSidebarFilter) => {
    setFilter(next);
    // Collapsed shelves also stop paging in older settled threads the filter would hide.
    for (const [shelf, key] of Object.entries(SHELF_EXPANDED_KEY)) {
      writeLocalStorageValue(key, shelf === next, false, Schema.Boolean);
    }
  };
  return (
    <div data-imsg-filter-bar="">
      {FILTERS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={filter === value}
          data-imsg-filter={value}
          onClick={() => select(value)}
        >
          <span className="truncate">{labels[value]}</span>
          {props.counts[value] > 0 ? (
            <span data-imsg-filter-count="">{props.counts[value]}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
