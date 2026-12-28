import type { TextKey } from '../text/english.ts'

/** Apps that open links in their own small browser, where the mic is usually switched off. */
const APPS = /Instagram|FBAN|FBAV|FB_IAB|Twitter|LinkedInApp|Snapchat|Pinterest|musical_ly|TikTok|BytedanceWebview|Telegram|MicroMessenger|; wv\)/i

export const isInsideApp = (agent = navigator.userAgent) => APPS.test(agent)
export const isAndroid = (agent = navigator.userAgent) => /Android/i.test(agent)
/** New iPads say they are Macs, but a Mac has no touch screen. */
export const isIphone = (agent = navigator.userAgent, touches = navigator.maxTouchPoints) => /iPhone|iPad|iPod/i.test(agent) || (/Macintosh/i.test(agent) && touches > 1)

/** Android can open the real browser from a link. On an iPhone people have to copy the address. */
export function browserLink(address = location.href) {
  const { host, pathname, search } = new URL(address)
  return `intent://${host}${pathname}${search}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`
}

/** How to allow the mic again on this device. */
export function micHelp(): TextKey {
  return isIphone() ? 'micHelpIphone' : isAndroid() ? 'micHelpAndroid' : 'micHelpLaptop'
}
