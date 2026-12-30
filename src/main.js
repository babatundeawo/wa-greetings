/**
 * Daily Greetings: main module.
 *
 * Data lives in Firestore behind sign-in:
 *   contactBook/part-NNN   the contact list, split into parts of PART_SIZE
 *   rotation/state         { sentPhones: [...] }  numbers already greeted
 *                          { defaultApp: 'regular' | 'business' }  app used for everyone
 *                          { businessPhones, regularPhones }  numbers that differ from the default
 *                          { lastSent: { number: time } }  when each number was last messaged
 *   sendLog/{id}           one entry per message sent: number, name, app, text, time
 *
 * All text from contacts is written with textContent, never innerHTML.
 */
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  arrayRemove, arrayUnion, collection, deleteField, doc, getDoc, getDocs, limit, orderBy, query,
  serverTimestamp, setDoc, where, writeBatch,
} from 'firebase/firestore';
import { auth, db, projectId } from './firebase.js';
import { greetingFor, themeNameFor, timeOfDay } from './messages.js';
import { APPS, canChooseApp, waLink } from './whatsapp.js';
import { diffContacts, readContactsFile } from './importer.js';
import { normalizePhone } from './phone.js';
import { registerServiceWorker, setupInstall } from './pwa.js';

// ---------------------------------------------------------------- Config
const DEFAULT_VISIBLE = 20;
const LOAD_MORE_OPTIONS = [10, 20, 50, 100];
const PART_SIZE = 800; // contacts per Firestore document, well under the 1 MB limit
const THEME_KEY = 'dg-theme';
const STATE_REF = doc(db, 'rotation', 'state');
const BOOK = collection(db, 'contactBook');
const LOG = collection(db, 'sendLog');

// Older versions kept a copy of the contact list in this browser. Remove it.
function purgeLegacyDeviceCache() {
  try { indexedDB.deleteDatabase(`firestore/[DEFAULT]/${projectId}/main`); } catch (e) { /* ignore */ }
}
purgeLegacyDeviceCache();

// ----------------------------------------------------------------- State
let rawContacts = []; // as imported: one entry per person, with all their numbers
let contacts = [];    // one entry per number, so each number is greeted and tracked on its own
let sentSet = new Set();
let businessSet = new Set(); // numbers that use WhatsApp Business although the default is WhatsApp
let regularSet = new Set();  // numbers that use WhatsApp although the default is Business
let defaultApp = 'regular';
let lastSent = {};           // number -> time of the last send, in milliseconds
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
  todayGreeting: $('todayGreeting'), todayDate: $('todayDate'), todayDay: $('todayDay'), todayTheme: $('todayTheme'),
  progressBar: $('progressBar'), progressFill: $('progressFill'),
  statSent: $('statSent'), statPending: $('statPending'), statTotal: $('statTotal'),
  defaultApp: $('defaultApp'), activityBtn: $('activityBtn'),
  savebar: $('savebar'), savebarText: $('savebarText'), saveBtn: $('saveBtn'), discardBtn: $('discardBtn'),
  toasts: $('toasts'), toTop: $('toTop'),
  themeBtn: $('themeBtn'), signOutBtn: $('signOutBtn'), importBtn: $('importBtn'), resetBtn: $('resetSentBtn'),
  importDialog: $('importDialog'), importFile: $('importFile'), importPreview: $('importPreview'),
  importError: $('importError'),
  importFixed: $('importFixed'), importIssues: $('importIssues'),
  importIssueCount: $('importIssueCount'), importIssueList: $('importIssueList'), importConfirm: $('importConfirm'), importCancel: $('importCancel'),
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

