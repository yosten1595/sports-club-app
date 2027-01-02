import { parsePhoneNumberFromString } from 'libphonenumber-js'

/** 電話番号を、市外局番に合わせて区切る。知らない番号は、間違った所で区切らないよう、そのまま返す（calendar-contacts.md 5.9） */
export function formatPhone(phone: string): string {
  const number = parsePhoneNumberFromString(phone, 'JP')
  return number?.isValid() ? number.formatNational() : phone
}
