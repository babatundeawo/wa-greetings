/**
 * Turns a phone number, however it was typed, into the form WhatsApp links need:
 * country code followed by the number, digits only. Returns null when the
 * number cannot work (too short, too long, or not a number at all).
 *
 * Numbers without a country code are read as Nigerian.
 */

// Nigerian mobile number without the leading 0 or 234, for example 803 123 4567.
const NG_MOBILE = /^(70[1-9]|80[1-9]|81\d|90[1-9]|91\d)\d{7}$/;

export function normalizePhone(raw) {
  const text = String(raw ?? '')
    // Phones often copy invisible direction marks along with a number.
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .trim();
  // Codes such as "BN1234567" or short codes with * and # are not phone numbers.
  if (!text || /[a-z*#]/i.test(text)) return null;

  // "+234 (0) 803..." keeps a trunk 0 that must not be dialled.
  let digits = text.replace(/\(0\)/g, '').replace(/\D/g, '');
  let international = /^[+＋]/.test(text);

  // 00 is the other way of writing +.
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
    international = true;
  }
  // "+0803..." is a local number with a stray +.
  if (digits.startsWith('0')) {
    return digits.length === 11 ? `234${digits.slice(1)}` : null;
  }
  // 234 0803... and 234 234 803...
  digits = digits.replace(/^234(?:234|0)(?=\d{10}$)/, '234');

  if (!international && NG_MOBILE.test(digits)) return `234${digits}`;
  if (digits.startsWith('234')) return digits.length === 13 ? digits : null;

  const min = international ? 8 : 10;
  return digits.length >= min && digits.length <= 15 ? digits : null;
}
