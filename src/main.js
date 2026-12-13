/**
 * Daily Greetings: main module.
 *
 * Data lives in Firestore behind sign-in:
 *   contactBook/part-NNN   the contact list, split into parts of PART_SIZE
 *   rotation/state         { sentPhones: [...] }  primary numbers already greeted
 *                          { businessPhones: [...] }  contacts messaged from WhatsApp Business
 *
 * All text from contacts is written with textContent, never innerHTML.
 */
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, orderBy, query,
  serverTimestamp, setDoc, writeBatch,
} from 'firebase/firestore';
import { auth, db, projectId } from './firebase.js';
import { greetingFor, themeNameFor, timeOfDay } from './messages.js';
import { APPS, canChooseApp, statusLink, waLink } from './whatsapp.js';
import { PERSONAL_END, STATUS_LIMIT, STREAMS, statusFor } from './status.js';
import { diffContacts, readContactsFile } from './importer.js';
import { registerServiceWorker, setupInstall } from './pwa.js';

// ---------------------------------------------------------------- Config
const DEFAULT_VISIBLE = 20;
const LOAD_MORE_OPTIONS = [10, 20, 50, 100];
const PART_SIZE = 800; // contacts per Firestore document, well under the 1 MB limit
const THEME_KEY = 'dg-theme';
const STATE_REF = doc(db, 'rotation', 'state');
const BOOK = collection(db, 'contactBook');

// Older versions kept a copy of the contact list in this browser. Remove it.
function purgeLegacyDeviceCache() {
  try { indexedDB.deleteDatabase(`firestore/[DEFAULT]/${projectId}/main`); } catch (e) { /* ignore */ }
}
purgeLegacyDeviceCache();

// ----------------------------------------------------------------- State
let contacts = [];
let sentSet = new Set();
let businessSet = new Set(); // primary numbers messaged from WhatsApp Business
let labelCounts = [];
let loadError = null;
let loaded = false;

const selectedLabels = new Set();
let searchQuery = '';
let viewMode = 'pending'; // 'pending' | 'sent' | 'all'
let visibleCount = DEFAULT_VISIBLE;
let firstRender = true;
let renderedDay = '';
let renderedTime = '';
let pendingImport = null;
let startAction = null;

const dirty = new Map(); // phone -> desired sent state, not yet saved
const edits = new Map(); // phone -> message the user edited, kept across re-renders

const params = new URLSearchParams(location.search);
if (['pending', 'sent', 'all'].includes(params.get('view'))) viewMode = params.get('view');
if (params.get('action') === 'import') startAction = 'import';

// -------------------------------------------------------------- Elements
const $ = (id) => document.getElementById(id);
const el = {
  login: $('login'), loginForm: $('loginForm'), loginEmail: $('loginEmail'),
  loginPassword: $('loginPassword'), loginError: $('loginError'), loginSubmit: $('loginSubmit'),
  togglePassword: $('togglePassword'), authOffline: $('authOffline'),
  app: $('app'), topbar: $('topbar'), offline: $('offline'),
  list: $('list'), search: $('searchInput'), labelFilters: $('labelFilters'), tabs: $('viewTabs'),
  sky: $('sky'), skyBody: $('skyBody'),
  todayGreeting: $('todayGreeting'), todayDay: $('todayDay'), todayTheme: $('todayTheme'),
  progressBar: $('progressBar'), progressFill: $('progressFill'),
  progressSent: $('progressSent'), progressPending: $('progressPending'),
  savebar: $('savebar'), savebarText: $('savebarText'), saveBtn: $('saveBtn'), discardBtn: $('discardBtn'),
  toasts: $('toasts'), toTop: $('toTop'),
  statusBtn: $('statusBtn'), statusDialog: $('statusDialog'), statusClose: $('statusClose'),
  statusStreams: $('statusStreams'), statusApp: $('statusApp'), statusPrev: $('statusPrev'), statusNext: $('statusNext'),
  statusDate: $('statusDate'), statusDateNote: $('statusDateNote'), statusText: $('statusText'), statusCount: $('statusCount'),
  statusHint: $('statusHint'), statusAnother: $('statusAnother'), statusCopy: $('statusCopy'), statusSend: $('statusSend'),
  themeBtn: $('themeBtn'), signOutBtn: $('signOutBtn'), importBtn: $('importBtn'), resetBtn: $('resetSentBtn'),
  importDialog: $('importDialog'), importFile: $('importFile'), importPreview: $('importPreview'),
  importError: $('importError'), importConfirm: $('importConfirm'), importCancel: $('importCancel'),
  statAdded: $('statAdded'), statKept: $('statKept'), statRemoved: $('statRemoved'),
  confirmDialog: $('confirmDialog'), confirmCancel: $('confirmCancel'), confirmReset: $('confirmReset'),
  updateBar: $('updateBar'), updateBtn: $('updateBtn'),
  installCard: $('installCard'), installText: $('installText'), iosSteps: $('iosSteps'),
  installBtn: $('installBtn'), installDismiss: $('installDismiss'),
};

