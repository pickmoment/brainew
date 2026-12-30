import { fmt } from './i18n'
export const art = (id: string, size = 32, cls = '') =>
  '<img class="sprite ' +
  cls +
  '" src="./art/' +
  id +
  '.png" alt="" width="' +
  size +
  '" height="' +
  size +
  '" draggable="false">'
export const btn = (action: string, body: string, cls = '', disabled = false, title = '') =>
  '<button type="button" data-action="' +
  action +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled' : '') +
  (title ? ' aria-label="' + title + '" title="' + title + '"' : '') +
  '>' +
  body +
  '</button>'
export const meter = (value: number, max: number) =>
  '<span class="meter"><i style="width:' + Math.min(100, (100 * value) / max) + '%"></i></span>'
export const tag = (text: string) => '<span class="tag">' + text + '</span>'
export const card = (title: string, detail: string, icon: string, end = '', cls = '') =>
  '<div class="row ' +
  cls +
  '">' +
  art(icon, 46) +
  '<div class="grow"><b>' +
  title +
  '</b><small>' +
  detail +
  '</small></div>' +
  end +
  '</div>'
export const cash = (coins: number, shards?: number) =>
  '<div class="cash">' +
  art('coin', 26) +
  fmt(coins) +
  (shards != null ? art('gem', 26) + fmt(shards) : '') +
  '</div>'
export const byId = (id: string) => document.getElementById(id)!
