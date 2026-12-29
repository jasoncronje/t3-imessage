import type { ComposerDispatchMode } from "@t3tools/client-runtime/state/composer-dispatch";
import { useGT } from "gt-react";
import {
  ArrowUpIcon,
  TextCursorInputIcon,
  InboxIcon,
  XIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as Schema from "effect/Schema";
import { Switch } from "../ui/switch";
import type { PromptStashEntry } from "../../promptStashStore";
import { Tasks, taskStorageKey, addThreadTask, removeThreadTask } from "./threadTasks";
import { randomUUID } from "../../lib/utils";
import {
  useLocalStorage,
  readLocalStorageValue,
  writeLocalStorageValue,
} from "../../hooks/useLocalStorage";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Popover, PopoverTrigger, PopoverPopup, PopoverClose, PopoverTitle } from "../ui/popover";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { toastManager } from "../ui/toast";

export type StashRun = {
  id: string;
  status: "running" | "completed" | "settling";
};

export function ThreadStash({
  run,
  autoSendBlocked,
  threadKey,
  mode,
  onSend,
  open,
  onOpenChange,
  drafts,
  onRestore,
  onMove,
  focusComposer,
  onStartDraft,
  onDelete,
}: {
  run: StashRun | null | undefined;
  autoSendBlocked: boolean;
  threadKey: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drafts: readonly PromptStashEntry[];
  onRestore: (entry: PromptStashEntry) => void;
  focusComposer: () => void;
  onMove: ((prompt: string) => boolean) | null;
  onStartDraft: ((entry: PromptStashEntry) => Promise<void>) | null;
  onDelete: (entry: PromptStashEntry) => void;
  mode: ComposerDispatchMode;
  onSend: ((text: string) => Promise<void>) | null;
}) {
  const gt = useGT();
  const storageKey = taskStorageKey(threadKey);
  const autoKey = storageKey + ":auto";
  const [autoSend, setAutoSend] = useLocalStorage(autoKey, false, Schema.Boolean);
  const observedRun = useRef<string | null>(null);
  const [entries] = useLocalStorage(storageKey, [], Tasks);
  const count = entries.length + drafts.length;
  const title = gt({ context: "noun, saved prompts set aside for later" })`Stash`;
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<string | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const moving = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const action = mode === "queue" ? gt`Queue` : mode === "steer" ? gt`Steer` : gt`Send message`;

  function add() {
    const prompt = draft.trim();
    if (!prompt) return;
    const id = randomUUID();
    if (!addThreadTask(threadKey, { id, prompt })) {
      toastManager.add({ type: "error", title: gt`Could not stash this prompt` });
      return;
    }
    toastManager.add({
      id: storageKey,
      type: "success",
      title: gt`Stashed messages: ${{ count: count + 1 }}`,
      timeout: 1800,
      data: { hideCopyButton: true },
    });
    setDraft("");
    field.current?.focus();
  }

  function remove(id: string) {
    if (!removeThreadTask(threadKey, id)) {
      toastManager.add({ type: "warning", title: gt`Stash entry may come back` });
    }
  }

  type Row = PromptStashEntry | (typeof entries)[number];

  function move(entry: Row) {
    moving.current = true;
    if ("attachments" in entry) {
      onRestore(entry);
    } else if (onMove?.(entry.prompt)) {
      remove(entry.id);
      onOpenChange(false);
    } else {
      moving.current = false;
    }
  }

  async function send(entry: Row) {
    if (sending !== null) return;
    setSending(entry.id);
    try {
      if ("attachments" in entry) {
        await onStartDraft?.(entry);
      } else if (onSend) {
        await onSend(entry.prompt);
        remove(entry.id);
      }
    } catch (error) {
      toastManager.add({
        type: "error",
        title: gt`Failed to send message.`,
        description: error instanceof Error ? error.message : String(error),
      });
    }
    setSending(null);
  }

  const advance = useEffectEvent(async (id: string) => {
    if (
      run?.id !== id ||
      run.status !== "completed" ||
      autoSendBlocked ||
      sending !== null ||
      !readLocalStorageValue(autoKey, false, Schema.Boolean)
    )
      return;
    // Old global saves have no destination. Only send entries saved for this conversation.
    const savedDraft = drafts.find((entry) => entry.threadKey === threadKey);
    const next = savedDraft ?? entries[0];
    if (!next || (savedDraft ? !onStartDraft || savedDraft.pendingImageCount : !onSend)) return;
    const key = autoKey + ":handled";
    if (readLocalStorageValue(key, "", Schema.String) === id) return;
    writeLocalStorageValue(key, id, "", Schema.String);
    if (readLocalStorageValue(key, "", Schema.String) === id) await send(next);
  });

  const runId = run?.id;
  const status = run?.status;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- advance only on a live run's completion, never from loaded history or a stash edit
  useEffect(() => {
    if (!autoSend || !runId) {
      observedRun.current = null;
      return;
    }
    if (status === "running") {
      observedRun.current = runId;
      return;
    }
    if (status !== "completed" || observedRun.current !== runId) return;
    observedRun.current = null;
    // The same conversation can be open in a pop-out and another browser tab.
    let cancelled = false;
    const dispatch = () => (cancelled ? undefined : advance(runId));
    if (navigator.locks) {
      void navigator.locks.request(autoKey, { ifAvailable: true }, (lock) =>
        lock ? dispatch() : undefined,
      );
    } else {
      queueMicrotask(dispatch);
    }
    return () => {
      cancelled = true;
    };
  }, [autoKey, autoSend, runId, status]);

  return (
    <div
      ref={anchor}
      data-imsg-stash-anchor=""
      className="pointer-events-none absolute inset-y-0 left-full z-20 ml-2 flex items-end pb-1.75"
    >
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={(visible) => {
          if (!visible && moving.current) {
            moving.current = false;
            focusComposer();
          }
        }}
      >
        <PopoverTrigger
          render={
            <Button
              data-imsg-stash-trigger=""
              variant="ghost"
              size="icon"
              aria-label={gt`Stashed prompts: ${{ count }}. Open stash.`}
            />
          }
        >
          <InboxIcon className="size-4.5" strokeWidth={1.8} aria-hidden />
          {count > 0 && (
            <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-destructive px-1 text-center text-3xs font-semibold leading-4 text-destructive-foreground tabular-nums ring-2 ring-background">
              {count}
            </span>
          )}
        </PopoverTrigger>
        <PopoverPopup
          anchor={anchor}
          data-imsg-stash=""
          side="top"
          align="end"
          sideOffset={10}
          width="xl"
          padding="none"
          initialFocus={field}
          finalFocus={() => !moving.current}
        >
          <div className="flex min-h-[min(16rem,var(--available-height))] max-h-[min(75dvh,var(--available-height))] flex-col">
            <div className="flex shrink-0 items-center gap-2 px-4 pt-3">
              <PopoverTitle>{title}</PopoverTitle>
              <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              <span className="ml-auto text-xs font-medium text-muted-foreground">
                {onSend && mode !== "auto" ? action : null}
              </span>
              {run !== undefined && (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                  {gt`Auto-send`}
                  <Switch size="sm" checked={autoSend} onCheckedChange={setAutoSend} />
                </label>
              )}
              <PopoverClose
                render={
                  <Button size="icon-xs-pill" variant="secondary" aria-label={gt`Close stash`} />
                }
              >
                <XIcon />
              </PopoverClose>
            </div>
            {!count ? (
              <p className="my-auto px-4 py-7 text-center text-sm text-muted-foreground">{gt`Nothing stashed yet.`}</p>
            ) : (
              <ul
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3"
                aria-label={gt`Stashed prompts`}
              >
                {[...drafts, ...entries].map((entry: Row) => {
                  const rich = "attachments" in entry;
                  const snippet =
                    entry.prompt.trim() ||
                    (rich && (entry.files?.[0]?.name || entry.attachments[0]?.name)) ||
                    gt`(empty)`;
                  const canSend = rich ? onStartDraft && !entry.pendingImageCount : onSend;
                  return (
                    <li key={entry.id} className="flex items-center gap-1.5 not-first:mt-3">
                      <SharedTooltipTrigger
                        label={action + " · " + snippet}
                        render={
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm disabled:opacity-60"
                            aria-label={action}
                            disabled={!canSend || sending !== null}
                            onClick={() => void send(entry)}
                          >
                            <span data-imsg-stash-bubble="">
                              <span className="line-clamp-6 whitespace-pre-wrap wrap-anywhere">
                                {snippet}
                              </span>
                            </span>
                            <span
                              data-imsg-stash-send=""
                              className="ml-auto grid size-7 shrink-0 place-items-center rounded-full"
                            >
                              <ArrowUpIcon className="size-4" strokeWidth={2.7} />
                            </span>
                          </button>
                        }
                      />
                      <SharedTooltipTrigger
                        label={gt`Restore prompt`}
                        render={
                          <Button
                            size="icon-sm-pill"
                            variant="secondary"
                            aria-label={gt`Restore stashed prompt: ${{ snippet }}`}
                            disabled={!onMove || sending === entry.id}
                            onClick={() => move(entry)}
                          >
                            <TextCursorInputIcon />
                          </Button>
                        }
                      />
                      <Button
                        size="icon-xs"
                        variant="ghost-muted"
                        aria-label={gt`Delete stashed prompt`}
                        disabled={sending === entry.id}
                        onClick={() => (rich ? onDelete(entry) : remove(entry.id))}
                      >
                        <Trash2Icon />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div data-imsg-stash-field="" className="mx-3 mb-3 flex shrink-0 items-end gap-1 p-1">
              <div className="min-w-0 flex-1">
                <Textarea
                  size="sm"
                  rows={1}
                  ref={field}
                  aria-label={gt`New task`}
                  placeholder={gt`New task`}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      event.stopPropagation();
                      add();
                    }
                  }}
                />
              </div>
              <Button
                size="icon-sm-pill"
                variant="default"
                aria-label={gt`Add`}
                disabled={!draft.trim()}
                onClick={add}
              >
                <PlusIcon strokeWidth={2.6} />
              </Button>
            </div>
          </div>
        </PopoverPopup>
      </Popover>
    </div>
  );
}
