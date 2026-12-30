import wood from './wood.wav'

// Eight 125 ms cuts from the same wooden box, light taps followed by firm hits.
const TAKE = .125

export function sound() {
  let audio: AudioContext | undefined
  let bank: AudioBuffer | undefined
  let previous = -1, last = -1
  const bytes = fetch(wood).then(r=>r.ok ? r.arrayBuffer() : undefined).catch(()=>undefined)

  function unlock() {
    try {
      if (!audio) {
        const ctx = audio = new AudioContext({latencyHint:'interactive'})
        void bytes.then(async data=>{
          if (data && ctx.state !== 'closed') bank = await ctx.decodeAudioData(data)
        }).catch(()=>{})
      }
      void audio.resume().catch(()=>{})
    } catch { /* Play silently when audio is unavailable. */ }
  }

  function knock(speed:number, side:boolean) {
    if (!audio || !bank || audio.state !== 'running') return
    const now = audio.currentTime
    if (now - last < .045) return
    last = now
    const strength = Math.min(1, speed / 7)
    const group = speed < 2.7 ? 0 : 4
    let take = group + Math.floor(Math.random()*4)
    if (take === previous) take = group + (take - group + 1) % 4
    previous = take

    const hit = audio.createBufferSource()
    hit.buffer = bank
    hit.playbackRate.value = side ? 1.06 : .97
    const level = audio.createGain()
    level.gain.value = .38 * strength ** .85
    hit.connect(level).connect(audio.destination)
    hit.start(now, take * TAKE, TAKE)
  }

  return { unlock, knock, dispose(){ void audio?.close() } }
}
