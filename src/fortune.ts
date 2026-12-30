import ranks from './fortunes.json' with { type: 'json' }

function normalRank(centiseconds: number) {
  let rank = ranks[0].rank
  for (const entry of ranks) {
    if (centiseconds < entry.fromSeconds * 100) break
    rank = entry.rank
  }
  return rank
}

export function scoreFortune(clearMs: number, hard = false) {
  // Truncate at the same precision used for display so a time just below
  // a boundary never appears to belong to the slower rank.
  const centiseconds = Math.floor(clearMs / 10)
  const rank = hard ? '大大吉' : normalRank(centiseconds)
  const minutes = Math.floor(centiseconds / 6000)
  const seconds = ((centiseconds % 6000) / 100).toFixed(2)
  const time = minutes === 0
    ? seconds
    : `${String(minutes).padStart(2, '0')}:${seconds.padStart(5, '0')}`
  return { rank, time, hard }
}

export type Fortune = ReturnType<typeof scoreFortune>

export function shareTitle(hard:boolean) {
  return hard ? 'れおみくじ2027(ハード)' : 'れおみくじ2027'
}

export function shareText({rank,time,hard}: Fortune) {
  return shareTitle(hard)+' | 結果は'+rank+'でした！ ('+time+')'
}
