// AI Usage Monitor - background service worker
// Polls Claude and ChatGPT internal usage endpoints using the browser's
// existing logged-in session cookies (no API key needed).

const ALARM_NAME = 'ai-usage-refresh';
const POLL_MINUTES = 5;
const WIDGET_HOST = 'com.apc25.ai_usage_widget';

// Open the side panel when the toolbar icon is clicked.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => { /* older Chrome — user opens via right-click */ });

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: POLL_MINUTES });
  refreshAll();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: POLL_MINUTES });
  refreshAll();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) refreshAll();
});

// --- Desktop widget (AI-Usage-Widget) --------------------------------------
// Optional native messaging bridge to the taskbar widget. An open port also
// keeps this service worker alive, so widget refresh requests arrive at once.
// If the widget isn't installed the port just disconnects; we retry on the
// next refresh.
let widgetPort = null;

function connectWidget() {
  if (widgetPort) return;
  widgetPort = chrome.runtime.connectNative(WIDGET_HOST);
  widgetPort.onMessage.addListener((msg) => {
    if (msg && msg.type === 'refresh') refreshAll();
  });
  widgetPort.onDisconnect.addListener(() => {
    void chrome.runtime.lastError; // host missing or exited
    widgetPort = null;
  });
  chrome.storage.local.get(['usage'], (r) => { if (r.usage) sendToWidget(r.usage); });
}

function sendToWidget(usage) {
  if (!widgetPort) return;
  try {
    widgetPort.postMessage({ type: 'usage', usage });
  } catch (e) {
    widgetPort = null;
  }
}

connectWidget();

// Manual refresh from the side panel.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'refresh') {
    refreshAll().then((data) => sendResponse(data));
    return true; // async response
  }
  if (msg && msg.type === 'get-cached') {
    chrome.storage.local.get(['usage'], (r) => sendResponse(r.usage || null));
    return true;
  }
});

async function refreshAll() {
  const [claude, chatgpt] = await Promise.all([
    fetchClaude().catch((e) => ({ error: e.message })),
    fetchChatGPT().catch((e) => ({ error: e.message }))
  ]);
  const usage = { claude, chatgpt, updatedAt: Date.now() };
  await chrome.storage.local.set({ usage });
  // Notify any open side panel.
  chrome.runtime.sendMessage({ type: 'usage-updated', usage }).catch(() => {});
  connectWidget();
  sendToWidget(usage);
  return usage;
}

// --- Claude ---------------------------------------------------------------
// Need the organization_id first. claude.ai exposes the list at
// /api/organizations (uses the session cookie automatically).
async function fetchClaude() {
  const orgsRes = await fetch('https://claude.ai/api/organizations', {
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  if (!orgsRes.ok) {
    if (orgsRes.status === 401 || orgsRes.status === 403) {
      return { error: 'claude.ai 로그인이 필요합니다' };
    }
    throw new Error(`organizations HTTP ${orgsRes.status}`);
  }
  const orgs = await orgsRes.json();
  if (!Array.isArray(orgs) || orgs.length === 0) {
    return { error: 'organization을 찾을 수 없습니다' };
  }
  const orgId = orgs[0].uuid || orgs[0].id;
  const usageRes = await fetch(
    `https://claude.ai/api/organizations/${orgId}/usage`,
    { credentials: 'include', headers: { 'Accept': 'application/json' } }
  );
  if (!usageRes.ok) throw new Error(`usage HTTP ${usageRes.status}`);
  const data = await usageRes.json();

  // The weekly model-scoped limit (formerly seven_day_sonnet, now "Fable")
  // moved into the `limits` array. Pick the scoped weekly entry and use the
  // display_name the API returns so the label follows any future rename.
  const scoped = Array.isArray(data.limits)
    ? data.limits.find((l) => l && l.kind === 'weekly_scoped')
    : null;

  return {
    fiveHour: pct(data.five_hour && data.five_hour.utilization),
    sevenDay: pct(data.seven_day && data.seven_day.utilization),
    sevenDaySonnet: pct(scoped && scoped.percent),
    sevenDaySonnetLabel: scoped && scoped.scope && scoped.scope.model
      ? scoped.scope.model.display_name
      : null,
    resets: {
      fiveHour: isoToMs(data.five_hour && data.five_hour.resets_at),
      sevenDay: isoToMs(data.seven_day && data.seven_day.resets_at),
      sevenDaySonnet: isoToMs(scoped && scoped.resets_at)
    }
  };
}

// --- ChatGPT --------------------------------------------------------------
// wham/usage requires Authorization: Bearer <accessToken>. The cookie alone
// returns 401. The token is exposed at /api/auth/session for logged-in users.
async function fetchChatGPT() {
  const sessionRes = await fetch('https://chatgpt.com/api/auth/session', {
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  });
  if (!sessionRes.ok) {
    if (sessionRes.status === 401 || sessionRes.status === 403) {
      return { error: 'chatgpt.com 로그인이 필요합니다' };
    }
    throw new Error(`auth/session HTTP ${sessionRes.status}`);
  }
  const session = await sessionRes.json();
  const token = session && session.accessToken;
  if (!token) return { error: 'chatgpt.com 로그인이 필요합니다' };

  const res = await fetch('https://chatgpt.com/backend-api/wham/usage', {
    credentials: 'include',
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`
    }
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return { error: 'chatgpt.com 로그인이 필요합니다' };
    }
    throw new Error(`wham/usage HTTP ${res.status}`);
  }
  const data = await res.json();
  const rl = data.rate_limit || {};
  const now = Date.now();
  return {
    fiveHour: pct(rl.primary_window && rl.primary_window.used_percent),
    sevenDay: pct(rl.secondary_window && rl.secondary_window.used_percent),
    resets: {
      fiveHour: secondsFromNow(now, rl.primary_window && rl.primary_window.reset_after_seconds),
      sevenDay: secondsFromNow(now, rl.secondary_window && rl.secondary_window.reset_after_seconds)
    }
  };
}

function pct(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return null;
  return Math.max(0, Math.min(100, Number(v)));
}

function isoToMs(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

function secondsFromNow(now, secs) {
  if (secs === null || secs === undefined || Number.isNaN(Number(secs))) return null;
  return now + Number(secs) * 1000;
}
