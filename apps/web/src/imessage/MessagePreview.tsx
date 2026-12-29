import { useAtomValue } from "@effect/atom-react";
import { EnvironmentSupervisor } from "@t3tools/client-runtime/connection";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { createEnvironmentQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { ThreadSnapshotLoader } from "@t3tools/client-runtime/state/threads";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import { isAttachmentOnlyBootstrapPrompt } from "@t3tools/shared/composerContextReferences";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Semaphore from "effect/Semaphore";
import * as SubscriptionRef from "effect/SubscriptionRef";

import { markdownPlainText } from "../components/chat/timelineMinimapItems";
import { connectionAtomRuntime } from "../connection/runtime";
import { useDelayedStatus } from "../hooks/useDelayedStatus";
import { useTimelineVisibleTurnItems } from "../state/entities";
import type { SidebarThreadSummary } from "../types";

function latestText(items: readonly OrchestrationV2ProjectedTurnItem[]) {
  for (let i = items.length - 1; i >= 0; i--) {
    const { item } = items[i]!;
    if (item.type !== "assistant_message" && item.type !== "user_message") continue;
    if (item.type === "user_message" && item.idleCompaction) continue;
    const text = item.text.slice(0, 384).trim();
    if (!text || isAttachmentOnlyBootstrapPrompt(text)) return item.attachments?.[0]?.name ?? "";
    return markdownPlainText(text, { escapeHtml: item.type === "user_message" });
  }
  return "";
}

// The shell omits message bodies. Read a bounded snapshot for visible cards without
// opening a stream per thread or retaining the projection in the preview cache.
const reads = Semaphore.makeUnsafe(2);
const previewAtom = createEnvironmentQueryAtomFamily(connectionAtomRuntime, {
  label: "imessage:preview",
  staleTimeMs: 300_000,
  execute: Effect.fn("imessage.preview")(function* (input: {
    threadId: ThreadId;
    run: string | null;
    sentAt: string | null;
    completedAt: string | null;
    requestId: string | null;
  }) {
    const supervisor = yield* EnvironmentSupervisor.EnvironmentSupervisor;
    const prepared = yield* SubscriptionRef.get(supervisor.prepared);
    if (Option.isNone(prepared)) return "";
    const loader = yield* ThreadSnapshotLoader;
    const result = yield* loader
      .load(prepared.value, input.threadId, { historyGap: true })
      .pipe(reads.withPermit);
    return result._tag === "present" ? latestText(result.snapshot.projection.visibleTurnItems) : "";
  }),
});

function RestingPreview({ thread }: { thread: SidebarThreadSummary }) {
  const result = useAtomValue(
    previewAtom({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        run: thread.latestRun?.runId ?? null,
        sentAt: thread.latestUserMessageAt,
        completedAt: thread.latestRun?.completedAt ?? null,
        requestId: thread.source.pendingRuntimeRequest?.id ?? null,
      },
    }),
  );
  return AsyncResult.getOrElse(result, () => "");
}

function OpenPreview({ thread }: { thread: SidebarThreadSummary }) {
  const items = useTimelineVisibleTurnItems(scopeThreadRef(thread.environmentId, thread.id));
  return latestText(items);
}

export function MessagePreview({
  thread,
  active,
}: {
  thread: SidebarThreadSummary;
  active: boolean;
}) {
  // Skip cards that only cross the overscan during a fast scroll.
  const ready = useDelayedStatus(thread.id, true, 150);
  if (active) return <OpenPreview thread={thread} />;
  if (thread.source.latestVisibleMessage) return thread.source.latestVisibleMessage.text;
  return ready ? <RestingPreview thread={thread} /> : null;
}
