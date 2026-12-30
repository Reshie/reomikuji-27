import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { FLOOR, LID, TOP, HOLE, RADIUS, GRAVITY, STEP, makeBox, ready } from '../src/physics.ts'
import { tilt } from '../src/input.ts'

await ready
const box = makeBox()
after(()=>box.world.free())
const down = {x:0,y:-32,z:0}
const up = {x:0,y:32,z:0}

function upright(x) {
  box.reset()
  box.stick.setTranslation({x,y:0,z:HOLE.z}, true)
  box.stick.setRotation({x:0,y:0,z:0,w:1}, true)
}

test('even when aligned with the hole the closed base supports the stick upright',()=>{
  upright(HOLE.x)
  for(let i=0;i<360;i++) assert.equal(box.step(down),false)
  assert.ok(Math.abs(box.end(-1).y-FLOOR-RADIUS)<.01)
})

test('the upper lid catches the tip off-centre and only a full extraction succeeds',()=>{
  upright(HOLE.x+HOLE.r+.025)
  for(let i=0;i<240;i++) assert.equal(box.step(up),false)
  assert.ok(Math.abs(box.end(1).y-LID+RADIUS)<.01)
  upright(HOLE.x)
  let partial=false
  for(let i=0;i<240;i++){
    const done = box.step(up)
    if(done){
      assert.ok(partial)
      assert.ok(box.end(-1).y-RADIUS>TOP)
      return
    }
    if(box.end(1).y>TOP) partial=true
  }
  assert.fail('the bore is obstructed')
})

test('a physical half-turn followed by adjustments can extract the stick',()=>{
  box.reset()
  let seed=42, x=0,z=0,dx=0,dz=0
  const rand=()=> (seed=(1664525*seed+1013904223)>>>0)/4294967296
  for(let i=0;i<=240;i++){
    const v=tilt(90-Math.max(0,i-120)*1.5,0)
    assert.equal(box.step({x:v.x*32,y:v.y*32,z:v.z*32}),false)
  }
  for(let i=0;i<5400;i++){
    if(i%55===0) {dx=rand()*1.14-.57; dz=rand()*1.14-.57}
    x+=(dx-x)*.09
    z+=(dz-z)*.09
    const k=32/Math.hypot(x,z,1)
    if(box.step({x:x*k,y:k,z:z*k})) return
  }
  assert.fail('stick remained in the box')
})

test('the reset tip is on the opposite side and misses the opening on a straight flip',()=>{
  box.reset()
  const tip=box.end(1)
  assert.ok(tip.x<0 && HOLE.x>0)
  assert.ok(Math.hypot(tip.x-HOLE.x,tip.z-HOLE.z)>HOLE.r+RADIUS)
  for(let i=0;i<360;i++) assert.equal(box.step(up),false)
  assert.ok(box.end(1).y<LID)
})

test('reset clears motion and no draw occurs at rest',()=>{
  box.reset()
  assert.equal(box.stick.linvel().y,0)
  assert.equal(box.stick.angvel().x,0)
  for(let i=0;i<600;i++) assert.equal(box.step(down),false)
})

test('gravity follows the physical handset regardless of starting pose',()=>{
  assert.equal(tilt(90,0).y,-1)
  assert.equal(tilt(-90,0).y,1)
  assert.equal(tilt(0,0).z,-1)
  assert.ok(tilt(30,20).x>0)
  assert.ok(tilt(30,-20).x<0)
  assert.ok(tilt(-150,0).y>0)
  assert.ok(tilt(150,0).y<0)
})

test('depth follows the same physical axis on both sides of a flip',()=>{
  for(const gamma of [-25,0,25]){
    for(const beta of [25,65,90,115,155]){
      const a=tilt(beta,gamma), b=tilt(-beta,gamma)
      assert.equal(a.x,b.x)
      assert.equal(a.z,b.z)
      assert.equal(a.y,-b.y)
    }
  }
  for(const [beta,sign] of [[-65,-1],[-115,1]]){
    upright(0)
    const {x,y,z}=tilt(beta,0)
    for(let i=0;i<20;i++) box.step({x:x*32,y:y*32,z:z*32})
    assert.ok((box.end(1).z-HOLE.z)*sign>.1)
  }
})

test('a sideways turn tips the inverted rod in both directions instead of just sliding it',()=>{
  for(const side of [-1,1]){
    upright(0)
    box.stick.setTranslation({x:0,y:0,z:0},true)
    for(let i=0;i<80;i++) box.step(up)
    const target=tilt(-62,90*side)
    let x=0,y=1,peak=0
    const ease=1-Math.exp(-14*STEP)
    for(let i=0;i<60;i++){
      x+=(target.x-x)*ease
      y+=(target.y-y)*ease
      box.step({x:x*GRAVITY,y:y*GRAVITY,z:0})
      const tip=box.end(1), foot=box.end(-1)
      peak=Math.max(peak,Math.atan2(side*(tip.x-foot.x),tip.y-foot.y))
    }
    assert.ok(peak>Math.PI/18, 'the stick should lean at least ten degrees')
  }
})
