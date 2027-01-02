/** 日時を画面に出す形にする。描く場所（サーバー・ブラウザ）の時計の地域によらず、いつも日本時間にする */
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', ...options })
  return (iso: string) => {
    const parts = formatter.formatToParts(new Date(iso))
    return Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  }
}
const date = format({ year: 'numeric', month: '2-digit', day: '2-digit' })
const day = format({ month: 'numeric', day: 'numeric', weekday: 'short' })
const time = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** 2027/01/07 */
export function formatDate(iso: string) {
  const { year, month, day } = date(iso)
  return `${year}/${month}/${day}`
}

/** 1/7(木) */
export function formatDay(iso: string) {
  const { month, day: dayOfMonth, weekday } = day(iso)
  return `${month}/${dayOfMonth}(${weekday})`
}

/** 9:05 */
export function formatTime(iso: string) {
  const { hour, minute } = time(iso)
  return `${Number(hour)}:${minute}`
}
