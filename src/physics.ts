import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'

export const STEP = 1 / 120
export const GRAVITY = 32
export const APOTHEM = Math.sqrt(3) / 2
export const WALL = .035
export const FLOOR = -1.89
export const LID = 1.80
export const TOP = 2
export const HOLE = { x: .33, z: -.19, r: .14 }
export const RADIUS = .089
export const STEM = 1.425 // half length between the centres of the end caps
export type Point = { x: number, y: number, z: number }

export const ready = RAPIER.init()

// Join the off-centre bore to each edge of the hexagon. Share vertices on
// the top face so a sliding tip does not catch on seams between triangles.
export function lidMesh() {
  const positions: number[] = []
  const indices: number[] = []
  const n = 12
  const corner = (i: number) => [Math.sin(i * Math.PI / 3), Math.cos(i * Math.PI / 3)]
  for (let side = 0; side < 6; side++) {
    const [x1, z1] = corner(side), [x2, z2] = corner(side + 1)
    for (let j = 0; j < n; j++) {
      const x = x1 + (x2 - x1) * j / n, z = z1 + (z2 - z1) * j / n
      const k = HOLE.r / Math.hypot(x - HOLE.x, z - HOLE.z)
      const u = HOLE.x + k * (x - HOLE.x), v = HOLE.z + k * (z - HOLE.z)
      positions.push(x, TOP, z, u, TOP, v, x, LID, z, u, LID, v)
      const a = 4 * (side * n + j), b = (a + 4) % (24 * n)
      indices.push(a,b,b+1, a,b+1,a+1, a+2,b+3,b+2, a+2,a+3,b+3,
        a+1,b+1,b+3, a+1,b+3,a+3, a,a+2,b+2, a,b+2,b)
    }
  }
  return { vertices: new Float32Array(positions), triangles: new Uint32Array(indices) }
}

export function makeBox(onImpact?: (speed:number, side:boolean)=>void) {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  world.timestep = STEP
  world.maxCcdSubsteps = 4
  world.numSolverIterations = 8
  function surface(collider: RAPIER.ColliderDesc) {
    world.createCollider(collider.setFriction(.13).setRestitution(.12))
  }
  const { vertices, triangles } = lidMesh()
  surface(RAPIER.ColliderDesc.trimesh(vertices, triangles, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES))
  surface(RAPIER.ColliderDesc.cuboid(1, .055, 1).setTranslation(0, FLOOR - .055, 0))
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    const d = APOTHEM - WALL / 2
    surface(RAPIER.ColliderDesc.cuboid(WALL / 2, 1.96, .51)
      .setTranslation(d * Math.cos(a), 0, -d * Math.sin(a))
      .setRotation({x:0, y:Math.sin(a / 2), z:0, w:Math.cos(a / 2)}))
  }

  const stick = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setCcdEnabled(true).setCanSleep(false).setLinearDamping(1.6).setAngularDamping(1.6))
  const rod = world.createCollider(RAPIER.ColliderDesc.capsule(STEM, RADIUS)
    .setFriction(.09).setRestitution(.13), stick)

  // Keep the balance point about 30% of the length from the red end.
  const tipMass = .06
  stick.setAdditionalMassProperties(tipMass, {x:0,y:1.39,z:0},
    {x:.196*tipMass,y:.002*tipMass,z:.196*tipMass}, {x:0,y:0,z:0,w:1}, true)

  // Only contact impulses can make a sound. Ignore sustained pressure from gravity.
  const events = onImpact ? new RAPIER.EventQueue(true) : undefined
  if (events) rod.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
  let previousImpact = 0
  function contacts(queue:RAPIER.EventQueue) {
    let strongest = 0, side = false
    queue.drainContactForceEvents(event=>{
      const speed = event.totalForceMagnitude() * STEP / stick.mass()
      if (speed > strongest) {
        strongest = speed
        side = Math.abs(event.maxForceDirection().y) < .7
      }
    })
    if (strongest - previousImpact > .65) onImpact?.(strongest, side)
    previousImpact = strongest
  }

  const last = new Vector3()
  const current = new Vector3()
  const effectiveGravity = new Vector3()
  const spin = new Vector3()
  const delta = new Vector3()
  function reset() {
    previousImpact = 0
    last.set(0,0,0)
    spin.set(0,0,0)
    // Start with the red end on the left, opposite the offset hole.
    stick.setTranslation({x:0, y:-.01, z:0}, true)
    stick.setRotation({x:-.035, y:0, z:.17, w:Math.sqrt(1-.035**2-.17**2)}, true)
    stick.setLinvel({x:0,y:0,z:0}, true)
    stick.setAngvel({x:0,y:0,z:0}, true)
  }
  reset()

  function end(sign: 1 | -1) {
    const { x,y,z,w } = stick.rotation()
    const p = stick.translation()
    return {
      x: p.x + sign * STEM * 2 * (x*y - w*z),
      y: p.y + sign * STEM * (1 - 2 * (x*x + z*z)),
      z: p.z + sign * STEM * 2 * (y*z + w*x)
    }
  }

  function step(gravity: Point, shake?: Point) {
    // Gravity through the centre of mass alone cannot turn a free rod.
    // In the box frame a turn changes the rod's relative angular velocity.
    // Estimate that change from successive gravity vectors and limit spikes.
    current.copy(gravity).multiplyScalar(1/GRAVITY)
    delta.crossVectors(last,current).multiplyScalar(1/STEP).clampLength(0,3)
    delta.sub(spin).multiplyScalar(.1)
    spin.add(delta)
    last.copy(current)
    if (delta.lengthSq() > 1e-12) {
      const v = stick.angvel()
      stick.setAngvel({x:v.x+delta.x,y:v.y+delta.y,z:v.z+delta.z},true)
    }
    // Translation acts on the whole rod, never on the estimate of box rotation.
    world.gravity = shake ? effectiveGravity.copy(gravity).add(shake) : gravity
    world.step(events)
    if (events) contacts(events)
    // The trailing round cap must clear the outside of the upper lid.
    return Math.min(end(1).y, end(-1).y) - RADIUS > TOP
  }

  return { world, stick, reset, step, end, dispose(){
    events?.free()
    world.free()
  }}
}
