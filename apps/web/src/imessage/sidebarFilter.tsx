import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { resolveThreadRequest } from "@t3tools/client-runtime/state/thread-status";
import { AlarmClockIcon, BellIcon, createLucideIcon, MessageCircleMoreIcon } from "lucide-react";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { useEffect, useLayoutEffect } from "react";

import { useSidebarShortcutHintsVisible } from "~/components/Sidebar.logic";
import { Kbd } from "~/components/ui/kbd";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useLocalStorage, writeLocalStorageValue } from "~/hooks/useLocalStorage";
import { isTerminalFocused } from "~/lib/terminalFocus";
import { isMacPlatform } from "~/lib/utils";
import type { ShortcutModifierState } from "~/shortcutModifierState";

const FILTERS = ["done", "working", "snoozed", "settled", "attention"] as const;
export type ImessageSidebarFilter = (typeof FILTERS)[number];
export type ImessageSidebarFilterCounts = Readonly<Record<ImessageSidebarFilter, number>>;

const ResolvedChatIcon = createLucideIcon("resolved-chat", [
  [
    "path",
    {
      d: "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719",
      key: "bubble",
    },
  ],
  ["path", { d: "m7.8 12 2.8 2.8 5.8-6", key: "check" }],
]);

const MoveToTrayIcon = createLucideIcon("move-to-tray", [
  [
    "path",
    {
      d: "M12 2v10m-4-4 4 4 4-4M6 7H4.8L2 15v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4l-2.8-8H18M2 15h6l1.5 2h5l1.5-2h6",
      key: "tray",
    },
  ],
]);

const FILTER_ICONS = {
  done: ResolvedChatIcon,
  working: MessageCircleMoreIcon,
  snoozed: AlarmClockIcon,
  settled: MoveToTrayIcon,
  attention: BellIcon,
} as const;

const FILTER_KEY = "t3code:imessage:sidebar-filter";
const FilterSchema = Schema.Literals(FILTERS);
// T3's shelf keys in Sidebar.tsx: a filtered shelf lists its threads only while expanded.
const SHELF_EXPANDED_KEY: Partial<Record<ImessageSidebarFilter, string>> = {
  working: "t3code:sidebar:working-expanded",
  snoozed: "t3code:sidebar:snoozed-expanded",
  settled: "t3code:sidebar:settled-expanded",
};

type FilterableThread = Parameters<typeof isThreadWorking>[0] &
  Parameters<typeof resolveThreadRequest>[0];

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

export function applyImessageSidebarFilter<
  T extends FilterableThread,
  P extends SectionedThreads<T>,
>(
  filter: ImessageSidebarFilter,
  partition: P & SectionedThreads<T>,
): { readonly partition: P; readonly counts: ImessageSidebarFilterCounts } {
  const counts = {
    done: 0,
    working: 0,
    attention: 0,
    snoozed: partition.snoozedThreads.length,
    settled: partition.settledThreads.length,
  };
  const matches = (thread: T) => {
    const working = isThreadWorking(thread);
    const needsAttention =
      resolveThreadRequest(thread) !== null ||
      (!working && thread.interactionMode === "plan" && thread.hasActionableProposedPlan);
    const section = needsAttention ? "attention" : working ? "working" : "done";
    counts[section]++;
    return section === filter;
  };
  const pinnedThreads = partition.pinnedThreads.filter(matches);
  const activeThreads = partition.activeThreads.filter(matches);
  const workingThreads = partition.workingThreads.filter(matches);
  // A guest request can arrive while the thread is still in the Working shelf.
  if (filter !== "working") activeThreads.push(...workingThreads);
  return {
    partition: {
      ...partition,
      pinnedThreads,
      activeThreads,
      workingThreads: filter === "working" ? workingThreads : [],
      snoozedThreads: filter === "snoozed" ? partition.snoozedThreads : [],
      settledThreads: filter === "settled" ? partition.settledThreads : [],
    },
    counts,
  };
}

function matchesFilterShortcut({ ctrlKey, metaKey, altKey, shiftKey }: ShortcutModifierState) {
  return ctrlKey && !metaKey && !altKey && !shiftKey && !isTerminalFocused();
}

function selectImessageSidebarFilter(next: ImessageSidebarFilter) {
  writeLocalStorageValue(FILTER_KEY, next, "done", FilterSchema);
  // Collapsed shelves also stop paging in older settled threads the filter would hide.
  for (const [shelf, key] of Object.entries(SHELF_EXPANDED_KEY)) {
    writeLocalStorageValue(key, shelf === next, false, Schema.Boolean);
  }
}

export function ImessageSidebarFilterBar(props: { counts: ImessageSidebarFilterCounts }) {
  const gt = useGT();
  const [filter] = useImessageSidebarFilter();
  const needsAttention = props.counts.attention > 0;
  const visibleFilters = FILTERS.filter((value) => value !== "attention" || needsAttention);
  // Elsewhere Ctrl+1–9 jumps to threads.
  const shortcutsEnabled = isMacPlatform(navigator.platform);
  const showHints = useSidebarShortcutHintsVisible(
    (modifiers) => shortcutsEnabled && matchesFilterShortcut(modifiers),
  );
  const labels: Record<ImessageSidebarFilter, string> = {
    attention: gt`Needs attention`,
    done: gt({ context: "thread status" })`Done`,
    working: gt({ context: "sidebar section" })`Working`,
    snoozed: gt({ context: "sidebar section" })`Snoozed`,
    settled: gt({ context: "sidebar section" })`Settled`,
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clear the stored bell selection before the empty list paints
  useLayoutEffect(() => {
    if (filter === "attention" && !needsAttention) selectImessageSidebarFilter("done");
  }, [filter, needsAttention]);

  // Capture phase so the focused composer never receives the digit; a focused terminal owns Ctrl chords.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener held while mounted
  useEffect(() => {
    if (!shortcutsEnabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || !matchesFilterShortcut(event)) return;
      const next = visibleFilters.find((_, index) => event.code === `Digit${index + 1}`);
      if (!next) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) selectImessageSidebarFilter(next);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [shortcutsEnabled, visibleFilters]);
  return (
    <div data-imsg-filter-bar="">
      {visibleFilters.map((value, index) => {
        const Icon = FILTER_ICONS[value];
        const shortcut = `⌃${index + 1}`;
        const button = (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            aria-keyshortcuts={shortcutsEnabled ? `Control+${index + 1}` : undefined}
            data-imsg-filter={value}
            onClick={() => selectImessageSidebarFilter(value)}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            <span className="sr-only">{labels[value]}</span>
            <span
              data-imsg-filter-count={props.counts[value]}
              className={showHints ? "sr-only" : undefined}
            >
              {props.counts[value]}
            </span>
            {showHints ? <Kbd aria-hidden>{shortcut}</Kbd> : null}
          </button>
        );

        return (
          <Tooltip key={value}>
            <TooltipTrigger render={button} />
            <TooltipPopup side="bottom">
              {labels[value]}
              {shortcutsEnabled ? ` ${shortcut}` : null}
            </TooltipPopup>
          </Tooltip>
        );
      })}
    </div>
  );
}
