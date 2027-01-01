/*
 * 共通の道具：日付の扱い・文字の表示・決まった乱数
 * 日付はブラウザの時刻（日本時間で使う想定）で扱う。
 */
;(function (root) {
  'use strict'

  const MIN = 60 * 1000
  const HOUR = 60 * MIN
  const DAY = 24 * HOUR
  const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

  /** その日の 0:00 */
  function startOfDay(d) {
    const x = new Date(d)
    x.setHours(0, 0, 0, 0)
    return x
  }

  /** 日を足す（0:00 を保ったまま） */
  function addDays(d, n) {
    const x = new Date(d)
    x.setDate(x.getDate() + n)
    return x
  }

  /** ある日の hh:mm の時刻（ISO 文字列） */
  function at(day, hh, mm) {
    const x = startOfDay(day)
    x.setHours(hh, mm || 0, 0, 0)
    return x.toISOString()
  }

  function sameDay(a, b) {
    return startOfDay(a).getTime() === startOfDay(b).getTime()
  }

  function pad(n) {
    return String(n).padStart(2, '0')
  }

  /** 12/17(水) */
  function md(iso) {
    const d = new Date(iso)
    return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS[d.getDay()]})`
  }

  /** 2026/03/31 */
  function ymd(iso) {
    const d = new Date(iso)
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`
  }

  /** 17:00 */
  function hm(iso) {
    const d = new Date(iso)
    return `${d.getHours()}:${pad(d.getMinutes())}`
  }

  /** 12/16 18:03 */
  function mdhm(iso) {
    const d = new Date(iso)
    return `${d.getMonth() + 1}/${d.getDate()} ${hm(iso)}`
  }

  /** 今日 15:20 / 昨日 9:00 / 12/14 9:00 */
  function relDay(iso, now) {
    const d = new Date(iso)
    const base = now || new Date()
    if (sameDay(d, base)) return `今日 ${hm(iso)}`
    if (sameDay(d, addDays(base, -1))) return `昨日 ${hm(iso)}`
    return mdhm(iso)
  }

  /** 待たせている時間：1 時間以内 / n 時間 / n 日（切り捨て） */
  function waited(iso, now) {
    const ms = (now || new Date()) - new Date(iso)
    if (ms < HOUR) return '1 時間以内'
    if (ms < DAY) return `${Math.floor(ms / HOUR)} 時間`
    return `${Math.floor(ms / DAY)} 日`
  }

  /** HTML に入れる文字を無害にする */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  /**
   * 線だけの印（絵文字は使わない。画面設計書 1.6）。色は文字の色と同じになる。
   * 印は飾りなので読み上げない。意味は、そばの文字か aria-label で伝える
   */
  const ICONS = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    board: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
    announce: '<path d="M4 10v4h3l8 5V5l-8 5zM19 9v6"/>',
    talk: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    building: '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>',
    place:
      '<path d="M12 21s7-6.5 7-11.5a7 7 0 00-14 0C5 14.5 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>',
    users:
      '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 010 6.5M18 14.5c2.3.8 3.5 2.7 3.5 5.5"/>',
    mail: '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>',
    record: '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/>',
    flag: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
    warn: '<path d="M12 4l9 16H3zM12 10v4M12 17v.5"/>',
    ng: '<path d="M6 6l12 12M18 6L6 18"/>',
    question:
      '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.3-1 .8-1 1.7M12 16.5v.5"/>',
    phone:
      '<path d="M6 3h3l2 5-2.5 1.5a11 11 0 006 6L16 13l5 2v3a3 3 0 01-3 3C10.5 20.5 3.5 13.5 3 6a3 3 0 013-3z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    eye: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    umbrella: '<path d="M12 3v1M4 12a8 8 0 0116 0zM12 12v6a2 2 0 004 0"/>',
    photo: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    bell: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',
    bellOff: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4M4 4l16 16"/>',
    logout: '<path d="M10 4H4v16h6M9 12h12M17 8l4 4-4 4"/>',
  }
  const icon = (name) =>
    `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${ICONS[name]}</svg>`

  /** 毎回同じ並びになる乱数（ダミーデータを決まった形にするため） */
  function seededRandom(seed) {
    let s = seed >>> 0
    return function () {
      s = (s + 0x6d2b79f5) >>> 0
      let t = s
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  root.U = {
    MIN,
    HOUR,
    DAY,
    WEEKDAYS,
    startOfDay,
    addDays,
    at,
    sameDay,
    md,
    ymd,
    hm,
    mdhm,
    relDay,
    waited,
    esc,
    icon,
    seededRandom,
  }
})(window)
