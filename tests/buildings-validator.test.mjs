import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import {
  ALLOWED_BUILDING_NUMBERS,
  FORBIDDEN_BUILDING_NUMBERS,
  validateBuildingsData,
} from '../scripts/validate-buildings.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const baseBuildings = JSON.parse(readFileSync(resolve(ROOT, 'data/buildings.json'), 'utf8'))
const baseCampus = JSON.parse(readFileSync(resolve(ROOT, 'data/generated/campus.json'), 'utf8'))

function validInputs() {
  return {
    buildingsFile: structuredClone(baseBuildings),
    campus: structuredClone(baseCampus),
    publicDir: resolve(ROOT, 'public'),
  }
}

function expectError(result, fragment) {
  assert.equal(result.ok, false)
  assert.ok(
    result.errors.some((error) => error.includes(fragment)),
    `Expected an error containing "${fragment}", got:\n${result.errors.join('\n')}`,
  )
}

test('current buildings file and generated campus pass validation', () => {
  const result = validateBuildingsData(validInputs())
  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
  assert.deepEqual(result.stats, {
    entries: 18,
    numbered: 18,
    blankNames: 7,
    unknownFloors: 6,
    photoCount: 0,
    removedCount: 0,
  })
  assert.deepEqual(ALLOWED_BUILDING_NUMBERS, [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 18, 19, 20, 21])
  assert.deepEqual(FORBIDDEN_BUILDING_NUMBERS, [10, 11, 17])
})

test('forbidden numbers 10, 11 and 17 are always rejected', () => {
  for (const number of FORBIDDEN_BUILDING_NUMBERS) {
    const inputs = validInputs()
    inputs.buildingsFile.buildings[0].number = number
    expectError(validateBuildingsData(inputs), `${number} is intentionally unused`)
  }
})

test('numbers must be integers within the approved set and unique', () => {
  const nullNumber = validInputs()
  nullNumber.buildingsFile.buildings[0].number = null
  expectError(validateBuildingsData(nullNumber), 'buildings[0].number: required integer')

  const outOfRange = validInputs()
  outOfRange.buildingsFile.buildings[0].number = 22
  expectError(validateBuildingsData(outOfRange), 'is outside the owner-approved number set')

  const duplicate = validInputs()
  duplicate.buildingsFile.buildings[1].number = duplicate.buildingsFile.buildings[0].number
  expectError(validateBuildingsData(duplicate), 'duplicate number')
})

test('owner-excluded footprints cannot appear and every generated footprint needs an entry', () => {
  const excluded = validInputs()
  excluded.buildingsFile.buildings[17].osm_id = 'way/1067904818'
  const excludedResult = validateBuildingsData(excluded)
  expectError(excludedResult, 'way/1067904818 is excluded by owner decision')
  expectError(excludedResult, 'missing entry for generated footprint way/1067904861')
})

test('floors, names, booleans and unknown fields are validated', () => {
  const badFloors = validInputs()
  badFloors.buildingsFile.buildings[0].floors = 0
  expectError(validateBuildingsData(badFloors), 'must be null or an integer between 1 and 50')

  const fractionalFloors = validInputs()
  fractionalFloors.buildingsFile.buildings[0].floors = 2.5
  expectError(validateBuildingsData(fractionalFloors), 'must be null or an integer between 1 and 50')

  const spacedName = validInputs()
  spacedName.buildingsFile.buildings[0].name = ' Hostel '
  expectError(validateBuildingsData(spacedName), 'must not have leading or trailing whitespace')

  const badRemove = validInputs()
  badRemove.buildingsFile.buildings[0].remove = 'no'
  expectError(validateBuildingsData(badRemove), 'required true or false')

  const extraField = validInputs()
  extraField.buildingsFile.buildings[0].notes = 'unknown field'
  expectError(validateBuildingsData(extraField), 'unknown field')

  const badDefaults = validInputs()
  badDefaults.buildingsFile.defaults.assumedFloors = 0
  expectError(validateBuildingsData(badDefaults), 'defaults.assumedFloors')
})

test('valid public photo metadata and local file pass validation', () => {
  const temp = mkdtempSync(join(tmpdir(), 'jec-world-validator-'))
  try {
    mkdirSync(join(temp, 'photos/01'), { recursive: true })
    writeFileSync(join(temp, 'photos/01/hostel-front.webp'), Buffer.from('test-image'))
    const inputs = validInputs()
    inputs.publicDir = temp
    inputs.buildingsFile.buildings[0].photos = [
      {
        src: 'photos/01/hostel-front.webp',
        alt: 'Front approach to the hostel building',
        caption: 'Seen from the service road',
        credit: 'Owner-supplied, college permission recorded',
        licence: 'Permission for JEC World',
        date: '2026-12-25',
      },
    ]
    const result = validateBuildingsData(inputs)
    assert.deepEqual(result.errors, [])
    assert.equal(result.stats.photoCount, 1)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('photo paths, required metadata, missing files and duplicates are rejected', () => {
  const cases = [
    {
      photo: { src: 'https://example.com/photo.jpg', alt: 'Remote', credit: 'x', licence: 'y' },
      expected: 'must be a relative local path',
    },
    {
      photo: { src: 'photos/../secret.webp', alt: 'Traversal', credit: 'x', licence: 'y' },
      expected: 'must match photos/<folder>/<file>',
    },
    {
      photo: { src: 'photos/01/missing.webp', alt: 'Missing', credit: 'x', licence: 'y' },
      expected: 'file not found at public/photos/01/missing.webp',
    },
    {
      photo: { src: 'photos/01/test.gif', alt: 'Bad extension', credit: 'x', licence: 'y' },
      expected: 'unsupported extension',
    },
    {
      photo: { src: 'photos/01/test.webp', alt: '', credit: 'x', licence: 'y' },
      expected: 'alt: required non-empty description',
    },
    {
      photo: { src: 'photos/01/test.webp', alt: 'Photo', credit: '', licence: 'y' },
      expected: 'credit: required repository credit/permission note',
    },
    {
      photo: { src: 'photos/01/test.webp', alt: 'Photo', credit: 'x', licence: '' },
      expected: 'licence: required permission/licence note',
    },
    {
      photo: { src: 'photos/01/test.webp', alt: 'Photo', credit: 'x', licence: 'y', date: '25-12-2026' },
      expected: 'date: must be YYYY-MM-DD',
    },
  ]

  for (const { photo, expected } of cases) {
    const inputs = validInputs()
    inputs.buildingsFile.buildings[0].photos = [photo]
    expectError(validateBuildingsData(inputs), expected)
  }

  const temp = mkdtempSync(join(tmpdir(), 'jec-world-validator-'))
  try {
    mkdirSync(join(temp, 'photos/01'), { recursive: true })
    writeFileSync(join(temp, 'photos/01/test.webp'), Buffer.from('test-image'))
    const duplicate = validInputs()
    duplicate.publicDir = temp
    const photo = { src: 'photos/01/test.webp', alt: 'Photo', credit: 'x', licence: 'y' }
    duplicate.buildingsFile.buildings[0].photos = [photo, { ...photo }]
    expectError(validateBuildingsData(duplicate), 'duplicate photo path')
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
