// Field reports survive bad connectivity: drafts autosave, and submissions made
// while offline are queued with their client_report_id (the idempotency key)
// and their original observation time, then flushed when the browser is back online.

import { api } from "@/lib/api";
import type { NewReport } from "@/types/api";

const DRAFT_KEY = "crestops.report.draft";
const QUEUE_KEY = "crestops.report.queue";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode */
  }
}

export const drafts = {
  load: () => read<Partial<NewReport> | null>(DRAFT_KEY, null),
  save: (d: Partial<NewReport>) => write(DRAFT_KEY, d),
  clear: () => write(DRAFT_KEY, null),
};

export const queue = {
  list: () => read<NewReport[]>(QUEUE_KEY, []),
  add: (r: NewReport) => write(QUEUE_KEY, [...queue.list().filter((q) => q.client_report_id !== r.client_report_id), r]),
  async flush() {
    const pending = queue.list();
    for (const r of pending) {
      try {
        await api().createReport(r);
        write(QUEUE_KEY, queue.list().filter((q) => q.client_report_id !== r.client_report_id));
      } catch (err) {
        // A 4xx will never succeed on retry (e.g. asset removed) — drop it; otherwise still offline.
        const status = (err as { status?: number }).status;
        if (status && status >= 400 && status < 500) {
          write(QUEUE_KEY, queue.list().filter((q) => q.client_report_id !== r.client_report_id));
          continue;
        }
        break; // keep order, retry on next reconnect
      }
    }
    return pending.length;
  },
};
