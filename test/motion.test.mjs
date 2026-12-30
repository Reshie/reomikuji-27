import { test } from 'node:test'
import assert from 'node:assert/strict'
import { motionSensor } from '../src/motion.ts'
import { ready, makeBox, GRAVITY } from '../src/physics.ts'

const up = {x:0,y:1,z:0}
const down = {x:0,y:-1,z:0}
const zero = {x:0,y:0,z:0}
function event(acceleration, accelerationIncludingGravity=null) {
  return {acceleration,accelerationIncludingGravity}
}

test('all three shake axes oppose handset acceleration in either sensor convention',()=>{
  for (const scale of [1,-1]) {
    for (const axis of ['x','y','z']) {
      const sensor = motionSensor()
      const a = {...zero,[axis]:scale*8}
      const total = {...a,y:a.y-scale*9.81}
      sensor.sample(event(a,total),up,10)
      assert.ok(sensor.read(11)[axis]<-.7)
      sensor.sample(event({...zero,[axis]:-scale*4}),up,20)
      assert.ok(sensor.read(21)[axis]>.3 && sensor.read(21)[axis]<.4)
    }
  }
})

test('gravity-only readings do not double gravity when turning the phone over',()=>{
  for (const sign of [1,-1]) {
    const sensor=motionSensor()
    for (const pose of [down,{x:1,y:0,z:0},up]){
      const total={x:-pose.x*9.81*sign,y:-pose.y*9.81*sign,z:0}
      sensor.sample(event(null,total),pose,0)
      assert.equal(sensor.read(0).length(),0)
    }
    sensor.sample(event(null,{x:0,y:-9.81*sign,z:5*sign}),up,20)
    assert.ok(sensor.read(20).z<-.4)
  }
})

test('stationary noise, stale events, missing samples and retries do not leave a force',()=>{
  const sensor=motionSensor()
  for (const reading of [null,{x:null,y:0,z:0},{x:NaN,y:0,z:0},{x:.1,y:.2,z:.1}]) {
    sensor.sample(event(reading),up,0)
    assert.equal(sensor.read(0).length(),0)
  }
  const spike=event({x:200,y:0,z:0})
  sensor.sample(spike,down,10)
  assert.ok(sensor.read(10).length()<=2.81)
  assert.equal(sensor.read(110).length(),0)
  sensor.sample(spike,down,130)
  sensor.reset()
  assert.equal(sensor.read(130).length(),0)
})

test('shaking with fixed orientation displaces the rod without injecting spin in free flight',async()=>{
  await ready
  const box=makeBox()
  try {
    const sensor=motionSensor()
    sensor.sample(event({x:10,y:0,z:0}),up,0)
    const shake=sensor.read(0).clone().multiplyScalar(GRAVITY)
    const start=box.stick.translation().x
    for(let i=0;i<8;i++) box.step({x:0,y:GRAVITY,z:0},shake)
    assert.ok(box.stick.translation().x<start-.04)
    assert.ok(Math.abs(box.stick.angvel().z)<1e-5)
  } finally {box.world.free()}
})
