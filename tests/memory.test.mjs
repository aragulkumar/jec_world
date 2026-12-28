// What the page lets go of once the graphics card has it, and that nothing is lost by it.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { buildBuildingViews, campus, unnumberedStructures } = await import('../src/data/campus.ts')
const { facadeFor } = await import('../src/world/facade.ts')
const { lend } = await import('../src/world/lend.ts')
const { plantsOf } = await import('../src/world/flora/plants.ts')
const THREE = await import('three')

const structures = [...buildBuildingViews(), ...unnumberedStructures]
const rowsOf = ({ attributes, index }) => [...Object.values(attributes), index]
/** What three does with every row of a shape before it draws it for the first time. */
const send = (shape) => rowsOf(shape).forEach((row) => row.onUploadCallback())

test('numbers lent to the graphics card go from the page, and are made again only for whoever asks', () => {
  let made = 0
  const make = () => {
    made += 1
    return { box: new THREE.BoxGeometry(1, 2, 3), ball: new THREE.SphereGeometry(2) }
  }
  const plain = make()
  const shapes = lend(make, ['uv'])
  assert.equal(made, 2)
  const check = () => {
    for (const name of ['box', 'ball']) rowsOf(shapes[name]).forEach((row, i) => assert.deepEqual(row.array, rowsOf(plain[name])[i].array, name))
  }
  check()
  assert.equal(made, 2, 'still here before they are sent')
  assert.ok(shapes.box.boundingSphere && shapes.ball.boundingSphere, 'measured before the numbers go')

  const { uv } = shapes.box.attributes
  for (const shape of Object.values(shapes)) send(shape)
  assert.equal(uv.array.length, plain.box.attributes.uv.array.length)
  assert.equal(shapes.box.attributes.position.count, 24)
  assert.equal(made, 2, 'neither what is kept nor how many there are asks for anything')
  check()
  assert.equal(made, 3, 'all of them made again in one go')
  for (const shape of Object.values(shapes)) send(shape)
  check()
  assert.equal(made, 4, 'and let go again')
})

test('a building can be tapped after its shape has gone to the graphics card', () => {
  const [building] = structures
  const { geometry } = facadeFor(building, 'near')
  const [positions, index] = [geometry.attributes.position.array, geometry.index.array]
  send(geometry)
  assert.equal(geometry.attributes.position.array, positions)
  assert.equal(geometry.index.array, index)
})

test('what stands in the way at a building is the same at every level of detail', () => {
  for (const building of structures) {
    const { obstacles } = facadeFor(building, 'coarse')
    for (const detail of ['fine', 'near']) assert.deepEqual(facadeFor(building, detail).obstacles, obstacles, `${building.id} ${detail}`)
  }
})

test('a plant is no more than a row in a table that all share', () => {
  const plants = plantsOf(campus, structures)
  assert.ok(plants.length > 5000)
  for (const plant of plants) assert.equal(Object.keys(plant).length, 1)
  assert.equal(plantsOf(campus, structures), plants, 'planted once')
})
