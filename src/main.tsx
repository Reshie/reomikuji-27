import {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import type {game} from './game.ts'
import mobileQR from './mobile-qr.svg'
import './style.css'
import {scoreFortune, type Fortune} from './fortune.ts'
import {Result} from './Result.tsx'

const debug = import.meta.env.DEV && new URLSearchParams(location.search).get('debug') === '1'
if (debug) void import('./debug.css')
const unlockKey = 'reomikuji-2027:hard-unlocked'
const guideKey = 'reomikuji-2027:guide-seen'
// iPadOS can use the desktop Safari user agent.
const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (/Mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1)
const mobile = appleMobile || /Android|Mobile/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches && !/Windows|CrOS/i.test(navigator.userAgent))

function savedFlag(key:string) {
  try { return localStorage.getItem(key) === '1' }
  catch { return false }
}

function Backdrop() {
  return <div className="art" aria-hidden="true">
    <svg width="0" height="0" style={{position:'absolute'}}>
      <defs>
        <g id="plum">
          {[0,72,144,216,288].map(a=><circle key={a} transform={`rotate(${a})`} cy="-12.8" r="10.8"/>)}
          <circle r="3.5" fill="#ffdfa4"/>
          {Array.from({length:10},(_,i)=><g key={i} transform={`rotate(${36*i+7})`}>
            <path d="M0 0V-10.8" stroke="#ffe5a8" strokeWidth="1.2"/>
            <circle cy="-11.2" r="1.25" fill="#fff3c7"/>
          </g>)}
        </g>
        <g id="branch">
          <path fill="#af8138" d="M-8 118L37 90 64 61 90 49 127 16 123 24 93 52 68 65 41 94 12 119 -8 136ZM34 95L46 42 60 21 50 44 41 91ZM62 66L112 60 166 38 114 64 69 70ZM129 57L161 55 188 62 158 57 126 60Z" />
          <use href="#plum" transform="translate(39 92) rotate(20) scale(1.38)" fill="#c73423"/>
          <use href="#plum" transform="translate(53 37) scale(.74)" fill="#ddaa52"/>
          <use href="#plum" transform="translate(94 49) rotate(-15)" fill="#e64b32"/>
          <use href="#plum" transform="translate(147 55) scale(.66)" fill="#cc3928"/>
          <ellipse cx="118" cy="22" rx="6" ry="9" transform="rotate(49 118 22)" fill="#dc442a"/>
          <circle cx="167" cy="38" r="5.5" fill="#e5ac53"/>
          <circle cx="184" cy="61" r="4.1" fill="#c73621"/>
          <path fill="#e2a544" d="M79 110Q88 94 96 103Q98 114 79 110M139 96Q123 96 125 85Q132 77 139 96"/>
        </g>
        <g id="haze" fill="none" stroke="#d3a860" strokeLinecap="round">
          <path strokeWidth="5" d="M-4 48H93M112 48H132M45 64H170M60 32H85M-5 80H69M146 80H154"/>
          <path strokeWidth="1.3" d="M0 39H68M12 56H162M20 73H112M89 87H126"/>
        </g>
      </defs>
    </svg>
    <svg className="twig a" viewBox="0 0 210 160"><use href="#branch"/></svg>
    <svg className="twig b" viewBox="0 0 210 160"><use href="#branch"/></svg>
    <svg className="cloud c" viewBox="0 0 190 120"><use href="#haze"/></svg>
    <svg className="cloud d" viewBox="0 0 190 120"><use href="#haze"/></svg>
    {Array.from({length:48},(_,i)=>{
      const t = i * 2077.95
      const edge = .5 + .48 * Math.cos(t)
      return <i key={i} style={{left:(i%2?1:99)+(i%2?1:-1)*edge*28+'%',
        top:50+Math.sin(9*t)*49+'%',transform:`rotate(${t}deg) scale(${.3+.76*edge})`}}/>
    })}
  </div>
}

function Title({hard=false}) {
  return <div className="heading">
    <h1>れおみくじ</h1><span>二〇二七</span>
    {hard && <div className="mode-caption">(ハードモード)</div>}
  </div>
}

function Desktop(){
  return <main>
    <Backdrop/>
    <header><Title/></header>
    <section className="guide">
      <img src={mobileQR} alt="スマホ用QRコード" />
      <p>スマホでアクセスしてください</p>
    </section>
  </main>
}

