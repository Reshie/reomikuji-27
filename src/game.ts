import * as T from 'three'
import { GRAVITY, STEP, FLOOR, LID, HOLE, TOP, STEM, RADIUS, makeBox, ready } from './physics.ts'
import { buildModel } from './model.ts'
import { controls } from './input.ts'
import { sound } from './sound.ts'

const RESULT_DELAY_MS = 1800

export async function game(canvas:HTMLCanvasElement, hint:(s:string)=>void, finish:(clearMs:number, hard:boolean)=>void, playing?:(active:boolean)=>void) {
  const scene = new T.Scene()
  const [model] = await Promise.all([buildModel(scene), ready])
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const camera = new T.OrthographicCamera(-3,3,3,-3,.01,40)
  scene.add(camera)
  let half = 2.82
  const resize = new ResizeObserver(()=>{
    const w=canvas.clientWidth, h=canvas.clientHeight
    if(!w || !h) return
    half = Math.max(2.82,1.71*h/w)
    camera.right=half*w/h
    camera.left=-camera.right
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,2))
    renderer.setSize(w,h,false)
    requestDraw()
  })
  resize.observe(canvas)
  canvas.addEventListener('webglcontextrestored',requestDraw)
  const key = new T.DirectionalLight(0xfff4e3,2.25)
  key.position.set(-4,7,4)
  const rim = new T.DirectionalLight(0xffebce,2.3)
  rim.position.set(3,3,-5)
  scene.add(new T.HemisphereLight(0xfffcf1,0xffe1ce,1.64),key,rim)

  const {stick,shadow,contact,lidMat,outerRim,innerRim} = model
  let hard = false
  function setHard(enabled:boolean) {
    if (phase !== 'idle') return
    hard = enabled
    model.setOpaque(hard)
    requestDraw()
  }
  camera.add(shadow)
  const azimuth=.21, elevation=.39
  let parallaxX=0, parallaxY=0, pitch=elevation
  function view(dt:number, reveal:number) {
    // Orbit the eye a few degrees without moving the model. Keep both ends
    // of the centre line pinned to the same pixels throughout play.
    const ease = 1-Math.exp(-dt*9)
    const strength = reduced.matches || phase!=='play' ? 0 : 1
    parallaxX += (strength*pose.x*.155-parallaxX)*ease
    parallaxY += (strength*pose.z*.115-parallaxY)*ease
    // Cross the side view smoothly as the physical top of the phone
    // passes below horizontal. Keep the angle stable while aiming.
    const inverted = T.MathUtils.smoothstep(pose.y,-.55,.55)
    const targetPitch = elevation*(1-2*inverted)
    pitch += (targetPitch-pitch)*(reduced.matches ? 1 : ease)
    const a = azimuth+parallaxX, e = pitch+parallaxY
    // Show only the facing rim so the translucent lid never suggests two holes.
    outerRim.visible = e >= 0
    innerRim.visible = !hard && !outerRim.visible
    const r = 12*Math.cos(e)
    camera.position.set(r*Math.sin(a),12*Math.sin(e),r*Math.cos(a))
    camera.lookAt(0,0,0)
    const heightScale = Math.cos(e)/Math.cos(elevation)
    camera.top=half*heightScale
    camera.bottom=-camera.top
    // Reframe only after the last end of the stick is fully outside.
    camera.translateY(1.66*reveal)
    camera.zoom=1-.36*reveal
    camera.updateProjectionMatrix()
    shadow.position.y=-2.43*heightScale
    shadow.material.opacity=.3*(1-reveal)
  }
  const sfx = sound()
  const physics = makeBox(sfx.knock)
  const input = controls(canvas,hint,()=>{
    if (phase!=='waiting') return
    startedAt = performance.now()
    previous = startedAt
    phase='play'
    requestDraw()
    playing?.(true)
  })
  const toBox = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),azimuth)
  const pose = new T.Vector3(0,-1,0)
  const poseTarget = new T.Vector3()
  const smoothing = 1-Math.exp(-STEP*14)
  const shake = new T.Vector3()
  const shakeTarget = new T.Vector3()
  const shakeSmoothing = 1-Math.exp(-STEP*55)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let phase:'idle'|'waiting'|'play'|'out'|'done'='idle'
  let previous=0, balance=0, frame=0
  let startedAt=0, clearedAt=0
  function returnToStart() {
    if(phase!=='done') return
    physics.reset()
    pose.set(0,-1,0)
    shake.setScalar(0)
    parallaxX=parallaxY=0
    pitch=elevation
    lidMat.opacity=1
    balance = 0
    phase='idle'
    requestDraw()
  }
  function start() {
    if(phase!=='idle') return
    sfx.unlock()
    phase='waiting'
    return input.start()
  }
  function complete() {
    clearedAt=performance.now()
    phase='out'
    input.stop()
    playing?.(false)
    hint('')
  }
  function debugClear() {
    if(phase!=='play') return
    // Place the whole rod beyond the bore for the normal exit animation.
    physics.stick.setRotation({x:0,y:0,z:0,w:1},true)
    physics.stick.setTranslation({x:HOLE.x,y:TOP+STEM+RADIUS+.01,z:HOLE.z},true)
    complete()
  }
  // Idle, permission and result screens only need drawing when something changes.
  function requestDraw() {
    if (!frame) frame=requestAnimationFrame(draw)
  }
  function draw(ms:number) {
    frame=0
    if(phase==='done') {
      view(0,1)
      renderer.render(scene,camera)
      return
    }
    const dt=T.MathUtils.clamp((ms-previous)/1000,0,.05)
    previous=ms
    if(document.hidden) return requestDraw()
    if(phase==='play') {
      // Gravity always follows the physical handset axes, even when inverted.
      poseTarget.copy(input.read()).applyQuaternion(toBox)
      shakeTarget.copy(input.shake(performance.now())).applyQuaternion(toBox).multiplyScalar(GRAVITY)
      balance+=dt
      while(balance>=STEP) {
        pose.lerp(poseTarget,smoothing)
        shake.lerp(shakeTarget,shakeSmoothing)
        const clear=physics.step({x:pose.x*GRAVITY,y:pose.y*GRAVITY,z:pose.z*GRAVITY}, shake)
        balance-=STEP
        if(clear) {
          complete()
          break
        }
      }
    }
    const out=phase==='out'
    const sinceClear = out ? performance.now()-clearedAt : 0
    if(out && sinceClear>=RESULT_DELAY_MS) {
      phase='done'
      finish(clearedAt-startedAt, hard)
      return
    }
    const reveal = out ? (reduced.matches ? 1 : 1-Math.exp(-sinceClear/100)) : 0
    view(dt,reveal)
    stick.position.copy(physics.stick.translation())
    stick.position.y+=.64*reveal
    stick.quaternion.copy(physics.stick.rotation())
    // Only the normal mode lets the player line up the red end through the lid.
    const tip=physics.end(1)
    const nearLid = T.MathUtils.smoothstep(tip.y,LID-.6,LID-.12)
    const opacity = hard || out || innerRim.visible ? 1 : 1-.46*nearLid
    if (phase==='idle' || phase==='waiting') lidMat.opacity=opacity
    else lidMat.opacity += (opacity-lidMat.opacity)*(1-Math.exp(-dt*12))
    const foot=physics.end(-1)
    contact.position.set(foot.x,FLOOR+.002,foot.z)
    contact.material.opacity=T.MathUtils.clamp(.78-(foot.y-FLOOR)*1.4,0,1)
    contact.visible=!hard && foot.y>FLOOR && !out
    stick.visible=!hard || out || Math.max(tip.y,foot.y)+RADIUS>TOP
    renderer.render(scene,camera)
    if (phase==='play' || out) requestDraw()
  }
  requestDraw()
  return {start,setHard,returnToStart,...(import.meta.env.DEV ? {debugClear} : {}),dispose(){
    cancelAnimationFrame(frame)
    canvas.removeEventListener('webglcontextrestored',requestDraw)
    resize.disconnect()
    sfx.dispose()
    input.dispose()
    physics.dispose()
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh) {
        obj.geometry.dispose()
        obj.material.map?.dispose()
        obj.material.dispose()
      }
    })
    renderer.dispose()
  }}
}
