import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { useEffect } from "react";

import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useLocalStorage, writeLocalStorageValue } from "~/hooks/useLocalStorage";
import { isTerminalFocused } from "~/lib/terminalFocus";
import { isMacPlatform } from "~/lib/utils";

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
 * shelf. Filtering is strict: the open thread is hidden too when it doesn't match, so a running
 * thread never shows under Done.
 */
export function applyImessageSidebarFilter<
  T extends FilterableThread,
  P extends SectionedThreads<T>,
>(
  filter: ImessageSidebarFilter | null,
  partition: P & SectionedThreads<T>,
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
    list.filter((thread) => matches(thread));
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

// Physical Control on macOS only: elsewhere Ctrl+1–9 is T3's core thread jump (mod+N).
const SHORTCUT_CODES: Readonly<Record<string, ImessageSidebarFilter>> = {
  Digit1: "done",
  Digit2: "working",
  Digit3: "snoozed",
  Digit4: "settled",
};

function shortcutFilter(event: KeyboardEvent): ImessageSidebarFilter | null {
  if (!event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (event.isComposing) return null;
  return SHORTCUT_CODES[event.code] ?? null;
}

function selectImessageSidebarFilter(next: ImessageSidebarFilter) {
  writeLocalStorageValue(FILTER_KEY, next, "done", FilterSchema);
  // Collapsed shelves also stop paging in older settled threads the filter would hide.
  for (const [shelf, key] of Object.entries(SHELF_EXPANDED_KEY)) {
    writeLocalStorageValue(key, shelf === next, false, Schema.Boolean);
  }
}

function shortcutKey(value: ImessageSidebarFilter) {
  return FILTERS.indexOf(value) + 1;
}

export function ImessageSidebarFilterBar(props: { counts: ImessageSidebarFilterCounts }) {
  const gt = useGT();
  const [filter] = useImessageSidebarFilter();
  const shortcutsEnabled = isMacPlatform(navigator.platform);
  const labels: Record<ImessageSidebarFilter, string> = {
    done: gt({ context: "thread status" })`Done`,
    working: gt({ context: "sidebar section" })`Working`,
    snoozed: gt({ context: "sidebar section" })`Snoozed`,
    settled: gt({ context: "sidebar section" })`Settled`,
  };
  // Capture phase so the focused composer never receives the digit; a focused terminal owns Ctrl chords.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener held while mounted
  useEffect(() => {
    if (!shortcutsEnabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const next = shortcutFilter(event);
      if (next === null || isTerminalFocused()) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) selectImessageSidebarFilter(next);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [shortcutsEnabled]);
  return (
    <div data-imsg-filter-bar="">
      {FILTERS.map((value) => {
        const button = (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            aria-keyshortcuts={shortcutsEnabled ? `Control+${shortcutKey(value)}` : undefined}
            data-imsg-filter={value}
            onClick={() => selectImessageSidebarFilter(value)}
          >
            <span className="truncate">{labels[value]}</span>
            {props.counts[value] > 0 ? (
              <span data-imsg-filter-count="">{props.counts[value]}</span>
            ) : null}
          </button>
        );
        if (!shortcutsEnabled) return button;
        return (
          <Tooltip key={value}>
            <TooltipTrigger render={button} />
            <TooltipPopup side="bottom">
              {labels[value]} ⌃{shortcutKey(value)}
            </TooltipPopup>
          </Tooltip>
        );
      })}
    </div>
  );
}
