import { test } from 'node:test'
import assert from 'node:assert/strict'
import { controls } from '../src/input.ts'

test('starting a draw keeps the current screen upright and only compensates subsequent turns', async t=>{
  const orientation = new EventTarget()
  const page = { dataset:{} }
  const canvas = Object.assign(new EventTarget(), {closest:()=>page})
  const browser = Object.assign(new EventTarget(), {
    isSecureContext:true, DeviceOrientationEvent:{}, DeviceMotionEvent:{}, setTimeout
  })
  const globals = {window:browser, screen:{orientation}, navigator:{maxTouchPoints:5}, document:{hidden:false}}
  let input
  t.after(()=>input?.dispose())
  for (const [key,value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if (original) Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  input = controls(canvas,()=>{},()=>{})
  for (const [angle,beta,gamma] of [[90,0,-90],[270,0,90],[0,90,0],[180,-90,0]]) {
    orientation.angle=angle
    await input.start()
    const pose = (b,g)=>browser.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:b,gamma:g}))
    pose(beta,gamma)
    assert.equal(page.dataset.turn,undefined)
    assert.ok(input.read().y < -.99)
    browser.dispatchEvent(Object.assign(new Event('devicemotion'),{
      acceleration:{x:gamma/10,y:-beta/10,z:0}
    }))
    assert.ok(input.shake(performance.now()).y > .8)
    orientation.angle=(angle+90)%360
    orientation.dispatchEvent(new Event('change'))
    assert.equal(page.dataset.turn,'90')
    pose(-beta,-gamma)
    assert.ok(input.read().y > .99)
    orientation.angle=angle
    orientation.dispatchEvent(new Event('change'))
    assert.equal(page.dataset.turn,undefined)
    input.stop()
  }

  const pose = (beta,gamma)=>browser.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta,gamma}))
  // Desktop Safari UA on an iPad locked in portrait. Simulate both signs of
  // the discrepancy, including a flat sample before the first usable reading.
  Object.assign(navigator,{platform:'MacIntel',userAgent:'Mozilla/5.0 (Macintosh)'})
  for (const angle of [90,270,0]) {
    orientation.angle=angle
    await input.start()
    pose(0,0)
    pose(70,0)
    assert.ok(input.read().y < -.9)
    assert.ok(Math.abs(input.read().x)<.001)
    pose(60,30)
    assert.ok(input.read().x > .2 && input.read().z < -.4)
    pose(0,-89)
    assert.ok(input.read().x < -.99)
    pose(-90,0)
    assert.ok(input.read().y > .99)
    browser.dispatchEvent(Object.assign(new Event('devicemotion'),{acceleration:{x:9,y:0,z:0}}))
    assert.ok(input.shake(performance.now()).x < -.8)
    assert.equal(page.dataset.turn,undefined)
    input.stop()
  }
  // Other iPads expose the quarter turn on the sensor side instead.
  Object.assign(navigator,{platform:'iPad',userAgent:'iPad'})
  for (const sign of [1,-1]) {
    orientation.angle=0
    await input.start()
    pose(0,sign*80)
    assert.ok(input.read().y < -.98)
    pose(-sign*20,sign*80)
    assert.ok(input.read().x > .3)
    pose(0,-sign*80)
    assert.ok(input.read().y > .98)
    input.stop()
  }
})
