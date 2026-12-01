// AI Usage Monitor - background service worker
// Polls Claude, ChatGPT, and Gemini internal usage endpoints using the browser's
// existing logged-in session cookies (no API key needed).

const ALARM_NAME = 'ai-usage-refresh';
const POLL_MINUTES = 5;
const WIDGET_HOST = 'com.apc25.ai_usage_widget';

// Personal settings live in config.local.js (git-ignored, optional).
// See config.local.example.js; without it the defaults below apply.
try {
  importScripts('config.local.js');
} catch (e) {
  // no local config
}
const GEMINI_AUTH_USER = Math.max(0, Math.trunc(Number(self.GEMINI_AUTH_USER) || 0));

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
  const [claude, chatgpt, gemini] = await Promise.all([
    fetchClaude().catch((e) => ({ error: e.message })),
    fetchChatGPT().catch((e) => ({ error: e.message })),
    fetchGemini().catch((e) => ({ error: e.message }))
  ]);
  const usage = { claude, chatgpt, gemini, updatedAt: Date.now() };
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

// --- Gemini ---------------------------------------------------------------
// gemini.google.com/usage fetches quota pools via a persisted GraphQL query
// using the browser's existing Google session cookies.
const GEMINI_USAGE_SIGNATURE = '2/dWbCvkVB0X16r9NPnxifeOAAqdCqMf0xeWvau9yPy7g=';
const GEMINI_USAGE_VARIABLES = JSON.stringify({
  g1Request: { entrypoints: ['GEMINI_USAGE_SETTINGS_UPGRADE_BANNER'] },
  workspaceRequest: { recommendationsForSurfaceRequests: [] }
});

async function fetchGemini() {
  const authPrefix = GEMINI_AUTH_USER > 0 ? `/u/${GEMINI_AUTH_USER}` : '';
  const loginError = { error: `gemini.google.com${authPrefix} 로그인이 필요합니다` };
  const url =
    `https://gemini.google.com${authPrefix}/_/BardChatUi/graphql/schemas/GEMINI_WEB_GRAPHQL/executeQuery` +
    `?query_signature=${encodeURIComponent(GEMINI_USAGE_SIGNATURE)}` +
    `&variables=${encodeURIComponent(GEMINI_USAGE_VARIABLES)}`;
  const res = await fetch(url, {
    credentials: 'include',
    redirect: 'manual',
    headers: { 'Accept': 'application/json' }
  });
  if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403) {
    return loginError;
  }
  if (!res.ok) {
    throw new Error(`executeQuery HTTP ${res.status}`);
  }
  const text = await res.text();
  if (text.trimStart().startsWith('<')) {
    return loginError;
  }

  let results;
  try {
    // Strip Google's anti-XSSI prefix )]}' before parsing.
    results = JSON.parse(text.trim().replace(/^\)\]\}'\s*/, ''));
  } catch {
    throw new Error('Gemini 응답 파싱에 실패했습니다');
  }
  const viewerEntry = Array.isArray(results)
    ? results.find((r) => r && r.data && Object.prototype.hasOwnProperty.call(r.data, 'viewer'))
    : null;
  if (!viewerEntry) {
    throw new Error('Gemini 응답 형식이 변경되었습니다');
  }
  if (viewerEntry.data.viewer === null) {
    return loginError;
  }
  const pools = viewerEntry.data.viewer.rpcs &&
    viewerEntry.data.viewer.rpcs.getUsageInfo &&
    viewerEntry.data.viewer.rpcs.getUsageInfo.pools;
  if (!Array.isArray(pools)) {
    throw new Error('Gemini 응답 형식이 변경되었습니다');
  }

  const readPool = (type) => {
    const pool = pools.find((p) => p && p.poolType === type);
    const rawPct = pool && pool.percentageUsed;
    const used = typeof rawPct === 'number' && Number.isFinite(rawPct) && rawPct >= 0
      ? pct(rawPct * 100)
      : null;
    const resetAt = isoToMs(pool && pool.gxu && pool.gxu.windowRefreshesAt);
    return { used, resetAt };
  };

  const fiveHour = readPool('GXU_FIVE_HOURLY');
  const sevenDay = readPool('GXU_WEEKLY');
  if (fiveHour.used === null && sevenDay.used === null) {
    return { error: '사용량 한도 정보를 찾을 수 없습니다' };
  }

  return {
    fiveHour: fiveHour.used,
    sevenDay: sevenDay.used,
    resets: {
      fiveHour: fiveHour.resetAt,
      sevenDay: sevenDay.resetAt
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
