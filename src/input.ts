import type { Point } from './physics.ts'
import { motionSensor } from './motion.ts'

type Sensor = { requestPermission?: () => Promise<string> }
async function permission(sensor: Sensor | undefined) {
  if (!sensor) return false
  try {
    return !sensor.requestPermission || await sensor.requestPermission() === 'granted'
  } catch { return false }
}

// Gravity in the handset's physical axes. The browser may rotate its viewport
// during a flip. Compensate in the layout only, never re-zero gravity.
export function tilt(beta: number, gamma: number): Point {
  const b = beta * Math.PI / 180, c = gamma * Math.PI / 180
  return { x: Math.cos(b)*Math.sin(c), y: -Math.sin(b), z: -Math.cos(b)*Math.cos(c) }
}

export function controls(canvas: HTMLCanvasElement, hint: (message:string)=>void, onReady:()=>void) {
  const page = canvas.closest('main')!
  const motion = motionSensor()
  let active = false
  let received = false
  let pointer: number | undefined
  let sx=0, sy=0
  let flipped=false
  let timeout=0
  let direction: Point = {x:0,y:-1,z:0}
  function alignScreen() {
    if (!received) return
    const angle = screen.orientation?.angle ?? (window as Window & {orientation?:number}).orientation ?? 0
    page.dataset.turn = String((angle+360)%360)
  }
  function orientation(e: DeviceOrientationEvent) {
    if(!active || e.beta===null || e.gamma===null || !Number.isFinite(e.beta+e.gamma)) return
    if(!received) {
      if (pointer!==undefined || flipped) return
      received=true
      alignScreen()
      onReady()
      hint('スマホを逆さにして棒を出そう')
    }
    direction=tilt(e.beta,e.gamma)
  }
  function acceleration(e: DeviceMotionEvent) {
    if (active && received && !document.hidden) motion.sample(e,direction,performance.now())
  }
  function fallback() {
    onReady()
    hint('上にドラッグして逆さにする')
  }
  async function start() {
    active=true
    received=false
    flipped=false
    motion.reset()
    direction={x:0,y:-1,z:0}
    if (!window.isSecureContext || !window.DeviceOrientationEvent ||
        (!navigator.maxTouchPoints && !matchMedia('(pointer: coarse)').matches)) {
      fallback()
      return
    }
    // Both requests must begin within the start button gesture.
    const [orientationOK,motionOK] = await Promise.all([
      permission(window.DeviceOrientationEvent as Sensor),
      permission(window.DeviceMotionEvent as Sensor)
    ])
    if (!active) return
    if (!orientationOK) return fallback()
    window.addEventListener('deviceorientation',orientation)
    screen.orientation?.addEventListener('change',alignScreen)
    window.addEventListener('orientationchange',alignScreen)
    timeout=window.setTimeout(()=>{ if(!received && !flipped) fallback() },1000)
    if (motionOK) window.addEventListener('devicemotion',acceleration)
  }

  function press(e: PointerEvent) {
    if (!active || received || pointer!==undefined) return
    onReady()
    pointer=e.pointerId
    sx=e.clientX
    sy=e.clientY
    canvas.setPointerCapture(pointer)
  }
  function drag(e: PointerEvent) {
    if (e.pointerId!==pointer) return
    if(!flipped) {
      const fraction=Math.max(0,(sy-e.clientY)/Math.min(82,canvas.clientHeight*.22))
      if(fraction<1) {
        direction=tilt(90-180*fraction,0)
        return
      }
      flipped=true
      sx=e.clientX
      sy=e.clientY
      hint('ドラッグで棒を穴へ')
    }
    const range = Math.min(230,canvas.clientWidth*.46,canvas.clientHeight*.38)
    const x=(e.clientX-sx)/range, z=(e.clientY-sy)/range
    const len=Math.hypot(x,z)
    const a=Math.min(len*1.27,1.45)
    const s=Math.sin(a)/(len || 1)
    direction={x:x*s,y:Math.cos(a),z:z*s}
  }
  function release(e: PointerEvent) {
    if(e.pointerId!==pointer) return
    pointer=undefined
    direction={x:0,y:flipped?1:-1,z:0}
  }
  canvas.addEventListener('pointerdown',press)
  canvas.addEventListener('pointermove',drag)
  canvas.addEventListener('lostpointercapture',release)
  function stop(){
    active=false
    pointer=undefined
    clearTimeout(timeout)
    motion.reset()
    window.removeEventListener('devicemotion',acceleration)
    window.removeEventListener('deviceorientation',orientation)
    screen.orientation?.removeEventListener('change',alignScreen)
    window.removeEventListener('orientationchange',alignScreen)
    delete page.dataset.turn
  }
  return { start, stop, read:()=>direction, shake:motion.read, dispose(){
    stop()
    canvas.removeEventListener('pointerdown',press)
    canvas.removeEventListener('pointermove',drag)
    canvas.removeEventListener('lostpointercapture',release)
  }}
}
