/**
 * Links that open a chat in WhatsApp or WhatsApp Business.
 *
 * Android can be told which of the two apps to open by naming its package in an
 * "intent" link. Other devices have no such option, so they get the ordinary
 * wa.me link and open whichever WhatsApp the device chooses.
 */
export const APPS = {
  regular: { label: 'WhatsApp', pkg: 'com.whatsapp' },
  business: { label: 'Business', pkg: 'com.whatsapp.w4b' },
};

export const canChooseApp = (userAgent = navigator.userAgent) => /android/i.test(userAgent);

export function waLink(phone, message, app = 'regular', userAgent = navigator.userAgent) {
  const text = encodeURIComponent(message);
  if (!canChooseApp(userAgent)) return `https://wa.me/${phone}?text=${text}`;
  const { pkg } = APPS[app] || APPS.regular;
  return `intent://send/?phone=${phone}&text=${text}#Intent;scheme=whatsapp;package=${pkg};end`;
}

/**
 * A link that opens WhatsApp (or WhatsApp Business) with a status ready to post.
 * WhatsApp lists "My status" among the places to send it. Only Android can pick
 * the app; elsewhere this returns null and the share menu is used instead.
 */
export function statusLink(text, app = 'regular', userAgent = navigator.userAgent) {
  if (!canChooseApp(userAgent)) return null;
  const { pkg } = APPS[app] || APPS.regular;
  return `intent:#Intent;action=android.intent.action.SEND;type=text/plain;package=${pkg};S.android.intent.extra.TEXT=${encodeURIComponent(text)};end`;
}
