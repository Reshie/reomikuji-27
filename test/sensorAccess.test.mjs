import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requestSensorAccess } from '../src/sensorAccess.ts'

test('the guide requests both sensors during the tap and Start reuses the decision', async t=>{
  const calls = []
  let answer
  globalThis.window = {
    DeviceOrientationEvent:{requestPermission(){
      calls.push('orientation')
      return new Promise(resolve=>{answer=resolve})
    }},
    DeviceMotionEvent:{requestPermission(){
      calls.push('motion')
      return Promise.resolve('denied')
    }}
  }
  t.after(()=>{ delete globalThis.window })
  const guide = requestSensorAccess()
  assert.deepEqual(calls,['orientation','motion'])
  assert.equal(requestSensorAccess(),guide)
  answer('granted')
  assert.deepEqual(await guide,[true,false])
  assert.deepEqual(await requestSensorAccess(),[true,false])
  assert.equal(calls.length,2)
})