// --------------------------------------------------------------- Helpers
const SVG_NS = 'http://www.w3.org/2000/svg';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  children.flat().forEach((c) => { if (c) node.append(c); });
  return node;
}

function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function toast(message, kind = 'info', ms = 3600) {
  const node = h('div', { class: `toast toast--${kind}`, text: message });
  el.toasts.append(node);
  setTimeout(() => node.remove(), ms);
}

function describeError(err) {
  const code = err && err.code ? err.code : '';
  if (code === 'permission-denied') {
    return 'The database refused access. Check that your user ID is in the published rules (docs/FIREBASE_SETUP.md), then try again.';
  }
  if (code === 'unavailable' || code === 'network-request-failed') {
    return 'Could not reach the database. Check your connection and try again.';
  }
  if (code === 'resource-exhausted') {
    return 'The free daily database limit has been reached. It resets within 24 hours.';
  }
  return 'Something went wrong. Try again in a moment.';
}

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// ------------------------------------------------------------------ Data
async function loadState() {
  const snap = await getDoc(STATE_REF);
  const data = snap.exists() ? snap.data() : {};
  const sent = new Set(data.sentPhones || []);
  (data.ignoredPhones || []).forEach((p) => sent.add(p)); // older "ignored" status counts as sent
  return { sent, business: new Set(data.businessPhones || []) };
}

// The database rules require sentPhones to be a list, so this write also touches it.
// Removing a value that is never there leaves the list as it is (or creates it empty).
async function writeApp(phone, app) {
  await setDoc(STATE_REF, {
    sentPhones: arrayRemove('-'),
    businessPhones: app === 'business' ? arrayUnion(phone) : arrayRemove(phone),
  }, { merge: true });
}

async function loadContacts() {
  const snap = await getDocs(query(BOOK, orderBy('index')));
  return snap.docs.flatMap((d) => d.data().list || []);
}

async function writeSent(add, remove) {
  if (add.length) await setDoc(STATE_REF, { sentPhones: arrayUnion(...add) }, { merge: true });
  if (remove.length) await setDoc(STATE_REF, { sentPhones: arrayRemove(...remove) }, { merge: true });
}

async function saveContacts(list) {
  const parts = [];
  for (let i = 0; i < list.length; i += PART_SIZE) parts.push(list.slice(i, i + PART_SIZE));
  const keep = new Set();
  const batch = writeBatch(db);
  parts.forEach((part, i) => {
    const id = `part-${String(i + 1).padStart(3, '0')}`;
    keep.add(id);
    batch.set(doc(BOOK, id), { index: i, list: part, updatedAt: serverTimestamp() });
  });
  const existing = await getDocs(BOOK);
  existing.docs.forEach((d) => { if (!keep.has(d.id)) batch.delete(d.ref); });
  await batch.commit();
}

