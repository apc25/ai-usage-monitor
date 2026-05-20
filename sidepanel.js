const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function colorClass(pct) {
  if (pct >= 90) return 'bad';
  if (pct >= 70) return 'warn';
  return '';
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
  paintCard('card-claude', 'error-claude', usage.claude);
  paintCard('card-chatgpt', 'error-chatgpt', usage.chatgpt);
  const ts = usage.updatedAt ? new Date(usage.updatedAt) : null;
  $('#updated').textContent = ts
    ? ts.toLocaleTimeString('ko-KR', { hour12: false })
    : '–';
}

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