function Guide(){
  return <section className="guide" aria-label="はじめに">
    <p>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M39 13a18 18 0 1 0 2 18M39 5v9h-9"/>
        <rect x="17" y="22" width="14" height="11" rx="2"/>
        <path d="M20 22v-4a4 4 0 0 1 8 0v4"/>
      </svg>
      画面の自動回転を<br/><strong>オフ</strong>にしてください
    </p>
    {appleMobile && <p>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <g transform="rotate(16 24 24)">
          <rect x="14" y="6" width="20" height="36" rx="4"/>
          <path d="M21 37h6"/>
        </g>
        <path d="M6 24a18 18 0 0 1 7-14M42 24a18 18 0 0 1-7 14"/>
      </svg>
      端末の動きと向きへのアクセスを<br/>求められたら<strong>「許可」</strong>を選んでください
    </p>}
  </section>
}

function App(){
  const [guide,setGuide] = useState(()=>!debug && !savedFlag(guideKey))
  function dismissGuide(){
    try { localStorage.setItem(guideKey,'1') } catch { /* Session only */ }
    setGuide(false)
  }
  const canvas = useRef<HTMLCanvasElement>(null)
  const app = useRef<Awaited<ReturnType<typeof game>>>(null)
  const [state,setState] = useState<'load'|'start'|'play'|'error'|Fortune>('load')
  const result = typeof state === 'object'
  const [message,hint]=useState('')
  const [playing,setPlaying]=useState(false)
  const [hardAccess,setHardAccess]=useState<'locked'|'new'|'unlocked'>(()=>
    savedFlag(unlockKey) ? 'unlocked' : 'locked')
  const unlocked=hardAccess!=='locked'
  const [hard,setHard]=useState(false)
  useEffect(()=>{
    let closed=false
    function finish(clearMs:number, hardMode:boolean) {
      const fortune=scoreFortune(clearMs, hardMode)
      if (!hardMode && fortune.rank==='大吉') {
        const saved=savedFlag(unlockKey)
        setHardAccess(previous=>previous==='locked' && !saved ? 'new' : 'unlocked')
        try { localStorage.setItem(unlockKey,'1') }
        catch { /* Keep the mode available for this page if storage is blocked. */ }
      }
      setState(fortune)
    }
    import('./game.ts').then(async ({game})=>{
      if(closed) return
      const instance = await game(canvas.current!,hint,finish,debug ? setPlaying : undefined)
      if(closed) return instance.dispose()
      app.current=instance
      setState('start')
    }).catch(err=>{
      console.error(err)
      setState('error')
    })
    return ()=>{ closed=true; app.current?.dispose() }
  },[])
  function selectMode(enabled:boolean) {
    app.current?.setHard(enabled)
    setHard(enabled)
  }
  function start() {
    if(state==='error') return location.reload()
    hint('')
    setState('play')
    void app.current?.start()
  }
  function retry() {
    app.current?.returnToStart()
    if (hardAccess==='new') setHardAccess('unlocked')
    setState('start')
  }
  return <>
    <main inert={result} aria-hidden={result}>
      <Backdrop/>
      <header>
        {(guide || state==='start') && <Title hard={hard}/>}
      </header>
      <canvas ref={canvas} hidden={guide} className={result?'done':state} aria-label={hard?'中が見えないおみくじ箱':'半透明のおみくじ箱と一本の棒'}/>
      {guide ? <>
        <Guide/>
        <footer><button onClick={dismissGuide}>確認しました</button></footer>
      </> : !result && <footer aria-live="polite" className={unlocked && state==='start'?'selectable':undefined}>
        {state==='play' ? <p key={message}>{message}</p> :
          <>
            {state==='error' && <p>3Dの表示ができませんでした</p>}
            <button disabled={state==='load'} onClick={start}>
              {{load:'読み込み中',start:'おみくじを引く',error:'再読み込み'}[state]}
            </button>
            {unlocked && state==='start' && <div className="mode-choice" role="radiogroup" aria-label="モード">
              <label><input type="radio" name="mode" checked={!hard} onChange={()=>selectMode(false)}/><span>通常</span></label>
              <label><input type="radio" name="mode" checked={hard} onChange={()=>selectMode(true)}/><span>ハード</span></label>
            </div>}
          </>}
      </footer>}
      {debug && playing && <button className="debug-clear" onClick={()=>app.current?.debugClear?.()}>強制クリア</button>}
    </main>
    {result && <Result fortune={state} justUnlocked={hardAccess==='new'} retry={retry}/>}
  </>
}
createRoot(document.getElementById('root')!).render(mobile || debug ? <App/> : <Desktop/>)
