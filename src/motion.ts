import { Vector3 } from 'three'
import type { Point } from './physics.ts'

const EARTH_G = 9.80665
const NOISE = .45 // m/s²
const MAX_G = 2.8
const MAX_AGE = 80 // ms

type Sample = Pick<DeviceMotionEvent, 'acceleration' | 'accelerationIncludingGravity'>
function valid(v: DeviceMotionEventAcceleration | null): v is Point {
  return !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
}

// Report the apparent acceleration inside the moving box in units of g.
// Orientation and camera tracking remain independent of linear acceleration.
export function motionSensor() {
  const force = new Vector3()
  const reference = new Vector3()
  let sign = 0
  let last = -Infinity

  function reset() {
    force.setScalar(0)
    sign = 0
    last = -Infinity
  }
  function sample(event: Sample, down: Point, now: number) {
    const linear = event.acceleration
    const total = event.accelerationIncludingGravity
    const hasLinear = valid(linear)
    const hasTotal = valid(total)
    last = now

    // Resolve opposite accelerometer conventions from the gravity component.
    // Calibrate once so a strong shake cannot switch the sign mid-draw.
    if (!sign && hasTotal) {
      reference.copy(total)
      if (hasLinear) reference.sub(linear)
      const along = reference.dot(down)
      if (Math.abs(reference.length()-EARTH_G)<1.5 && Math.abs(along)>8)
        sign = along < 0 ? 1 : -1
    }
    if (hasLinear) {
      force.copy(linear).multiplyScalar(-(sign || 1))
    } else if (hasTotal && sign) {
      // Remove gravity already supplied by the tilt sensor.
      force.copy(total).multiplyScalar(-sign).addScaledVector(reference.copy(down),-EARTH_G)
    } else {
      force.setScalar(0)
      return
    }
    const magnitude = force.length()
    const strength = Math.min(MAX_G, Math.max(0,magnitude-NOISE)/EARTH_G)
    force.multiplyScalar(strength/(magnitude || 1))
  }
  function read(now: number) {
    if (now-last>MAX_AGE) force.setScalar(0)
    return force
  }
  return { reset, sample, read }
}
