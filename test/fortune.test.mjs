import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scoreFortune, shareText } from '../src/fortune.ts'

test('faster times give better fortunes at every cutoff', () => {
  const ranks=['大吉','中吉','吉','小吉','凶','大凶']
  const seconds=[0,10,20,30,45,60]
  for (const [i,limit] of seconds.entries()){
    assert.equal(scoreFortune(limit*1000).rank,ranks[i])
    if(i) assert.equal(scoreFortune(limit*1000-.01).rank,ranks[i-1])
  }
  assert.equal(scoreFortune(3600000).rank,'大凶')
})

test('time on the slip and in the share text stays consistent with the rank',()=>{
  const slip=scoreFortune(9999.99)
  assert.deepEqual(slip,{rank:'大吉',time:'9.99',hard:false})
  assert.deepEqual(scoreFortune(10000),{rank:'中吉',time:'10.00',hard:false})
  assert.equal(shareText(slip),'れおみくじ2027 | 結果は大吉でした！ (9.99)')
})

test('every hard clear earns 大大吉 and keeps the actual time on the slip and share',()=>{
  for (const ms of [0,9999,10000,20000,30000,45000,60000,65079,3600000]) {
    const normal=scoreFortune(ms)
    const hard=scoreFortune(ms,true)
    assert.deepEqual(hard,{rank:'大大吉',time:normal.time,hard:true})
    assert.equal(shareText(hard),'れおみくじ2027(ハード) | 結果は大大吉でした！ ('+normal.time+')')
  }
  assert.equal(shareText(scoreFortune(10000)),'れおみくじ2027 | 結果は中吉でした！ (10.00)')
})

test('minutes appear at one minute without rounding up or wrapping at an hour',()=>{
  assert.deepEqual(scoreFortune(59999.99),{rank:'凶',time:'59.99',hard:false})
  assert.deepEqual(scoreFortune(60000),{rank:'大凶',time:'01:00.00',hard:false})
  const slip=scoreFortune(65079)
  assert.equal(slip.time,'01:05.07')
  assert.equal(shareText(slip),'れおみくじ2027 | 結果は大凶でした！ (01:05.07)')
  assert.equal(scoreFortune(119999).time,'01:59.99')
  assert.equal(scoreFortune(120000).time,'02:00.00')
  assert.equal(scoreFortune(3600000).time,'60:00.00')
})
