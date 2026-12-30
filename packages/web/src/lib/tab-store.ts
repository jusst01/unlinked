import { SessionTabClient } from "@unlinked/core";

export interface StoredTab {
  client: SessionTabClient;
  createdAtMs: number;
}

const store = new Map<string, StoredTab>();

export function saveTabEntry(entry: StoredTab): void {
  // Keep store bounded for server memory hygiene
  if (store.size > 200) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  store.set(entry.client.state.tabId, entry);
}

export function getTabEntry(tabId: string): StoredTab | undefined {
  return store.get(tabId);
}
