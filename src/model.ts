import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadPacked } from './packed.ts'
import hardwareUrl from './hardware.bin?url'
import { APOTHEM, FLOOR, HOLE, LID, RADIUS, STEM, TOP, lidMesh } from './physics.ts'

const TAU = Math.PI * 2
const wood = (color: string, map: T.Texture) =>
  new T.MeshStandardMaterial({color, map, roughness: .64})

function mesh(parent: T.Object3D, shape: T.BufferGeometry, mat: T.Material, x=0,y=0,z=0) {
  const m = new T.Mesh(shape, mat)
  m.position.set(x,y,z)
  parent.add(m)
  return m
}

function texture(draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = el.height = 512
  draw(el.getContext('2d')!)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// A continuous grain along the length of the boards
function grain() {
  return texture(c => {
    let seed = 37
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
    c.fillStyle = '#ffeed2'
    c.fillRect(0,0,512,512)
    for(let i=0; i<840; i++) {
      const x = rnd()*540-14
      c.beginPath()
      const f = .1 + rnd()*.6
      for(let y=0; y<=520; y+=4) {
        const knots = Math.exp(-((x-155)**2/2200+(y-290)**2/14000))
        c.lineTo(x+Math.sin(y*.016+x*.02)*5 + f*Math.sin(y*.066+x*.03) + (x-155)*knots*.6,y)
      }
      c.strokeStyle = i%4 === 0 ? 'rgba(255,255,250,.34)' : 'rgba(130,62,6,'+rnd()*.23+')'
      c.lineWidth = .25 + rnd()**3*2.6
      c.stroke()
    }
  })
}

function shade() {
  return texture(c => {
    const g = c.createRadialGradient(256,256,0,256,256,256)
    g.addColorStop(0,'#371c0bd9')
    g.addColorStop(.42,'#4e240d70')
    g.addColorStop(1,'#70350800')
    c.fillStyle = g
    c.fillRect(0,0,512,512)
  })
}

function tassel(parent: T.Group, gold: T.Material) {
  const group = new T.Group()
  parent.add(group)
  group.position.set(.91,1.91,.16)
  const silk = new T.MeshStandardMaterial({color:0xc72110, roughness:.53})
  const dark = new T.MeshStandardMaterial({color:0x901307, roughness:.54})
  const cord = (pts:number[][], r:number, mat:T.Material) =>
    mesh(group, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),32,r,9),mat)
  for(const side of [-1,1]) {
    cord([[-.08,0,0],[.09,.015,.01],[.18,-.16,side*.038],[.17,-.42,side*.036],
      [.16,-.56,.04],[.16+side*.17,-.47,.065],[.16+side*.2,-.61,.08],
      [.16+side*.05,-.62,.09],[.16,-.71,.07]],.024,silk)
  }
  mesh(group,new T.SphereGeometry(.076,18,12),gold,.16,-.575,.11)
  mesh(group,new T.SphereGeometry(.082,18,12),silk,.16,-.76,.077)
  mesh(group,new T.CylinderGeometry(.08,.084,.062,24),gold,.16,-.827,.077)
  mesh(group,new T.CylinderGeometry(.07,.111,.53,28),silk,.16,-1.115,.077)
  // Nearly straight strands need fewer segments. Batch them by silk colour.
  const strands: T.TubeGeometry[][] = [[],[]]
  for(let i=0;i<25;i++) {
    const a=i*TAU/25
    const points = [.067,.09,.11].map((r,j)=>new T.Vector3(.16+r*Math.sin(a),-.85-.267*j+.01*Math.cos(i*17)*j,.077+r*Math.cos(a)))
    strands[i%3===0?0:1].push(new T.TubeGeometry(new T.CatmullRomCurve3(points),6,.012,9))
  }
  mesh(group,mergeGeometries(strands[0]),dark)
  mesh(group,mergeGeometries(strands[1]),silk)
  return group
}