function buildLabelCounts() {
  const counts = new Map();
  contacts.forEach((c) => (c.labels || []).forEach((l) => counts.set(l, (counts.get(l) || 0) + 1)));
  labelCounts = [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

async function loadAll() {
  loadError = null;
  loaded = false;
  renderList();
  try {
    const [list, state] = await Promise.all([loadContacts(), loadState()]);
    contacts = list;
    sentSet = state.sent;
    businessSet = state.business;
    buildLabelCounts();
    loaded = true;
  } catch (err) {
    loadError = describeError(err);
  }
  renderAll();
  if (startAction === 'import' && loaded) { startAction = null; openImport(); }
}

// ------------------------------------------------------------- Filtering
function matches(contact) {
  if (selectedLabels.size && !(contact.labels || []).some((l) => selectedLabels.has(l))) return false;
  if (searchQuery && !contact.name.toLowerCase().includes(searchQuery)) return false;
  return true;
}

function viewList() {
  return contacts.filter((c) => {
    const sent = sentSet.has(c.phone);
    if (viewMode === 'pending' && sent) return false;
    if (viewMode === 'sent' && !sent) return false;
    return matches(c);
  });
}

// ------------------------------------------------------------------- Sky
/** Where the sun or moon sits for a given time, and which colour band the sky is in. */
function skyFor(now) {
  const t = now.getHours() + now.getMinutes() / 60;
  let band = 'night';
  if (t >= 5 && t < 7.5) band = 'dawn';
  else if (t >= 7.5 && t < 12) band = 'morning';
  else if (t >= 12 && t < 17) band = 'afternoon';
  else if (t >= 17 && t < 19.5) band = 'dusk';

  const isDay = t >= 5.5 && t < 19;
  const f = isDay ? (t - 5.5) / 13.5 : (((t - 19 + 24) % 24) / 10.5);
  const x = 10 + f * 80;                              // percent across
  const y = 74 - Math.sin(Math.PI * Math.min(Math.max(f, 0), 1)) * 56; // percent down
  return { band, body: isDay ? 'sun' : 'moon', x, y };
}

function greetingWord(band) {
  if (band === 'dawn' || band === 'morning') return 'Good morning';
  if (band === 'afternoon') return 'Good afternoon';
  return 'Good evening';
}

function renderSky(now) {
  const s = skyFor(now);
  el.sky.dataset.band = s.band;
  el.sky.dataset.body = s.body;
  el.skyBody.style.left = `${s.x.toFixed(1)}%`;
  el.skyBody.style.top = `${s.y.toFixed(1)}%`;
  el.todayGreeting.textContent = greetingWord(s.band);
}

// ------------------------------------------------------------- Rendering
function renderAll() {
  renderToday();
  renderProgress();
  renderLabelFilters();
  renderTabs();
  renderList();
  renderSavebar();
}

function renderToday() {
  const now = new Date();
  renderedDay = dayKey(now);
  renderedTime = timeOfDay(now);
  renderSky(now);
  el.todayDay.textContent = now.toLocaleDateString(undefined, { weekday: 'long' });
  el.todayTheme.replaceChildren(
    'Theme today: ',
    h('strong', { text: themeNameFor(now) }),
    ` · ${now.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`,
  );
}

function renderProgress() {
  const total = contacts.length;
  const sent = contacts.filter((c) => sentSet.has(c.phone)).length;
  const pct = total ? Math.round((sent / total) * 100) : 0;
  el.progressFill.style.setProperty('--p', `${pct}%`);
  el.progressBar.setAttribute('aria-valuenow', String(pct));
  el.progressSent.textContent = `${sent} sent`;
  el.progressPending.textContent = `${total - sent} pending of ${total}`;
}

function renderTabs() {
  const pool = contacts.filter(matches);
  const sent = pool.filter((c) => sentSet.has(c.phone)).length;
  const tabs = [
    ['pending', 'Pending', pool.length - sent],
    ['sent', 'Sent', sent],
    ['all', 'All', pool.length],
  ];
  el.tabs.replaceChildren(...tabs.map(([key, label, count]) => h('button', {
    type: 'button',
    'aria-pressed': String(viewMode === key),
    text: `${label} ${count}`,
    onclick: () => { viewMode = key; visibleCount = DEFAULT_VISIBLE; renderTabs(); renderList(); },
  })));
}

/**
 * Group filter. A button opens a picker where groups are tapped on and off as chips. Nothing
 * behind the picker changes until "Show" is tapped, so the picker never jumps while choosing.
 * The groups in use appear under the button as chips that can be removed with one tap.
 */
function applyLabelFilter(next) {
  selectedLabels.clear();
  next.forEach((l) => selectedLabels.add(l));
  visibleCount = DEFAULT_VISIBLE;
  renderLabelFilters(); renderTabs(); renderList();
}

function renderLabelFilters() {
  const count = selectedLabels.size;
  const opener = h('button', {
    type: 'button', class: 'picker-btn', 'aria-haspopup': 'dialog', onclick: openGroups,
  },
  h('span', { text: 'Filter by group' }),
  count ? h('span', { class: 'dropdown__count', text: String(count) }) : null,
  icon('chevron'));

  const active = count
    ? h('ul', { class: 'chips chips--active', 'aria-label': 'Groups in use' },
      [...selectedLabels].map((label) => h('li', {},
        h('button', {
          type: 'button', class: 'chip chip--remove', 'aria-label': `Remove ${label} filter`,
          onclick: () => {
            const next = new Set(selectedLabels);
            next.delete(label);
            applyLabelFilter(next);
          },
        }, h('span', { text: label }), h('span', { 'aria-hidden': 'true', text: '✕' }))))) 
    : null;

  el.labelFilters.replaceChildren(...[opener, active].filter(Boolean));
}

function openGroups() {
  const draft = new Set(selectedLabels);

  const dialog = h('dialog', { class: 'dialog dialog--sheet', 'aria-labelledby': 'groupsTitle' });
  const search = h('input', {
    class: 'input', type: 'search', placeholder: 'Find a group', autocomplete: 'off',
    'aria-label': 'Find a group', enterkeyhint: 'search',
  });
  const empty = h('p', { class: 'dropdown__empty', text: 'No group matches that.', hidden: true });
  const clear = h('button', { type: 'button', class: 'btn btn--ghost', text: 'Clear' });
  const close = h('button', { type: 'button', class: 'icon-btn sheet__close', 'aria-label': 'Close', text: '✕' });
  const apply = h('button', { type: 'button', class: 'btn' });

  const items = labelCounts.map(({ label, count }) => {
    const tag = h('button', {
      type: 'button', class: 'group-row', 'aria-pressed': String(draft.has(label)), 'data-label': label.toLowerCase(),
    },
    h('span', { class: 'group-row__name', text: label }),
    h('span', { class: 'group-row__count', text: `${count} contact${count === 1 ? '' : 's'}` }),
    h('span', { class: 'group-row__check', 'aria-hidden': 'true' }));
    tag.addEventListener('click', () => {
      if (draft.has(label)) draft.delete(label); else draft.add(label);
      tag.setAttribute('aria-pressed', String(draft.has(label)));
      sync();
    });
    return tag;
  });

  const list = h('div', { class: 'sheet__list', role: 'group', 'aria-label': 'Groups' }, items);

  function sync() {
    const n = draft.size
      ? contacts.filter((c) => (c.labels || []).some((l) => draft.has(l))).length
      : contacts.length;
    apply.textContent = draft.size ? `Show ${n} contact${n === 1 ? '' : 's'}` : 'Show all contacts';
    clear.disabled = draft.size === 0;
  }

  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    items.forEach((tag) => {
      const hide = q !== '' && !tag.dataset.label.includes(q);
      tag.hidden = hide;
      if (!hide) shown += 1;
    });
    empty.hidden = shown > 0;
  });

  clear.addEventListener('click', () => {
    draft.clear();
    items.forEach((tag) => tag.setAttribute('aria-pressed', 'false'));
    sync();
  });
  close.addEventListener('click', () => dialog.close());
  apply.addEventListener('click', () => { applyLabelFilter(draft); dialog.close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());

  dialog.append(h('div', { class: 'dialog__body' },
    h('div', { class: 'sheet__head' },
      h('h2', { class: 'dialog__title', id: 'groupsTitle', text: 'Choose groups' }), close),
    labelCounts.length
      ? h('p', { class: 'dialog__text', text: 'Tap groups to select them. You can pick more than one.' })
      : h('p', { class: 'dropdown__empty', text: 'No groups found in your contacts.' }),
    labelCounts.length ? search : null,
    labelCounts.length ? list : null,
    empty,
    h('div', { class: 'dialog__actions' }, clear, apply)));

  document.body.append(dialog);
  sync();
  dialog.showModal();
}

function skeleton() {
  return h('div', { class: 'skeleton', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
}

function stateBlock(title, text, action) {
  return h('div', { class: `state${action && action.error ? ' state--error' : ''}` },
    h('h3', { class: 'state__title', text: title }),
    h('p', { class: 'state__text', text }),
    action ? h('button', { type: 'button', class: 'btn', text: action.label, onclick: action.run }) : null);
}

function autosize(textarea) {
  if (!textarea.offsetParent) return; // hidden: sized when it is opened
  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight + 2}px`;
}

async function copyText(text, done = 'Message copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(done, 'success', 2400);
  } catch (e) {
    toast('Could not copy. Open Preview, then press and hold the message to select and copy it.', 'error', 5000);
  }
}

// ------------------------------------------------------ WhatsApp status
// Statuses cannot be posted by an app, so this opens WhatsApp (or WhatsApp Business)
// with today's text ready and you tap "My status" there.
const status = { stream: 'personal', date: new Date(), variant: 0, built: false };
const statusEdits = new Map();
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDay = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const statusKey = () => `${status.stream}|${dayKey(status.date)}|${status.variant}`;
const currentStatus = () => statusEdits.get(statusKey()) ?? statusFor(status.stream, status.date, status.variant);

function openStatus() {
  try {
    const saved = localStorage.getItem('dg-status-stream');
    if (STREAMS[saved]) status.stream = saved;
  } catch (e) { /* storage unavailable */ }
  status.date = startOfDay(new Date());
  status.variant = 0;
  if (!status.built) {
    status.built = true;
    Object.entries(STREAMS).forEach(([key, { label }]) => el.statusStreams.append(h('button', {
      type: 'button', 'data-stream': key, text: label,
      onclick: () => {
        status.stream = key;
        status.variant = 0;
        try { localStorage.setItem('dg-status-stream', key); } catch (e) { /* storage unavailable */ }
        renderStatus();
      },
    })));
  }
  renderStatus();
  el.statusDialog.showModal();
}

function renderStatus() {
  const { stream, date } = status;
  const { appName, app } = STREAMS[stream];
  const today = startOfDay(new Date());
  const days = Math.round((date - today) / 86400000);
  const text = currentStatus();

  el.statusStreams.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stream === stream)));
  el.statusApp.textContent = `Post from ${appName}.`;
  el.statusDate.textContent = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  el.statusDateNote.textContent = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  el.statusPrev.disabled = days <= 0;
  el.statusNext.disabled = stream === 'personal' && date >= PERSONAL_END;
  el.statusText.value = text;
  updateStatusLink(app);

  const android = canChooseApp();
  el.statusHint.textContent = android
    ? `Tap the green button. ${appName} opens with the text ready: choose My status, then Send.`
    : 'Tap the green button and choose WhatsApp or WhatsApp Business from the share menu, then My status.';
}

function updateStatusLink(app = STREAMS[status.stream].app) {
  const text = el.statusText.value;
  el.statusCount.textContent = `${text.length} / ${STATUS_LIMIT}`;
  el.statusCount.classList.toggle('is-over', text.length > STATUS_LIMIT);
  const link = statusLink(text, app);
  if (link) el.statusSend.setAttribute('href', link); else el.statusSend.removeAttribute('href');
  el.statusSend.replaceChildren(icon('send'), document.createTextNode(canChooseApp() ? `Open ${STREAMS[status.stream].appName}` : 'Share status'));
}

el.statusText.addEventListener('input', () => {
  statusEdits.set(statusKey(), el.statusText.value);
  updateStatusLink();
});
el.statusPrev.addEventListener('click', () => { status.date = addDay(status.date, -1); status.variant = 0; renderStatus(); });
el.statusNext.addEventListener('click', () => { status.date = addDay(status.date, 1); status.variant = 0; renderStatus(); });
el.statusAnother.addEventListener('click', () => { status.variant += 1; statusEdits.delete(statusKey()); renderStatus(); });
el.statusCopy.addEventListener('click', () => copyText(el.statusText.value, 'Status copied'));
el.statusSend.addEventListener('click', async (e) => {
  const text = el.statusText.value;
  if (text.length > STATUS_LIMIT) {
    e.preventDefault();
    toast(`WhatsApp allows ${STATUS_LIMIT} characters in a status. Shorten it first.`, 'error', 5000);
    return;
  }
  if (el.statusSend.hasAttribute('href')) return; // Android opens the app itself
  e.preventDefault();
  try {
    if (navigator.share) await navigator.share({ text });
    else await copyText(text, 'Status copied. Open WhatsApp, tap Status and paste it.');
  } catch (err) {
    if (!err || err.name !== 'AbortError') copyText(text, 'Status copied. Open WhatsApp, tap Status and paste it.');
  }
});

function renderCard(contact, now, index) {
  const wasSent = sentSet.has(contact.phone);
  const checked = dirty.has(contact.phone) ? dirty.get(contact.phone) : wasSent;
  const message = edits.get(contact.phone) ?? greetingFor(contact, now);

  const card = h('article', { class: `card${checked ? ' is-sent' : ''}${firstRender && index < 6 ? ' enter' : ''}` });
  if (firstRender && index < 6) card.style.setProperty('--i', String(index + 3));

  const toggle = h('input', { type: 'checkbox', class: 'switch__input' });
  toggle.checked = checked;

  // The message is written for every card but stays folded away. You can send
  // without reading it, or open Preview to read and edit it first.
  const bubbleId = `msg-${contact.phone}`;
  const textarea = h('textarea', { class: 'bubble__text', rows: '3', 'aria-label': `Message for ${contact.name}`, spellcheck: 'true' });
  textarea.value = message;
  const bubble = h('div', { class: 'bubble', id: bubbleId, hidden: true }, textarea);

  let app = businessSet.has(contact.phone) ? 'business' : 'regular';
  // Intent links (Android) open the app directly, so they must not open a new tab.
  const target = canChooseApp() ? undefined : '_blank';

  const sendLabel = h('span');
  const send = h('a', { class: 'btn btn--send', target, rel: 'noopener noreferrer' }, icon('send'), sendLabel);

  const appButtons = Object.entries(APPS).map(([key, { label }]) => h('button', {
    type: 'button', 'data-app': key, text: label, onclick: () => chooseApp(key),
  }));
  const appToggle = h('div', {
    class: 'segmented segmented--app', role: 'group', 'aria-label': `Send to ${contact.name} from`,
  }, appButtons);

  const preview = h('button', {
    type: 'button', class: 'icon-btn icon-btn--outline', 'aria-expanded': 'false', 'aria-controls': bubbleId,
    'aria-label': `Preview or edit message for ${contact.name}`, title: 'Preview or edit message',
  }, icon('eye'));
  preview.addEventListener('click', () => {
    const open = bubble.hidden;
    bubble.hidden = !open;
    preview.setAttribute('aria-expanded', String(open));
    if (open) { autosize(textarea); textarea.focus({ preventScroll: true }); }
  });

  const copy = h('button', {
    type: 'button', class: 'icon-btn icon-btn--outline', 'aria-label': `Copy message for ${contact.name}`, title: 'Copy message',
    onclick: () => copyText(textarea.value),
  }, icon('copy'));

  const altNumbers = (contact.phones || []).filter((p) => p !== contact.phone);
  const altLinks = altNumbers.map((p) => h('a', {
    target, rel: 'noopener noreferrer', 'data-phone': p, text: `+${p}`,
  }));

  const syncLinks = () => {
    send.href = waLink(contact.phone, textarea.value, app);
    altLinks.forEach((a) => { a.href = waLink(a.dataset.phone, textarea.value, app); });
  };

  const syncApp = () => {
    sendLabel.textContent = app === 'business' ? 'Send on WA Business' : 'Send on WhatsApp';
    appButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.app === app)));
    syncLinks();
  };

  const setApp = (next) => {
    app = next;
    if (next === 'business') businessSet.add(contact.phone); else businessSet.delete(contact.phone);
    syncApp();
  };

  // The choice is remembered for this contact straight away.
  async function chooseApp(next) {
    if (next === app) return;
    const previous = app;
    setApp(next);
    try {
      await writeApp(contact.phone, next);
    } catch (err) {
      if (app === next) setApp(previous);
      toast('Could not save that choice. Check your connection and try again.', 'error', 5000);
    }
  }
  syncApp();
  textarea.addEventListener('input', () => {
    edits.set(contact.phone, textarea.value);
    syncLinks();
    autosize(textarea);
  });

  toggle.addEventListener('change', () => {
    card.classList.toggle('is-sent', toggle.checked);
    if (toggle.checked === sentSet.has(contact.phone)) dirty.delete(contact.phone);
    else dirty.set(contact.phone, toggle.checked);
    renderSavebar();
  });

  // Tapping a send link marks the contact as sent straight away. The browser
  // cannot tell whether the chat opened or the number is on WhatsApp, so it
  // always marks. Untick Sent and save to undo.
  const markSent = async () => {
    toggle.checked = true;
    card.classList.add('is-sent');
    if (sentSet.has(contact.phone)) return;
    dirty.delete(contact.phone);
    sentSet.add(contact.phone);
    renderProgress(); renderTabs(); renderSavebar();
    try {
      await writeSent([contact.phone], []);
    } catch (err) {
      sentSet.delete(contact.phone);
      dirty.set(contact.phone, true);
      renderProgress(); renderTabs(); renderSavebar();
      toast('Could not save that one. It is still ticked, so tap Save changes to retry.', 'error', 5000);
    }
  };
  send.addEventListener('click', markSent);
  altLinks.forEach((a) => a.addEventListener('click', markSent));

  const labels = (contact.labels || []).length
    ? h('ul', { class: 'chips', 'aria-label': 'Labels' }, contact.labels.map((l) => h('li', { class: 'chip', text: l })))
    : null;

  card.append(
    h('div', { class: 'card__head' },
      h('div', { class: 'card__id' },
        h('h3', { class: 'card__name', text: contact.name }),
        h('p', { class: 'card__phone', text: `+${contact.phone}` }),
        labels),
      h('label', { class: 'switch' }, toggle, h('span', { class: 'switch__track' }), h('span', { class: 'switch__text', text: 'Sent' }))),
    appToggle,
    h('div', { class: 'card__actions' }, send, preview, copy),
    bubble,
    altNumbers.length
      ? h('div', { class: 'alt' }, h('span', { text: `Other number${altNumbers.length > 1 ? 's' : ''}:` }), altLinks)
      : '',
  );
  return card;
}

function renderList() {
  el.list.setAttribute('aria-busy', String(!loaded && !loadError));

  if (loadError) {
    el.list.replaceChildren(stateBlock('Contacts did not load', loadError, { label: 'Try again', error: true, run: loadAll }));
    return;
  }
  if (!loaded) {
    el.list.replaceChildren(skeleton(), skeleton(), skeleton(), skeleton());
    return;
  }
  if (!contacts.length) {
    el.list.replaceChildren(stateBlock('No contacts yet', 'Import a Google Contacts export to get started.', { label: 'Import contacts', run: openImport }));
    return;
  }

  const items = viewList();
  if (!items.length) {
    const label = viewMode === 'pending' ? 'No one is pending with these filters.' : 'No contacts match these filters.';
    el.list.replaceChildren(stateBlock('Nothing to show', label));
    return;
  }

  const now = new Date();
  const visible = items.slice(0, visibleCount);
  const nodes = [h('p', { class: 'list__live', text: `Showing ${visible.length} of ${items.length}` })];
  visible.forEach((c, i) => nodes.push(renderCard(c, now, i)));

  const remaining = items.length - visible.length;
  if (remaining > 0) {
    const more = h('div', { class: 'more' });
    LOAD_MORE_OPTIONS.forEach((n) => {
      if (n > remaining && n !== Math.min(...LOAD_MORE_OPTIONS)) return;
      more.append(h('button', {
        type: 'button', class: 'pill', text: `+${Math.min(n, remaining)} more`,
        onclick: () => { visibleCount += n; renderList(); },
      }));
    });
    more.append(h('button', {
      type: 'button', class: 'pill', text: `Show all ${items.length}`,
      onclick: () => { visibleCount = items.length; renderList(); },
    }));
    nodes.push(more);
  }

  el.list.replaceChildren(...nodes);
  firstRender = false;
}

function renderSavebar() {
  const n = dirty.size;
  el.savebar.hidden = n === 0;
  el.savebarText.textContent = `${n} unsaved`;
}

// --------------------------------------------------------------- Actions
async function saveChanges() {
  if (!dirty.size) return;
  const add = [], remove = [];
  dirty.forEach((want, phone) => (want ? add : remove).push(phone));
  el.saveBtn.disabled = true;
  el.saveBtn.setAttribute('aria-busy', 'true');
  try {
    await writeSent(add, remove);
    add.forEach((p) => sentSet.add(p));
    remove.forEach((p) => sentSet.delete(p));
    dirty.clear();
    toast('Changes saved', 'success');
    renderAll();
  } catch (err) {
    toast(describeError(err), 'error', 5000);
  } finally {
    el.saveBtn.disabled = false;
    el.saveBtn.removeAttribute('aria-busy');
  }
}

function discardChanges() {
  dirty.clear();
  renderSavebar();
  renderList();
}

async function resetSent() {
  el.confirmReset.setAttribute('aria-busy', 'true');
  try {
    await setDoc(STATE_REF, { sentPhones: [] }, { merge: true });
    sentSet = new Set();
    dirty.clear();
    el.confirmDialog.close();
    toast('Everyone is pending again', 'success');
    renderAll();
  } catch (err) {
    toast(describeError(err), 'error', 5000);
  } finally {
    el.confirmReset.removeAttribute('aria-busy');
  }
}

// ---------------------------------------------------------------- Import
function openImport() {
  pendingImport = null;
  el.importFile.value = '';
  el.importPreview.hidden = true;
  el.importError.textContent = '';
  el.importConfirm.disabled = true;
  el.importDialog.showModal();
}

async function onImportFile() {
  const file = el.importFile.files[0];
  pendingImport = null;
  el.importConfirm.disabled = true;
  el.importPreview.hidden = true;
  el.importError.textContent = '';
  if (!file) return;
  try {
    const incoming = await readContactsFile(file);
    const diff = diffContacts(contacts, incoming);
    el.statAdded.textContent = String(diff.added);
    el.statKept.textContent = String(diff.kept);
    el.statRemoved.textContent = String(diff.removed);
    el.importPreview.hidden = false;
    if (contacts.length && diff.removed > contacts.length / 2) {
      el.importError.textContent = 'This would remove more than half of your current contacts. Check you chose the right file.';
    }
    pendingImport = incoming;
    el.importConfirm.disabled = false;
  } catch (err) {
    el.importError.textContent = err.message || 'That file could not be read.';
  }
}

async function confirmImport() {
  if (!pendingImport) return;
  el.importConfirm.disabled = true;
  el.importConfirm.setAttribute('aria-busy', 'true');
  try {
    await saveContacts(pendingImport);
    contacts = pendingImport;
    loaded = true;
    loadError = null;
    buildLabelCounts();
    el.importDialog.close();
    toast(`Imported ${contacts.length} contacts`, 'success');
    renderAll();
  } catch (err) {
    el.importError.textContent = describeError(err);
    el.importConfirm.disabled = false;
  } finally {
    el.importConfirm.removeAttribute('aria-busy');
  }
}

// ----------------------------------------------------------------- Theme
function currentMode() {
  const set = document.documentElement.getAttribute('data-theme');
  if (set) return set;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function syncThemeUi() {
  const mode = currentMode();
  el.themeBtn.dataset.mode = mode;
  el.themeBtn.setAttribute('aria-label', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  const colour = mode === 'dark' ? '#0c0e22' : '#f4f5fb';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m, i) => {
    if (i === 0) { m.removeAttribute('media'); m.setAttribute('content', colour); } else m.remove();
  });
}

el.themeBtn.addEventListener('click', () => {
  const next = currentMode() === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
  syncThemeUi();
});

// ------------------------------------------------------------------ Auth
const AUTH_MESSAGES = {
  'auth/invalid-email': 'That email address does not look right.',
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/user-disabled': 'This account has been disabled in Firebase.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/unauthorized-domain': 'This web address is not authorised in Firebase. See docs/FIREBASE_SETUP.md.',
  'auth/operation-not-allowed': 'Email and password sign-in is switched off in Firebase. See docs/FIREBASE_SETUP.md.',
  'auth/invalid-api-key': 'The Firebase settings are not valid. Check the GitHub secrets in docs/FIREBASE_SETUP.md.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'The Firebase settings are not valid. Check the GitHub secrets in docs/FIREBASE_SETUP.md.',
};

el.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.loginError.textContent = '';
  const email = el.loginEmail.value.trim();
  const password = el.loginPassword.value;
  if (!email || !password) {
    el.loginError.textContent = 'Enter your email and password.';
    return;
  }
  el.loginSubmit.disabled = true;
  el.loginSubmit.setAttribute('aria-busy', 'true');
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    el.loginError.textContent = AUTH_MESSAGES[err.code] || 'Sign-in failed. Check your details and try again.';
  } finally {
    el.loginSubmit.disabled = false;
    el.loginSubmit.removeAttribute('aria-busy');
  }
});

el.togglePassword.addEventListener('click', () => {
  const show = el.loginPassword.type === 'password';
  el.loginPassword.type = show ? 'text' : 'password';
  el.togglePassword.setAttribute('aria-pressed', String(show));
  el.togglePassword.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  el.togglePassword.replaceChildren(icon(show ? 'eye-off' : 'eye'));
});

el.signOutBtn.addEventListener('click', () => signOut(auth));

const install = setupInstall({
  card: el.installCard, text: el.installText, iosSteps: el.iosSteps,
  installBtn: el.installBtn, dismissBtn: el.installDismiss,
});

function showSignedOut() {
  // Drop everything held in memory and in the page so nothing lingers after sign-out.
  contacts = []; sentSet = new Set(); businessSet = new Set(); labelCounts = []; loaded = false; loadError = null;
  dirty.clear(); edits.clear(); selectedLabels.clear(); pendingImport = null;
  el.list.replaceChildren();
  el.labelFilters.replaceChildren();
  document.querySelectorAll('dialog.dialog--sheet').forEach((d) => d.close());
  el.loginPassword.value = '';
  el.app.hidden = true;
  el.login.hidden = false;
  firstRender = true;
  install.cancel();
  purgeLegacyDeviceCache();
}

function showSignedIn() {
  el.login.hidden = true;
  el.app.hidden = false;
  renderToday();
  loadAll();
  install.schedule();
}

// ---------------------------------------------------------------- Wiring
let searchTimer = null;
el.search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchQuery = el.search.value.trim().toLowerCase();
    visibleCount = DEFAULT_VISIBLE;
    renderTabs(); renderList();
  }, 200);
});

el.saveBtn.addEventListener('click', saveChanges);
el.discardBtn.addEventListener('click', discardChanges);
el.resetBtn.addEventListener('click', () => el.confirmDialog.showModal());
el.confirmCancel.addEventListener('click', () => el.confirmDialog.close());
el.confirmReset.addEventListener('click', resetSent);
el.importBtn.addEventListener('click', openImport);
el.statusBtn.addEventListener('click', openStatus);
el.statusClose.addEventListener('click', () => el.statusDialog.close());
el.importCancel.addEventListener('click', () => el.importDialog.close());
el.importFile.addEventListener('change', onImportFile);
el.importConfirm.addEventListener('click', confirmImport);
el.toTop.addEventListener('click', () => scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }));

// Press "/" to jump to search, like most search-first apps.
document.addEventListener('keydown', (e) => {
  const typing = /^(input|textarea|select)$/i.test(document.activeElement && document.activeElement.tagName);
  if (e.key === '/' && !typing && !el.app.hidden && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    el.search.focus();
  }
});

// Frosted top bar gains a border once the page scrolls. Back-to-top appears after a long scroll.
addEventListener('scroll', () => {
  el.topbar.classList.toggle('is-scrolled', scrollY > 4);
  el.toTop.hidden = scrollY < 900;
}, { passive: true });

// Keep any open message boxes sized to their text when the width changes.
let resizeTimer = null;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => el.list.querySelectorAll('.bubble__text').forEach(autosize), 150);
});

// Offline notices.
const syncOnline = () => {
  el.offline.hidden = navigator.onLine;
  el.authOffline.hidden = navigator.onLine;
};
addEventListener('online', syncOnline);
addEventListener('offline', syncOnline);
syncOnline();

// A new day or time of day means new messages: refresh when the app returns to the foreground.
// Messages the owner edited are kept until the day changes.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || el.app.hidden) return;
  const now = new Date();
  if (renderedDay !== dayKey(now)) { edits.clear(); renderAll(); }
  else if (renderedTime !== timeOfDay(now)) renderAll();
  else renderSky(now);
});
setInterval(() => { if (!el.app.hidden && document.visibilityState === 'visible') renderSky(new Date()); }, 300000);

$('appNote').hidden = canChooseApp();
syncThemeUi();
onAuthStateChanged(auth, (user) => (user ? showSignedIn() : showSignedOut()));

registerServiceWorker((applyUpdate) => {
  el.updateBar.hidden = false;
  el.updateBtn.onclick = applyUpdate;
});
