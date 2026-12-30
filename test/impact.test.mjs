import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeBox, ready, GRAVITY } from '../src/physics.ts'

await ready

test('impacts are silent during free flight and sustained contact', t=>{
  const hits=[]
  const box=makeBox((speed,side)=>hits.push({speed,side}))
  t.after(()=>box.dispose())
  const down={x:0,y:-GRAVITY,z:0}
  box.stick.setRotation({x:0,y:0,z:0,w:1},true)
  for(let i=0;i<5;i++) box.step(down,{x:0,y:-2.8*GRAVITY,z:0})
  assert.equal(hits.length,0)
  for(let i=0;i<120;i++) box.step(down)
  assert.ok(hits.length>0 && hits[0].speed>3)
  assert.equal(hits[0].side,false)
  hits.length=0
  for(let i=0;i<240;i++) box.step(down)
  assert.equal(hits.length,0)
})

test('a lateral shake registers a side hit and resetting is silent', t=>{
  const hits=[]
  const box=makeBox((speed,side)=>hits.push({speed,side}))
  t.after(()=>box.dispose())
  const zero={x:0,y:0,z:0}
  for(let i=0;i<40;i++) box.step(zero,{x:GRAVITY,y:0,z:0})
  assert.ok(hits.some(hit=>hit.side && hit.speed>0))
  hits.length=0
  box.reset()
  for(let i=0;i<30;i++) box.step(zero)
  assert.equal(hits.length,0)
})