export async function buildModel(scene: T.Scene) {
  const hardware = loadPacked(hardwareUrl)
  const box = new T.Group()
  scene.add(box)
  const map = grain()
  const gold = new T.MeshStandardMaterial({ color:0xffbd49, metalness:.48, roughness:.25 })
  const iron = new T.MeshStandardMaterial({ color:0x31201b, metalness:.29, roughness:.38 })
  const red = new T.MeshStandardMaterial({color:0xe22612,roughness:.32})
  const pale = wood('#ffcf88',map)
  // assets/pack-hardware.mjs stores just the two meshes used by the box.
  const data = await hardware
  let offset = 0
  for (const material of [iron, gold]) {
    const [length, count] = new Uint32Array(data, offset, 2)
    const translation = new Float32Array(data, offset + 8, 3)
    offset += 20
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(data,offset,length),3))
    offset += length * 4
    if (count) geometry.setIndex(new T.BufferAttribute(new Uint16Array(data,offset,count),1))
    offset += count * 2
    geometry.computeVertexNormals()
    const part = mesh(box,geometry,material)
    part.scale.setScalar(10)
    part.position.fromArray(translation).multiplyScalar(10)
  }

  const panels: T.MeshStandardMaterial[] = []
  const edges: T.MeshStandardMaterial[] = []
  // The lid and base each have their own vertical faces. Meet them at the
  // inner edges so the panels never compete with those faces for depth.
  const panelHeight = LID - FLOOR
  const panelY = (LID + FLOOR) / 2
  for (let i=0; i<6; i++) {
    const a = i*TAU/6
    const panel = wood(i%2 ? '#eda356' : '#ffc674',map)
    panels.push(panel)
    panel.side=T.DoubleSide
    const pane = mesh(box,new T.PlaneGeometry(1,panelHeight),panel,APOTHEM*Math.cos(a),panelY,-APOTHEM*Math.sin(a))
    pane.rotation.y = a + Math.PI/2
    const trim = wood('#e3a259',map)
    edges.push(trim)
    const edge = mesh(box,new T.BoxGeometry(.023,3.99,.034),trim,Math.sin(a),0,Math.cos(a))
    edge.rotation.y=a
  }

  mesh(box,new T.CylinderGeometry(1,1,FLOOR+2,6),pale,0,FLOOR/2-1,0)
  const { vertices, triangles } = lidMesh()
  const lid = new T.BufferGeometry()
  lid.setAttribute('position',new T.BufferAttribute(vertices,3))
  lid.setIndex(new T.BufferAttribute(triangles,1))
  const flat = lid.toNonIndexed()
  flat.computeVertexNormals()
  const pos = flat.getAttribute('position')
  const uv = []
  const colors = []
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), z=pos.getZ(i)
    uv.push(.5+x*.5,.5+z*.5)
    const bore = Math.hypot(x-HOLE.x,z-HOLE.z)<HOLE.r+.001
    const shade = bore && Math.abs(flat.getAttribute('normal').getY(i))<.1 ? .075 : 1
    colors.push(shade,shade,shade)
  }
  flat.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  flat.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const lidMat = wood('#f5c278',map)
  lidMat.vertexColors = true
  function setOpaque(opaque:boolean) {
    for (const panel of panels) {
      panel.transparent = !opaque
      panel.opacity = opaque ? 1 : .27
      panel.depthWrite = opaque
      panel.needsUpdate = true
    }
    for (const edge of edges) {
      edge.transparent = !opaque
      edge.opacity = opaque ? 1 : .64
      edge.needsUpdate = true
    }
    lidMat.transparent = !opaque
    lidMat.opacity = 1
    lidMat.needsUpdate = true
  }
  setOpaque(false)
  mesh(box,flat,lidMat).renderOrder=2
  const outerRim = new T.Group(), innerRim = new T.Group()
  box.add(outerRim,innerRim)
  for (const [r,t,mat] of [[HOLE.r+.013,.014,iron],[HOLE.r+.035,.008,gold],[HOLE.r+.058,.009,red]] as const) {
    const ring = new T.TorusGeometry(r,t,10,64)
    mesh(outerRim,ring,mat,HOLE.x,TOP+.003,HOLE.z).rotation.x = Math.PI/2
    mesh(innerRim,ring,mat,HOLE.x,LID-.003,HOLE.z).rotation.x = Math.PI/2
  }

  // Leave the bore visible next to the plum crest.
  const crest = texture(c=>{
    c.translate(256,256)
    c.fillStyle = c.strokeStyle = '#bc2615'
    c.lineWidth=10
    c.beginPath()
    c.arc(0,0,232,0,TAU)
    c.stroke()
    for(let i=0;i<5;i++){
      c.rotate(TAU/5)
      c.beginPath()
      c.arc(0,-117,81,0,TAU)
      c.fill()
    }
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<10;i++){
      c.rotate(TAU/10)
      c.beginPath()
      c.moveTo(0,0)
      c.lineTo(0,-95)
      c.stroke()
      c.beginPath()
      c.arc(0,-98,11,0,TAU)
      c.fill()
    }
  })
  mesh(box,new T.PlaneGeometry(.60,.60),new T.MeshBasicMaterial({map:crest,alphaTest:.45}),-.30,TOP+.006,.12).rotation.x=-Math.PI/2
  tassel(box,gold)
  const stick = new T.Group()
  box.add(stick)
  const bamboo = wood('#ffd384',map)
  mesh(stick,new T.CylinderGeometry(RADIUS,RADIUS,2*STEM,24),bamboo)
  mesh(stick,new T.SphereGeometry(RADIUS,24,16),bamboo,0,-STEM)
  mesh(stick,new T.SphereGeometry(RADIUS,24,16),red,0,STEM)
  for (const [y,h,m] of [[STEM-.2,.4,red],[STEM-.42,.04,gold],[STEM-.49,.038,red],
    [-STEM+.14,.04,red],[-STEM+.21,.018,red]] as const) {
    mesh(stick,new T.CylinderGeometry(RADIUS+.002,RADIUS+.002,h,24),m,0,y)
  }
  const shadowMap = shade()
  const contact = mesh(box,new T.PlaneGeometry(.56,.56),
    new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}),0,FLOOR+.002)
  contact.rotation.x=-Math.PI/2
  const shadow = mesh(scene,new T.PlaneGeometry(3.32,.47),
    new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.35,depthWrite:false}),0,-2.42,-2)
  return { stick, contact, shadow, lidMat, outerRim, innerRim, setOpaque }
}
