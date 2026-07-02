const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

let lastUsage = null;

const BAR_LABELS = {
  fiveHour: '5h',
  sevenDay: '7d',
  sevenDaySonnet: '7d Fable'
};

// Per-key label override supplied by the API (e.g. the weekly model-scoped
// limit's display_name). Falls back to BAR_LABELS when absent.
function barLabel(key, data) {
  if (key === 'sevenDaySonnet' && data && data.sevenDaySonnetLabel) {
    return `7d ${data.sevenDaySonnetLabel}`;
  }
  return BAR_LABELS[key];
}

function colorClass(pct) {
  if (pct >= 90) return 'bad';
  if (pct >= 70) return 'warn';
  return '';
}

function formatRelative(targetMs) {
  if (!targetMs) return '–';
  let diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / 86400000); diff -= days * 86400000;
  const hours = Math.floor(diff / 3600000); diff -= hours * 3600000;
  const mins = Math.floor(diff / 60000);
  if (days > 0) return `${days}d ${hours}h 후`;
  if (hours > 0) return `${hours}h ${mins}m 후`;
  if (mins > 0) return `${mins}m 후`;
  return '곧';
}

function paintResets(elId, data) {
  const el = document.getElementById(elId);
  const resets = data && data.resets;
  if (!resets) { el.innerHTML = ''; return; }
  const rows = [];
  for (const key of Object.keys(BAR_LABELS)) {
    if (!(key in resets)) continue;
    const ms = resets[key];
    if (!ms) continue;
    rows.push(
      `<div class="label">${barLabel(key, data)} ↻</div>` +
      `<div class="value">${formatRelative(ms)}</div>`
    );
  }
  el.innerHTML = rows.join('');
}

function paintCard(cardId, errId, data) {
  const card = document.getElementById(cardId);
  const errEl = document.getElementById(errId);
  if (!data) {
    errEl.textContent = '데이터 없음';
    return;
  }
  if (data.error) {
    errEl.textContent = data.error;
    $$('.bar', card).forEach((bar) => {
      $('.bar-fill', bar).style.height = '0%';
      $('.bar-fill', bar).className = 'bar-fill';
      $('.bar-pct', bar).textContent = '–';
    });
    return;
  }
  errEl.textContent = '';
  $$('.bar', card).forEach((bar) => {
    const key = bar.dataset.key;
    const v = data[key];
    const fill = $('.bar-fill', bar);
    const label = $('.bar-pct', bar);
    const nameEl = $('.bar-label', bar);
    if (nameEl) nameEl.textContent = barLabel(key, data);
    if (v === null || v === undefined) {
      fill.style.height = '0%';
      fill.className = 'bar-fill';
      label.textContent = '–';
    } else {
      fill.style.height = `${v}%`;
      fill.className = `bar-fill ${colorClass(v)}`.trim();
      label.textContent = `${Math.round(v)}%`;
    }
  });
}

function paint(usage) {
  if (!usage) return;
  lastUsage = usage;
  paintCard('card-claude', 'error-claude', usage.claude);
  paintCard('card-chatgpt', 'error-chatgpt', usage.chatgpt);
  paintResets('resets-claude', usage.claude && !usage.claude.error ? usage.claude : null);
  paintResets('resets-chatgpt', usage.chatgpt && !usage.chatgpt.error ? usage.chatgpt : null);
  const ts = usage.updatedAt ? new Date(usage.updatedAt) : null;
  $('#updated').textContent = ts
    ? ts.toLocaleTimeString('ko-KR', { hour12: false })
    : '–';
}

// Tick relative times every minute without hitting the API.
setInterval(() => {
  if (!lastUsage) return;
  paintResets('resets-claude', lastUsage.claude && !lastUsage.claude.error ? lastUsage.claude : null);
  paintResets('resets-chatgpt', lastUsage.chatgpt && !lastUsage.chatgpt.error ? lastUsage.chatgpt : null);
}, 60_000);

async function refresh() {
  const btn = $('#refresh');
  btn.disabled = true;
  try {
    const usage = await chrome.runtime.sendMessage({ type: 'refresh' });
    paint(usage);
  } finally {
    btn.disabled = false;
  }
}

$('#refresh').addEventListener('click', refresh);

// On open: show cached data immediately, then trigger a fresh fetch.
chrome.runtime.sendMessage({ type: 'get-cached' }, (cached) => {
  if (cached) paint(cached);
  refresh();
});

// Live updates when the alarm fires.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'usage-updated') paint(msg.usage);
});
