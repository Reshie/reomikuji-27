import { useEffect, useRef, useState } from 'react'
import { shareText, shareTitle, type Fortune } from './fortune.ts'
import './result.css'

type Props = { fortune: Fortune, justUnlocked: boolean, retry: () => void }

export function Result({fortune, justUnlocked, retry}: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [status, setStatus] = useState<'ready'|'copied'|'manual'>('ready')
  const text = shareText(fortune)
  const link = new URL(window.location.href)
  link.searchParams.delete('debug')
  const url = link.href
  useEffect(()=>{
    heading.current?.focus({preventScroll:true})
  },[])
  useEffect(()=>{
    if(status !== 'copied') return
    const timer = window.setTimeout(()=>setStatus('ready'),2200)
    return ()=>clearTimeout(timer)
  },[status])

  async function share(){
    if (navigator.share) {
      try {
        await navigator.share({title:shareTitle(fortune.hard), text, url})
        return
      } catch(error) {
        if (error instanceof Error && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text+'\n'+url)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return <section className="result" role="dialog" aria-modal="true" aria-label="おみくじの結果">
    <div className="slip">
      <div className="slip-title">れおみくじ</div>
      {fortune.hard && <div className="mode-caption">(ハードモード)</div>}
      <h1 ref={heading} tabIndex={-1}>{fortune.rank}</h1>
      {justUnlocked && <div className="unlock-notice">ハードモード解放</div>}
      <div className="clear-time">クリアタイム<strong>{fortune.time}</strong></div>
      <div className="slip-actions">
        <button onClick={share} aria-live="polite">
          {status==='copied'?'コピーしました':'シェアする'}
        </button>
        {status==='manual' && <textarea aria-label="共有用のテキスト" readOnly
          value={text+'\n'+url} rows={3} onFocus={event=>event.currentTarget.select()}/>}
        <button onClick={retry}>もう一度引く</button>
      </div>
    </div>
  </section>
}
