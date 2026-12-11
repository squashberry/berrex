import { useSyncExternalStore } from 'react';

const API = 'https://berrex-data.squashberrypay.workers.dev';

export type LiveNewsItem = {
  id: string;
  title: string;
  source: string;
  publishedAt: number;
  currency: string;
  impact: 'High' | 'Medium' | 'Low';
  url: string;
  text: string;
};
export type LiveCalendarEvent = {
  id: string;
  title: string;
  ccy: string;
  impact: 'High' | 'Medium' | 'Low';
  ts: number;
  forecast?: string;
  previous?: string;
  actual?: string;
};
export type LiveContentState = {
  news: LiveNewsItem[];
  events: LiveCalendarEvent[];
  newsStatus: 'loading' | 'live' | 'error';
  calendarStatus: 'loading' | 'live' | 'error';
  newsError?: string;
  calendarError?: string;
  newsUpdatedAt: number;
  calendarUpdatedAt: number;
};
const empty: LiveContentState = {
  news: [], events: [], newsStatus: 'loading', calendarStatus: 'loading',
  newsUpdatedAt: 0, calendarUpdatedAt: 0,
};
let state = empty;
const listeners = new Set<() => void>();
let started = false;
const NEWS_REFRESH_MS = 2 * 60 * 60 * 1000;       // Every 2 hours
const CALENDAR_REFRESH_MS = 24 * 60 * 60 * 1000;   // Once daily
const NEWS_RETRY_MS = 15 * 60 * 1000;
const CALENDAR_RETRY_MS = 60 * 60 * 1000;
let newsNextRefreshAt = 0;
let calendarNextRefreshAt = 0;
let newsInFlight: Promise<void> | null = null;
let calendarInFlight: Promise<void> | null = null;

function emit() { listeners.forEach(listener => listener()); }
async function readJson(path: string) {
  const response = await fetch(API + path, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body?.error || `Request failed with HTTP ${response.status}`);
  return body;
}
function impact(value: unknown): 'High' | 'Medium' | 'Low' {
  const text = String(value || '').toLowerCase();
  return text.includes('high') ? 'High' : text.includes('low') || text.includes('holiday') ? 'Low' : 'Medium';
}
function numberTime(value: unknown, fallback?: unknown): number {
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
  const parsed = Date.parse(String(fallback || ''));
  return Number.isFinite(parsed) ? parsed : Date.now();
}

async function refreshNews(force = false): Promise<void> {
  if (newsInFlight) return newsInFlight;
  const now = Date.now();
  if (!force && now < newsNextRefreshAt) return;
  newsNextRefreshAt = now + NEWS_REFRESH_MS;
  const task = (async () => {
    try {
      const body = await readJson('/news');
      const rows = Array.isArray(body) ? body : body.items;
      if (!Array.isArray(rows)) throw new Error('The news provider returned an invalid response.');
      const news = rows.map((row: any, index: number): LiveNewsItem => ({
        id: String(row.id || row.url || `news-${index}`),
        title: String(row.title || 'Market update'),
        source: String(row.source || 'ForexLive'),
        publishedAt: numberTime(row.publishedAt, row.publishedDate || row.time),
        currency: String(row.currency || row.currencies || 'FX'),
        impact: impact(row.impact),
        url: String(row.url || ''),
        text: String(row.text || row.description || ''),
      })).filter((item: LiveNewsItem) => item.title && /^https?:\/\//i.test(item.url));
      state = { ...state, news, newsStatus: 'live', newsUpdatedAt: Number(body.asOf) || Date.now(), newsError: undefined };
    } catch (error) {
      newsNextRefreshAt = Date.now() + NEWS_RETRY_MS;
      state = { ...state, newsStatus: state.news.length ? 'live' : 'error', newsError: error instanceof Error ? error.message : 'News feed unavailable.' };
    }
    emit();
  })();
  newsInFlight = task;
  try { await task; } finally { if (newsInFlight === task) newsInFlight = null; }
}
async function refreshCalendar(force = false): Promise<void> {
  if (calendarInFlight) return calendarInFlight;
  const now = Date.now();
  if (!force && now < calendarNextRefreshAt) return;
  calendarNextRefreshAt = now + CALENDAR_REFRESH_MS;
  const task = (async () => {
    try {
      const body = await readJson('/calendar');
      const rows = Array.isArray(body) ? body : body.events;
      if (!Array.isArray(rows)) throw new Error('The calendar provider returned an invalid response.');
      const events = rows.map((row: any, index: number): LiveCalendarEvent => ({
        id: String(row.id || row.ts || row.time || `event-${index}`),
        title: String(row.title || row.event || 'Economic event'),
        ccy: String(row.currency || row.ccy || ''),
        impact: impact(row.impact),
        ts: numberTime(row.ts ?? row.timestamp, row.time || row.date),
        forecast: row.forecast == null ? undefined : String(row.forecast),
        previous: row.previous == null ? undefined : String(row.previous),
        actual: row.actual == null ? undefined : String(row.actual),
      })).filter((event: LiveCalendarEvent) => event.title && Number.isFinite(event.ts)).sort((a: LiveCalendarEvent, b: LiveCalendarEvent) => a.ts - b.ts);
      state = { ...state, events, calendarStatus: 'live', calendarUpdatedAt: Number(body.asOf) || Date.now(), calendarError: undefined };
    } catch (error) {
      calendarNextRefreshAt = Date.now() + CALENDAR_RETRY_MS;
      state = { ...state, calendarStatus: state.events.length ? 'live' : 'error', calendarError: error instanceof Error ? error.message : 'Economic calendar unavailable.' };
    }
    emit();
  })();
  calendarInFlight = task;
  try { await task; } finally { if (calendarInFlight === task) calendarInFlight = null; }
}
export async function refreshLiveContent(force = false) {
  await Promise.all([refreshNews(force), refreshCalendar(force)]);
}
function refreshDueLiveContent() {
  if (document.hidden) return;
  void refreshLiveContent(false);
}
export const liveContent = {
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  get: () => state,
  refresh: refreshLiveContent,
};
export function useLiveData() { return useSyncExternalStore(liveContent.subscribe, liveContent.get); }

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  void refreshLiveContent(true);
  // Check the due times locally; provider requests only run when their interval has elapsed.
  window.setInterval(refreshDueLiveContent, 60000);
  // Returning to the app only refreshes feeds that are actually due.
  document.addEventListener('visibilitychange', refreshDueLiveContent);
}
start();
