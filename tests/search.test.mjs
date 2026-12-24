import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { searchBuildings } from '../src/data/search.ts'

const file = JSON.parse(readFileSync(resolve(import.meta.dirname, '../data/buildings.json'), 'utf8'))
const views = file.buildings.map((record) => ({ number: record.number, name: record.name.trim(), record }))
const find = (query) => searchBuildings(views, query).map((building) => building.number)

test('numbers match exactly first, then by prefix', () => {
  assert.deepEqual(find('13'), [13])
  assert.deepEqual(find(' #13 '), [13])
  assert.deepEqual(find('Block 2'), [2, 20, 21])
  assert.equal(find('1')[0], 1)
  assert.deepEqual(find('10'), [])
})

test('names match case-insensitively with aliases from the name itself', () => {
  assert.deepEqual(find('cse'), [13])
  assert.deepEqual(find('MECH'), [2])
  assert.deepEqual(find('it'), [14])
  assert.deepEqual(find('aids'), [3])
  assert.deepEqual(find('ai & ds'), [3])
  assert.deepEqual(find('ec dept'), [9])
  assert.deepEqual(find('mess'), [18])
  assert.deepEqual(find('university'), [20])
})

test('blank and unmatched queries', () => {
  assert.equal(find('').length, 18)
  assert.equal(find('   ')[0], 1)
  assert.deepEqual(find('library'), [])
  assert.deepEqual(find('&*'), [])
})
