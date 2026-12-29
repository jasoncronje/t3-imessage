import * as Schema from "effect/Schema";
import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

export const Tasks = Schema.Array(Schema.Struct({ id: Schema.String, prompt: Schema.String }));
export const taskStorageKey = (threadKey: string) => `t3code:thread-stash:v1:${threadKey}`;

export function addThreadTask(threadKey: string, task: (typeof Tasks.Type)[number]) {
  const key = taskStorageKey(threadKey);
  writeLocalStorageValue(key, (current) => [task, ...current], [], Tasks);
  return readLocalStorageValue(key, [], Tasks).some((entry) => entry.id === task.id);
}

export function removeThreadTask(threadKey: string, id: string) {
  const key = taskStorageKey(threadKey);
  writeLocalStorageValue(key, (current) => current.filter((entry) => entry.id !== id), [], Tasks);
  return !readLocalStorageValue(key, [], Tasks).some((entry) => entry.id === id);
}
