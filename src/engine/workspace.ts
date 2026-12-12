import { getAccessToken } from "./auth";
import { auth } from "../store/auth";
import { settings } from "../store/settings";
import { demo, type Demo } from "../store/demo";
import { chartPrefs, type ChartPrefs } from "../store/chartPrefs";
import type { Settings } from "../store/settings";

type WorkspaceSnapshot = {
  version: 1;
  settings: Partial<Settings>;
  demo: Demo;
  chart: ChartPrefs;
};
type WorkspaceResponse = { ok?: boolean; workspace?: WorkspaceSnapshot | null; error?: string };

const SETTINGS_KEYS = [
  "theme", "watch", "alerts", "notifs", "holdings", "plans", "sample", "hideBalance",
  "haptics", "tips", "lessons", "brokerUrl", "lastTip", "autoSignal",
] as const;

function isEligibleLocally() {
  const sub = settings.get().sub;
  return sub?.plan === "plus" && (!sub.expiresAt || sub.expiresAt > Date.now());
}

function buildSnapshot(): WorkspaceSnapshot {
  const current = settings.get();
  const portableSettings: Record<string, unknown> = {};
  for (const key of SETTINGS_KEYS) portableSettings[key] = current[key];
  return { version: 1, settings: portableSettings as Partial<Settings>, demo: demo.get(), chart: chartPrefs.get() };
}

function applySnapshot(snapshot: WorkspaceSnapshot) {
  settings.set(snapshot.settings);
  demo.set(snapshot.demo);
  chartPrefs.set(snapshot.chart);
}

async function authorizedRequest(method: "GET" | "PUT", snapshot?: WorkspaceSnapshot) {
  const token = await getAccessToken();
  return fetch("/api/workspace", {
    method,
    headers: {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/json",
      ...(method === "PUT" ? { "Content-Type": "application/json" } : {}),
    },
    ...(snapshot ? { body: JSON.stringify({ workspace: snapshot }) } : {}),
    cache: "no-store",
  });
}

/** Loads and persists the account workspace, but only after Pro Plus entitlement is confirmed server-side. */
export async function startProPlusWorkspaceSync(): Promise<() => void> {
  const userId = auth.user()?.id;
  if (!userId || !isEligibleLocally()) return () => undefined;

  let response: Response;
  try { response = await authorizedRequest("GET"); }
  catch { return () => undefined; }
  if (response.status === 403 || !response.ok) return () => undefined;

  const result = await response.json().catch(() => null) as WorkspaceResponse | null;
  if (!result?.ok || auth.user()?.id !== userId) return () => undefined;

  if (result.workspace) {
    applySnapshot(result.workspace);
  } else {
    try {
      const saved = await authorizedRequest("PUT", buildSnapshot());
      if (saved.status === 403 || !saved.ok) return () => undefined;
    } catch {
      return () => undefined;
    }
  }

  let disposed = false;
  let revoked = false;
  let timer: number | undefined;
  let saving = false;
  let queued = false;
  let unsubscribers: Array<() => void> = [];

  const stop = () => {
    if (disposed) return;
    disposed = true;
    if (timer !== undefined) window.clearTimeout(timer);
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    unsubscribers = [];
  };

  const schedule = () => {
    if (disposed || revoked || !isEligibleLocally()) return;
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => { timer = undefined; void persist(); }, 700);
  };

  const persist = async () => {
    if (disposed || revoked || !isEligibleLocally() || auth.user()?.id !== userId) return;
    if (saving) { queued = true; return; }
    saving = true;
    try {
      const saved = await authorizedRequest("PUT", buildSnapshot());
      if (saved.status === 403) {
        revoked = true;
        stop();
      } else if (!saved.ok) {
        // A later local change will retry without blocking the trading interface.
      }
    } catch {
      // Keep the local workspace usable during temporary network failures.
    } finally {
      saving = false;
      if (queued && !disposed && !revoked) {
        queued = false;
        schedule();
      }
    }
  };

  unsubscribers = [settings.subscribe(schedule), demo.subscribe(schedule), chartPrefs.subscribe(schedule)];
  return stop;
}
