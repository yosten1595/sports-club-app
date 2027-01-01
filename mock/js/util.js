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
    seededRandom,
  }
})(window)