function toast(message, kind = 'info', ms = 3600, action = null) {
  const node = h('div', { class: `toast toast--${kind}${action ? ' toast--action' : ''}` }, h('span', { text: message }));
  if (action) {
    node.append(h('button', {
      type: 'button', class: 'toast__btn', text: action.label,
      onclick: () => { node.remove(); action.run(); },
    }));
  }
  el.toasts.append(node);
  setTimeout(() => node.remove(), action ? Math.max(ms, 7000) : ms);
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
/** One entry per phone number. A person with two numbers becomes two entries. */
function expandContacts(list) {
  const seen = new Set();
  const out = [];
  for (const c of list) {
    const numbers = [...new Set([c.phone, ...(c.phones || [])].filter(Boolean))];
    numbers.forEach((number, i) => {
      if (seen.has(number)) return;
      seen.add(number);
      out.push({ name: c.name, phone: number, labels: c.labels || [], slot: i + 1, of: numbers.length });
    });
  }
  return out;
}

// Numbers saved by an earlier version may not be in WhatsApp's form. A number that cannot
// be understood is left as it is, so nothing disappears.
const tidy = (number) => normalizePhone(number) || number;

function tidyContact(c) {
  return { ...c, phone: tidy(c.phone), phones: (c.phones || []).map(tidy) };
}

/** Moves Sent status, app choice and last-sent times over to the tidied numbers, once. */
async function migrateState(data) {
  const changes = {};
  for (const key of ['sentPhones', 'ignoredPhones', 'businessPhones', 'regularPhones']) {
    const list = data[key] || [];
    if (list.some((p) => tidy(p) !== p)) changes[key] = [...new Set(list.map(tidy))];
  }
  const times = {};
  for (const [number, at] of Object.entries(data.lastSent || {})) {
    const next = tidy(number);
    if (next === number) continue;
    times[number] = deleteField();
    times[next] = Math.max(at, data.lastSent[next] || 0, times[next] || 0);
  }
  if (Object.keys(times).length) changes.lastSent = times;
  if (!Object.keys(changes).length) return false;
  // The database rules require sentPhones to be a list on every write.
  if (!changes.sentPhones) changes.sentPhones = arrayRemove('-');
  await setDoc(STATE_REF, changes, { merge: true });
  return true;
}

async function loadState() {
  let snap = await getDoc(STATE_REF);
  if (snap.exists() && await migrateState(snap.data())) snap = await getDoc(STATE_REF);
  const data = snap.exists() ? snap.data() : {};
  const sent = new Set(data.sentPhones || []);
  (data.ignoredPhones || []).forEach((p) => sent.add(p)); // older "ignored" status counts as sent
  return {
    sent,
    business: new Set(data.businessPhones || []),
    regular: new Set(data.regularPhones || []),
    defaultApp: data.defaultApp === 'business' ? 'business' : 'regular',
    lastSent: data.lastSent && typeof data.lastSent === 'object' ? data.lastSent : {},
  };
}

/** The app a number uses: its own choice if it has one, otherwise the default. */
function appFor(phone) {
  if (regularSet.has(phone)) return 'regular';
  if (businessSet.has(phone)) return 'business';
  return defaultApp;
}

// The database rules require sentPhones to be a list, so every write here also touches it.
// Removing a value that is never there leaves the list as it is (or creates it empty).
async function writeAppFor(phone, app) {
  const business = app === 'business';
  await setDoc(STATE_REF, {
    sentPhones: arrayRemove('-'),
    businessPhones: business && defaultApp !== 'business' ? arrayUnion(phone) : arrayRemove(phone),
    regularPhones: !business && defaultApp !== 'regular' ? arrayUnion(phone) : arrayRemove(phone),
  }, { merge: true });
}

async function writeAppState(state) {
  await setDoc(STATE_REF, {
    sentPhones: arrayRemove('-'),
    defaultApp: state.defaultApp,
    businessPhones: [...state.business],
    regularPhones: [...state.regular],
  }, { merge: true });
}

async function loadContacts() {
  const snap = await getDocs(query(BOOK, orderBy('index')));
  return snap.docs.flatMap((d) => d.data().list || []).map(tidyContact);
}

async function writeSent(add, remove) {
  if (add.length) await setDoc(STATE_REF, { sentPhones: arrayUnion(...add) }, { merge: true });
  if (remove.length) await setDoc(STATE_REF, { sentPhones: arrayRemove(...remove) }, { merge: true });
}

/** Saves a send in the history and marks the number as sent, in one go. */
function writeSend(logRef, contact, message, app, at) {
  const batch = writeBatch(db);
  batch.set(logRef, {
    phone: contact.phone, name: contact.name, app, message, at: serverTimestamp(),
  });
  batch.set(STATE_REF, { sentPhones: arrayUnion(contact.phone), lastSent: { [contact.phone]: at } }, { merge: true });
  return batch.commit();
}

function writeUndoSend(logRef, phone, wasSent, previous) {
  const batch = writeBatch(db);
  batch.delete(logRef);
  batch.set(STATE_REF, {
    sentPhones: wasSent ? arrayRemove('-') : arrayRemove(phone),
    lastSent: { [phone]: previous === undefined ? deleteField() : previous },
  }, { merge: true });
  return batch.commit();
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

function setContacts(list) {
  rawContacts = list;
  contacts = expandContacts(list);
  buildLabelCounts();
}

async function loadAll() {
  loadError = null;
  loaded = false;
  renderList();
  try {
    const [list, state] = await Promise.all([loadContacts(), loadState()]);
    setContacts(list);
    sentSet = state.sent;
    businessSet = state.business;
    regularSet = state.regular;
    defaultApp = state.defaultApp;
    lastSent = state.lastSent;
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
  const list = contacts.filter((c) => {
    const sent = sentSet.has(c.phone);
    if (viewMode === 'pending' && sent) return false;
    if (viewMode === 'sent' && !sent) return false;
    return matches(c);
  });
  if (viewMode === 'sent') list.sort((a, b) => (lastSent[b.phone] || 0) - (lastSent[a.phone] || 0));
  return list;
}

// -------------------------------------------------------------- Greeting
function greetingWord(now) {
  const t = timeOfDay(now);
  return `Good ${t}`;
}

function renderGreeting(now) {
  el.todayGreeting.textContent = greetingWord(now);
}

// ------------------------------------------------------------- Rendering
function renderAll() {
  renderToday();
  renderProgress();
  renderLabelFilters();
  renderDefaultApp();
  renderTabs();
  renderList();
  renderSavebar();
}

function renderToday() {
  const now = new Date();
  renderedDay = dayKey(now);
  renderedTime = timeOfDay(now);
  renderGreeting(now);
  el.todayDate.textContent = now.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  el.todayDay.textContent = now.toLocaleDateString(undefined, { weekday: 'long' });
  el.todayTheme.replaceChildren('Today: ', h('strong', { text: themeNameFor(now) }));
}

function renderProgress() {
  const total = contacts.length;
  const sent = contacts.filter((c) => sentSet.has(c.phone)).length;
  const pct = total ? Math.round((sent / total) * 100) : 0;
  el.progressFill.style.setProperty('--p', `${pct}%`);
  el.progressBar.setAttribute('aria-valuenow', String(pct));
  el.statSent.textContent = String(sent);
  el.statPending.textContent = String(total - sent);
  el.statTotal.textContent = String(total);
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
        }, h('span', { text: label }), h('span', { 'aria-hidden': 'true', text: '✕' })))).concat(
        h('li', {}, h('button', {
          type: 'button', class: 'chip chip--clear', text: 'Clear all', onclick: () => applyLabelFilter(new Set()),
        }))))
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
      applyLive();
    });
    return tag;
  });

  const list = h('div', { class: 'sheet__list', role: 'group', 'aria-label': 'Groups' }, items);

  // The list behind the sheet follows each tap, so nothing waits for a button.
  let liveTimer = null;
  function applyLive() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => applyLabelFilter(draft), 120);
  }

  function sync() {
    const n = draft.size
      ? contacts.filter((c) => (c.labels || []).some((l) => draft.has(l))).length
      : contacts.length;
    apply.textContent = draft.size ? `Done · ${n} contact${n === 1 ? '' : 's'}` : 'Done · all contacts';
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
    applyLive();
  });
  close.addEventListener('click', () => dialog.close());
  apply.addEventListener('click', () => { clearTimeout(liveTimer); applyLabelFilter(draft); dialog.close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());

  dialog.append(h('div', { class: 'dialog__body' },
    h('div', { class: 'sheet__head' },
      h('h2', { class: 'dialog__title', id: 'groupsTitle', text: 'Choose groups' }), close),
    labelCounts.length
      ? h('p', { class: 'dialog__text', text: 'Tap to select. The list updates behind this sheet as you choose.' })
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

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Message copied', 'success', 2400);
  } catch (e) {
    toast('Could not copy. Open Preview, then press and hold the message to select and copy it.', 'error', 5000);
  }
}

// ------------------------------------------------------------ Dates, names
function whenText(ms) {
  const d = new Date(ms);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (dayKey(d) === dayKey(now)) return `today, ${time}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(d) === dayKey(yesterday)) return `yesterday, ${time}`;
  const days = Math.floor(diff / 86400000);
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

function fullDate(ms) {
  return new Date(ms).toLocaleString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function initials(name) {
  const letters = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0]);
  const text = letters.join('').toUpperCase();
  return /[\p{L}\p{N}]/u.test(text) ? text : '#';
}

function hueFor(name) {
  let n = 0;
  for (const ch of String(name)) n = (n * 31 + ch.codePointAt(0)) % 360;
  return n;
}

function lastSentText(phone) {
  if (lastSent[phone]) return `Last sent ${whenText(lastSent[phone])}`;
  return sentSet.has(phone) ? 'Marked as sent' : 'Not sent yet';
}

// ------------------------------------------------------------- Send from
const APP_LABELS = { regular: 'WhatsApp', business: 'WhatsApp Business' };

function renderDefaultApp() {
  el.defaultApp.replaceChildren(...Object.entries(APP_LABELS).map(([key, label]) => h('button', {
    type: 'button', 'aria-pressed': String(defaultApp === key), text: label, onclick: () => setDefaultApp(key),
  })));
}

/** Changes the app for everyone at once and clears the per-contact choices. */
async function setDefaultApp(next) {
  if (next === defaultApp) return;
  const before = { defaultApp, business: new Set(businessSet), regular: new Set(regularSet) };
  defaultApp = next;
  businessSet = new Set();
  regularSet = new Set();
  renderDefaultApp();
  renderList();
  const restore = async () => {
    ({ defaultApp } = before);
    businessSet = before.business;
    regularSet = before.regular;
    renderDefaultApp();
    renderList();
    try { await writeAppState(before); } catch (err) { toast(describeError(err), 'error', 5000); }
  };
  try {
    await writeAppState({ defaultApp, business: businessSet, regular: regularSet });
    toast(`Everyone now sends from ${APP_LABELS[next]}.`, 'success', 4000, { label: 'Undo', run: restore });
  } catch (err) {
    defaultApp = before.defaultApp;
    businessSet = before.business;
    regularSet = before.regular;
    renderDefaultApp();
    renderList();
    toast('Could not save that choice. Check your connection and try again.', 'error', 5000);
  }
}

// --------------------------------------------------------------- History
function historyDialog(title, subtitle) {
  const dialog = h('dialog', { class: 'dialog dialog--sheet', 'aria-label': title });
  const close = h('button', { type: 'button', class: 'icon-btn sheet__close', 'aria-label': 'Close', text: '✕' });
  const body = h('div', { class: 'sheet__list log', role: 'list' }, h('p', { class: 'dropdown__empty', text: 'Loading…' }));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.append(h('div', { class: 'dialog__body' },
    h('div', { class: 'sheet__head' }, h('h2', { class: 'dialog__title', text: title }), close),
    subtitle ? h('p', { class: 'dialog__text', text: subtitle }) : null,
    body));
  document.body.append(dialog);
  dialog.showModal();
  return body;
}

function fillHistory(body, rows, withName) {
  if (!rows.length) {
    body.replaceChildren(h('p', { class: 'dropdown__empty', text: 'Nothing has been sent yet.' }));
    return;
  }
  body.replaceChildren(...rows.map((row) => h('details', { class: 'log__row', role: 'listitem' },
    h('summary', {},
      h('span', { class: 'log__main' },
        h('strong', { text: withName ? row.name : fullDate(row.ms) }),
        h('small', { text: withName ? `+${row.phone} · ${fullDate(row.ms)}` : whenText(row.ms) })),
      h('span', { class: `log__app log__app--${row.app}`, text: APP_LABELS[row.app] || 'WhatsApp' })),
    h('pre', { class: 'log__text', text: row.message }))));
}

function toRows(snap) {
  return snap.docs.map((d) => {
    const data = d.data();
    return { ...data, id: d.id, ms: data.at && data.at.toMillis ? data.at.toMillis() : Date.now() };
  });
}

async function openHistory(contact) {
  const body = historyDialog(`History: ${contact.name}`, `+${contact.phone}`);
  try {
    const snap = await getDocs(query(LOG, where('phone', '==', contact.phone)));
    fillHistory(body, toRows(snap).sort((a, b) => b.ms - a.ms), false);
  } catch (err) {
    body.replaceChildren(h('p', { class: 'form-error', text: describeError(err) }));
  }
}

async function openActivity() {
  const body = historyDialog('Recent activity', 'The latest messages you sent, newest first.');
  try {
    const snap = await getDocs(query(LOG, orderBy('at', 'desc'), limit(60)));
    fillHistory(body, toRows(snap), true);
  } catch (err) {
    body.replaceChildren(h('p', { class: 'form-error', text: describeError(err) }));
  }
}

// ----------------------------------------------------------------- Cards
function renderCard(contact, now, index) {
  const phone = contact.phone;
  const wasSent = sentSet.has(phone);
  const checked = dirty.has(phone) ? dirty.get(phone) : wasSent;
  const message = edits.get(phone) ?? greetingFor(contact, now);

  const card = h('article', {
    class: `card${checked ? ' is-sent' : ''}${firstRender && index < 6 ? ' enter' : ''}`, 'data-key': phone,
  });
  if (firstRender && index < 6) card.style.setProperty('--i', String(index + 3));

  const toggle = h('input', { type: 'checkbox', class: 'switch__input' });
  toggle.checked = checked;

  // The message is written for every card but stays folded away. You can send
  // without reading it, or open Preview to read and edit it first.
  const bubbleId = `msg-${phone}`;
  const textarea = h('textarea', { class: 'bubble__text', rows: '3', 'aria-label': `Message for ${contact.name}`, spellcheck: 'true' });
  textarea.value = message;
  const bubble = h('div', { class: 'bubble', id: bubbleId, hidden: true }, textarea);

  let app = appFor(phone);
  // Intent links (Android) open the app directly, so they must not open a new tab.
  const target = canChooseApp() ? undefined : '_blank';

  const sendLabel = h('span');
  const send = h('a', { class: 'btn btn--send', target, rel: 'noopener noreferrer' }, icon('send'), sendLabel);

  const appButtons = Object.entries(APPS).map(([key, { label }]) => h('button', {
    type: 'button', 'data-app': key, text: label, onclick: () => chooseApp(key),
  }));
  const appToggle = h('div', {
    class: 'segmented segmented--app segmented--small', role: 'group', 'aria-label': `Send to ${contact.name} from`,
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

  const history = h('button', {
    type: 'button', class: 'icon-btn icon-btn--outline', 'aria-label': `Message history for ${contact.name}`, title: 'Message history',
    onclick: () => openHistory(contact),
  }, icon('clock'));

  const copy = h('button', {
    type: 'button', class: 'icon-btn icon-btn--outline', 'aria-label': `Copy message for ${contact.name}`, title: 'Copy message',
    onclick: () => copyText(textarea.value),
  }, icon('copy'));

  const lastLine = h('p', { class: 'card__last' });
  const syncLast = () => { lastLine.textContent = lastSentText(phone); };
  syncLast();

  const syncLinks = () => { send.href = waLink(phone, textarea.value, app); };

  const syncApp = () => {
    sendLabel.textContent = app === 'business' ? 'Send on WA Business' : 'Send on WhatsApp';
    appButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.app === app)));
    syncLinks();
  };

  const setApp = (next) => {
    app = next;
    businessSet.delete(phone);
    regularSet.delete(phone);
    if (next !== defaultApp) (next === 'business' ? businessSet : regularSet).add(phone);
    syncApp();
  };

  // The choice is remembered for this number straight away.
  async function chooseApp(next) {
    if (next === app) return;
    const previous = app;
    setApp(next);
    try {
      await writeAppFor(phone, next);
    } catch (err) {
      if (app === next) setApp(previous);
      toast('Could not save that choice. Check your connection and try again.', 'error', 5000);
    }
  }
  syncApp();
  textarea.addEventListener('input', () => {
    edits.set(phone, textarea.value);
    syncLinks();
    autosize(textarea);
  });

  toggle.addEventListener('change', () => {
    card.classList.toggle('is-sent', toggle.checked);
    if (toggle.checked === sentSet.has(phone)) dirty.delete(phone);
    else dirty.set(phone, toggle.checked);
    renderSavebar();
  });

  // Tapping Send moves the number to Sent straight away and writes it to the history. The
  // browser cannot tell whether the chat really opened or the number is on WhatsApp, so it always
  // counts. Undo takes it back.
  send.addEventListener('click', () => {
    const text = textarea.value;
    const sentApp = app;
    const at = Date.now();
    const previous = lastSent[phone];
    const alreadySent = sentSet.has(phone);
    const logRef = doc(LOG);

    sentSet.add(phone);
    lastSent[phone] = at;
    dirty.delete(phone);
    toggle.checked = true;
    card.classList.add('is-sent');
    syncLast();
    renderProgress(); renderTabs(); renderSavebar();
    if (viewMode === 'pending') leaveList(card);

    const saved = writeSend(logRef, contact, text, sentApp, at);
    const undo = async () => {
      try { await saved; } catch (e) { /* nothing was saved, so there is nothing to undo remotely */ }
      if (!alreadySent) sentSet.delete(phone);
      if (previous === undefined) delete lastSent[phone]; else lastSent[phone] = previous;
      renderAll();
      try {
        await writeUndoSend(logRef, phone, alreadySent, previous);
        toast('Undone. It is back where it was.', 'info', 2800);
      } catch (err) {
        toast('Could not undo that on the server. Try again in a moment.', 'error', 5000);
      }
    };
    toast(`Sent to ${contact.name}. Moved to Sent.`, 'success', 7000, { label: 'Undo', run: undo });
    saved.catch(() => {
      if (!alreadySent) sentSet.delete(phone);
      if (previous === undefined) delete lastSent[phone]; else lastSent[phone] = previous;
      renderAll();
      toast('Could not save that send. It is back in Pending, so you can try again.', 'error', 6000);
    });
  });

  const labels = (contact.labels || []).length
    ? h('ul', { class: 'chips', 'aria-label': 'Labels' }, contact.labels.map((l) => h('li', { class: 'chip', text: l })))
    : null;

  card.append(
    h('div', { class: 'card__head' },
      h('span', { class: 'avatar', 'aria-hidden': 'true', style: `--h:${hueFor(contact.name)}`, text: initials(contact.name) }),
      h('div', { class: 'card__id' },
        h('h3', { class: 'card__name', text: contact.name }),
        h('p', { class: 'card__phone' },
          h('span', { text: `+${phone}` }),
          contact.of > 1 ? h('span', { class: 'tag', text: `Number ${contact.slot} of ${contact.of}` }) : null),
        lastLine),
      h('label', { class: 'switch' }, toggle, h('span', { class: 'switch__track' }), h('span', { class: 'switch__text', text: 'Sent' }))),
    labels,
    h('div', { class: 'card__actions' }, send, preview, history, copy),
    appToggle,
    bubble,
  );
  return card;
}

// Takes a card out of the list gently once it has been sent, and brings the next one up.
function leaveList(card) {
  if (reducedMotion()) { card.remove(); settleList(); return; }
  card.style.height = `${card.offsetHeight}px`;
  card.classList.add('is-leaving');
  requestAnimationFrame(() => requestAnimationFrame(() => { card.style.height = '0px'; }));
  setTimeout(() => { card.remove(); settleList(); }, 420);
}

function moreBlock(remaining, total) {
  const more = h('div', { class: 'more' });
  LOAD_MORE_OPTIONS.forEach((n) => {
    if (n > remaining && n !== Math.min(...LOAD_MORE_OPTIONS)) return;
    more.append(h('button', {
      type: 'button', class: 'pill', text: `+${Math.min(n, remaining)} more`,
      onclick: () => { visibleCount += n; renderList(); },
    }));
  });
  more.append(h('button', {
    type: 'button', class: 'pill', text: `Show all ${total}`,
    onclick: () => { visibleCount = total; renderList(); },
  }));
  return more;
}

/** After a card leaves: fill the gap with the next person and refresh the counts. */
function settleList() {
  const items = viewList();
  if (!items.length) { renderList(); return; }
  const shown = new Set([...el.list.querySelectorAll('.card:not(.is-leaving)')].map((c) => c.dataset.key));
  const now = new Date();
  let more = el.list.querySelector('.more');
  items.slice(0, visibleCount).forEach((c) => {
    if (shown.has(c.phone)) return;
    const node = renderCard(c, now, 99);
    if (more) more.before(node); else el.list.append(node);
    shown.add(c.phone);
  });
  const live = el.list.querySelector('.list__live');
  if (live) live.textContent = `Showing ${shown.size} of ${items.length}`;
  const remaining = items.length - shown.size;
  const fresh = remaining > 0 ? moreBlock(remaining, items.length) : null;
  if (more) more.remove();
  if (fresh) el.list.append(fresh);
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
    const label = viewMode === 'pending' && !contacts.some(matches)
      ? 'No contacts match these filters.'
      : viewMode === 'pending' ? 'Everyone here has been greeted. Well done.' : 'No contacts match these filters.';
    el.list.replaceChildren(stateBlock(viewMode === 'pending' ? 'All caught up' : 'Nothing to show', label));
    return;
  }

  const now = new Date();
  const visible = items.slice(0, visibleCount);
  const nodes = [h('p', { class: 'list__live', text: `Showing ${visible.length} of ${items.length}` })];
  visible.forEach((c, i) => nodes.push(renderCard(c, now, i)));

  const remaining = items.length - visible.length;
  if (remaining > 0) nodes.push(moreBlock(remaining, items.length));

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
    const diff = diffContacts(rawContacts, incoming);
    el.statAdded.textContent = String(diff.added);
    el.statKept.textContent = String(diff.kept);
    el.statRemoved.textContent = String(diff.removed);
    el.importPreview.hidden = false;
    showImportReport(incoming.report);
    if (rawContacts.length && diff.removed > rawContacts.length / 2) {
      el.importError.textContent = 'This would remove more than half of your current contacts. Check you chose the right file.';
    }
    pendingImport = incoming;
    el.importConfirm.disabled = false;
  } catch (err) {
    el.importError.textContent = err.message || 'That file could not be read.';
  }
}

/** Says what the clean-up changed, and lists the numbers to correct in Google Contacts. */
function showImportReport(report) {
  const { fixed = 0, issues = [] } = report || {};
  el.importFixed.textContent = fixed ? `${fixed} numbers rewritten with their country code.` : '';
  el.importIssues.hidden = !issues.length;
  el.importIssues.open = false;
  el.importIssueCount.textContent = `${issues.length} numbers could not be used`;
  el.importIssueList.replaceChildren(...issues.map((i) => h('li', { text: `${i.name}: ${i.number}` })));
}

async function confirmImport() {
  if (!pendingImport) return;
  el.importConfirm.disabled = true;
  el.importConfirm.setAttribute('aria-busy', 'true');
  try {
    await saveContacts(pendingImport);
    setContacts(pendingImport);
    loaded = true;
    loadError = null;
    el.importDialog.close();
    toast(`Imported ${rawContacts.length} contacts`, 'success');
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
  const colour = mode === 'dark' ? '#0a0f1c' : '#f5f6f8';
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
  rawContacts = []; contacts = []; sentSet = new Set(); businessSet = new Set(); regularSet = new Set();
  defaultApp = 'regular'; lastSent = {}; labelCounts = []; loaded = false; loadError = null;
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
el.activityBtn.addEventListener('click', openActivity);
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
  else renderGreeting(now);
});

$('appNote').hidden = canChooseApp();
syncThemeUi();
onAuthStateChanged(auth, (user) => (user ? showSignedIn() : showSignedOut()));

registerServiceWorker((applyUpdate) => {
  el.updateBar.hidden = false;
  el.updateBtn.onclick = applyUpdate;
});
