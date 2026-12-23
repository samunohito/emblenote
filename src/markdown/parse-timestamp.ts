const TIMESTAMP = /^(\d{4}-\d\d-\d\d)[ T]([01]\d:\d\d|2[0-3]:\d\d)(:\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/

/** 日時をエポックミリ秒に変換する。オフセットがなければ timeZone の現地時刻とみなす。 */
export function parseTimestamp(value: string, timeZone: string) {
  const match = TIMESTAMP.exec(value)
  if (!match) throw Error('Invalid publishedAt: ' + value)
  const [, day, time, seconds = '', offset] = match
  const local = `${day}T${time}${seconds}`

  // 2月30日などは Date.parse が翌月に繰り上げることがあるため、日付が変わっていないかも確かめる。
  const localAsUtc = Date.parse(local + 'Z')
  if (!Number.isFinite(localAsUtc) || !new Date(localAsUtc).toISOString().startsWith(day)) {
    throw Error('Invalid date: ' + day)
  }

  if (offset) {
    const instant = Date.parse(local + offset)
    if (!Number.isFinite(instant)) throw Error('Invalid offset: ' + offset)
    return instant
  }

  const instant = findInstant(localAsUtc, timeZone)
  if (instant === undefined) throw Error('Invalid local time: ' + value)
  return instant
}

/**
 * timeZone での現地時刻が目的の時刻と一致する瞬間を探す。
 * オフセットは瞬間ごとに変わるので、ずれを足し戻しながら近づける。
 * 夏時間の開始で飛ばされる時刻は存在しないため、収束せず undefined になる。
 */
function findInstant(localAsUtc: number, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'medium',
    hourCycle: 'h23',
  })
  // フォーマット結果は秒単位なので、比較する側もミリ秒を切り捨てる。
  const target = Math.floor(localAsUtc / 1000) * 1000

  let instant = localAsUtc
  for (let attempt = 0; attempt < 4; attempt++) {
    const actual = Date.parse(formatter.format(instant).replace(' ', 'T') + 'Z')
    if (actual === target) return instant
    instant += target - actual
  }
  return undefined
}
