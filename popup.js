'use strict';

function crc16(text) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function isPixCode(code) {
  return code.startsWith('000201') && code.slice(-8, -4) === '6304' &&
    crc16(code.slice(0, -4)) === code.slice(-4).toUpperCase();
}

function withAmount(base, amount) {
  const body = base.slice(0, -8);
  const fields = [];
  for (let i = 0; i < body.length;) {
    const end = i + 4 + Number(body.slice(i + 2, i + 4));
    fields.push({ id: body.slice(i, i + 2), text: body.slice(i, end) });
    i = end;
  }
  const kept = fields.filter((field) => field.id !== '54');
  if (amount !== null) {
    const value = amount.toFixed(2);
    const text = `54${String(value.length).padStart(2, '0')}${value}`;
    const at = kept.findIndex((field) => Number(field.id) > 54);
    kept.splice(at < 0 ? kept.length : at, 0, { id: '54', text });
  }
  const result = `${kept.map((field) => field.text).join('')}6304`;
  return result + crc16(result);
}

function parseAmount(text) {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(clean)) return undefined;
  const amount = Number(clean);
  return amount > 0 ? amount : undefined;
}

const config = window.DONATE || {};
const baseCode = (config.pixCode || '').trim();
const pixReady = isPixCode(baseCode);
const sliderMax = config.sliderMax || 100;

const $ = (id) => document.getElementById(id);
const [picker, value, slider, qr, hint, pix, status] =
  ['picker', 'value', 'slider', 'qr', 'hint', 'pix', 'status'].map($);

const t = (key) => chrome.i18n.getMessage(key);
document.documentElement.lang = chrome.i18n.getUILanguage();
for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
for (const name of ['placeholder', 'aria-label', 'alt']) {
  for (const node of document.querySelectorAll(`[data-i18n-${name}]`)) {
    node.setAttribute(name, t(node.getAttribute(`data-i18n-${name}`)));
  }
}

const problem = pixReady ? '' : t(baseCode ? 'pixIncomplete' : 'pixNotSet');

let code = '';

function render() {
  const amount = parseAmount(value.value);
  code = pixReady && amount !== undefined ? withAmount(baseCode, amount) : '';

  const position = Math.min(Math.max(amount || 1, 1), sliderMax);
  slider.value = position;
  slider.style.setProperty('--fill', `${((position - 1) / (sliderMax - 1)) * 100}%`);

  qr.hidden = !code;
  if (code) {
    const image = qrcode(0, 'M');
    image.addData(code, 'Byte');
    image.make();
    qr.src = image.createDataURL(8, 32);
  } else {
    qr.removeAttribute('src');
  }

  pix.disabled = !code;
  value.setAttribute('aria-invalid', String(amount === undefined));
  if (amount === undefined) hint.textContent = t('hintInvalid');
  else if (amount === null) hint.textContent = t('hintOpen');
  else hint.textContent = t('hintScan');
  hint.hidden = !pixReady;
  status.textContent = problem;
}

slider.max = sliderMax;
value.value = config.defaultAmount ?? 5;
picker.hidden = !pixReady;
value.addEventListener('input', render);
value.addEventListener('focus', () => value.select());
slider.addEventListener('input', () => {
  value.value = slider.value;
  render();
});

pix.addEventListener('click', () => {
  navigator.clipboard.writeText(code).then(
    () => { status.textContent = t('copied'); },
    () => { status.textContent = t('copyFailed'); });
});

function show(view) {
  for (const id of ['home', 'feedback-view']) $(id).hidden = id !== view;
}
for (const back of document.querySelectorAll('.back')) {
  back.addEventListener('click', () => show('home'));
}

const [form, message, reply, send, sent] = ['form', 'message', 'reply', 'send', 'sent'].map($);
const feedbackKey = (config.feedbackKey || '').trim();

$('feedback').addEventListener('click', () => {
  send.disabled = !feedbackKey;
  sent.textContent = feedbackKey ? '' : t('feedbackNotSet');
  show('feedback-view');
  message.focus();
});

message.value = localStorage.getItem('feedbackDraft') || '';
message.addEventListener('input', () => localStorage.setItem('feedbackDraft', message.value));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!feedbackKey || !message.value.trim()) return;
  send.disabled = true;
  sent.textContent = t('sending');
  try {
    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: feedbackKey,
        subject: 'Instagram Controls feedback',
        from_name: 'Instagram Controls',
        message: message.value.trim(),
        ...(reply.value && { email: reply.value }),
        language: chrome.i18n.getUILanguage(),
        version: globalThis.chrome?.runtime?.getManifest?.().version,
      }),
    });
    const result = await response.json();
    if (!result.success) throw new Error(result.message);
    message.value = '';
    localStorage.removeItem('feedbackDraft');
    sent.textContent = t('feedbackSent');
  } catch {
    sent.textContent = t('sendFailed');
  }
  send.disabled = false;
});

render();
