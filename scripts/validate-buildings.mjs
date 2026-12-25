#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_BUILDINGS_PATH = resolve(ROOT, 'data/buildings.json')
const DEFAULT_CAMPUS_PATH = resolve(ROOT, 'data/generated/campus.json')
const DEFAULT_PUBLIC_DIR = resolve(ROOT, 'public')

export const ALLOWED_BUILDING_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 18, 19, 20, 21]
export const FORBIDDEN_BUILDING_NUMBERS = [10, 11, 17]
export const PHOTO_EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png', '.avif'])
const OSM_ID_PATTERN = /^(way|relation)\/\d+$/
const PHOTO_SRC_PATTERN = /^photos\/[A-Za-z0-9][A-Za-z0-9._/-]*$/

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function validatePhoto(photo, path, errors, seenSources) {
  if (!isPlainObject(photo)) {
    errors.push(`${path}: must be an object`)
    return
  }

  const allowedKeys = new Set(['src', 'alt', 'caption', 'credit', 'licence', 'date'])
  for (const key of Object.keys(photo)) {
    if (!allowedKeys.has(key)) errors.push(`${path}.${key}: unknown field (allowed: src, alt, caption, credit, licence, date)`)
  }

  if (!isNonEmptyString(photo.src)) {
    errors.push(`${path}.src: required local path under public/photos/`)
  } else {
    const src = photo.src
    if (src.startsWith('/') || src.startsWith('http://') || src.startsWith('https://') || src.includes('\\')) {
      errors.push(`${path}.src: must be a relative local path such as photos/02/front.webp`)
    } else if (!PHOTO_SRC_PATTERN.test(src) || src.includes('..') || src.includes('//')) {
      errors.push(`${path}.src: must match photos/<folder>/<file> with no traversal`)
    } else {
      const extension = src.slice(src.lastIndexOf('.')).toLowerCase()
      if (!PHOTO_EXTENSIONS.has(extension)) {
        errors.push(`${path}.src: unsupported extension (${[...PHOTO_EXTENSIONS].join(', ')})`)
      }
      if (seenSources.has(src)) errors.push(`${path}.src: duplicate photo path already used by ${seenSources.get(src)}`)
      else seenSources.set(src, path)
    }
  }

  if (!isNonEmptyString(photo.alt)) errors.push(`${path}.alt: required non-empty description for accessibility`)
  if (photo.caption !== undefined && typeof photo.caption !== 'string') errors.push(`${path}.caption: must be a string when present`)
  if (!isNonEmptyString(photo.credit)) errors.push(`${path}.credit: required repository credit/permission note (not shown live)`)
  if (!isNonEmptyString(photo.licence)) errors.push(`${path}.licence: required permission/licence note (not shown live)`)
  if (photo.date !== undefined) {
    if (typeof photo.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(photo.date) || Number.isNaN(Date.parse(photo.date))) {
      errors.push(`${path}.date: must be YYYY-MM-DD when present`)
    }
  }
}

export function validateBuildingsData({ buildingsFile, campus, publicDir = DEFAULT_PUBLIC_DIR, exists = existsSync, stat = statSync }) {
  const errors = []
  const warnings = []

  if (!isPlainObject(buildingsFile)) {
    return { ok: false, errors: ['data/buildings.json: root must be an object with defaults and buildings'], warnings, stats: null }
  }
  if (!isPlainObject(campus)) {
    return { ok: false, errors: ['data/generated/campus.json: missing or invalid generated campus data'], warnings, stats: null }
  }

  const allowedKeys = new Set(['defaults', 'buildings'])
  for (const key of Object.keys(buildingsFile)) {
    if (!allowedKeys.has(key)) errors.push(`data/buildings.json.${key}: unknown top-level field (allowed: defaults, buildings)`)
  }

  const assumedFloors = buildingsFile.defaults?.assumedFloors
  if (!Number.isInteger(assumedFloors) || assumedFloors < 1 || assumedFloors > 20) {
    errors.push('defaults.assumedFloors: required integer between 1 and 20 (owner-approved default is 3)')
  }

  if (!Array.isArray(buildingsFile.buildings)) {
    return { ok: false, errors: [...errors, 'buildings: required array'], warnings, stats: null }
  }

  const geometryIds = new Set((campus.buildings ?? []).map((building) => building.id))
  const excludedIds = new Set(campus.meta?.counts?.excludedBuildings ?? [])
  const entries = buildingsFile.buildings
  const seenNumbers = new Map()
  const seenOsmIds = new Map()
  const seenPhotoSources = new Map()
  let blankNames = 0
  let unknownFloors = 0
  let photoCount = 0
  let removedCount = 0

  if (excludedIds.size !== 2) {
    warnings.push(`Expected 2 owner-excluded footprints in generated metadata, found ${excludedIds.size}`)
  }

  entries.forEach((entry, index) => {
    const path = `buildings[${index}]`
    if (!isPlainObject(entry)) {
      errors.push(`${path}: must be an object`)
      return
    }

    const entryKeys = new Set(['number', 'remove', 'name', 'osm_id', 'floors', 'photos'])
    for (const key of Object.keys(entry)) {
      if (!entryKeys.has(key)) errors.push(`${path}.${key}: unknown field (allowed: number, remove, name, osm_id, floors, photos)`)
    }

    if (typeof entry.number !== 'number' || !Number.isInteger(entry.number)) {
      errors.push(`${path}.number: required integer (numbers 10, 11 and 17 are never allowed)`)
    } else {
      if (FORBIDDEN_BUILDING_NUMBERS.includes(entry.number)) {
        errors.push(`${path}.number: ${entry.number} is intentionally unused and must never be assigned`)
      } else if (!ALLOWED_BUILDING_NUMBERS.includes(entry.number)) {
        errors.push(`${path}.number: ${entry.number} is outside the owner-approved number set`)
      }
      if (seenNumbers.has(entry.number)) errors.push(`${path}.number: duplicate number ${entry.number} (also at buildings[${seenNumbers.get(entry.number)}])`)
      else seenNumbers.set(entry.number, index)
    }

    if (typeof entry.remove !== 'boolean') errors.push(`${path}.remove: required true or false`)
    if (typeof entry.name !== 'string') {
      errors.push(`${path}.name: required string (may be empty until the owner supplies a name)`)
    } else if (entry.name !== entry.name.trim()) {
      errors.push(`${path}.name: must not have leading or trailing whitespace`)
    } else if (entry.name.length === 0) {
      blankNames += 1
    } else if (entry.name.length > 120) {
      errors.push(`${path}.name: must be 120 characters or fewer`)
    }

    if (typeof entry.osm_id !== 'string' || !OSM_ID_PATTERN.test(entry.osm_id)) {
      errors.push(`${path}.osm_id: required OSM id such as way/1067904821 or relation/14231040`)
    } else {
      if (seenOsmIds.has(entry.osm_id)) errors.push(`${path}.osm_id: duplicate osm_id ${entry.osm_id}`)
      else seenOsmIds.set(entry.osm_id, index)
      if (excludedIds.has(entry.osm_id)) {
        errors.push(`${path}.osm_id: ${entry.osm_id} is excluded by owner decision and must not appear`)
      } else if (!geometryIds.has(entry.osm_id)) {
        errors.push(`${path}.osm_id: ${entry.osm_id} has no generated footprint`)
      }
    }

    if (entry.floors === null) {
      unknownFloors += 1
    } else if (!Number.isInteger(entry.floors) || entry.floors < 1 || entry.floors > 50) {
      errors.push(`${path}.floors: must be null or an integer between 1 and 50`)
    }

    if (!Array.isArray(entry.photos)) {
      errors.push(`${path}.photos: required array (use [] until photos are supplied)`)
    } else {
      entry.photos.forEach((photo, photoIndex) => {
        photoCount += 1
        validatePhoto(photo, `${path}.photos[${photoIndex}]`, errors, seenPhotoSources)
      })
    }

    if (entry.remove === true) removedCount += 1
  })

  for (const number of ALLOWED_BUILDING_NUMBERS) {
    if (!seenNumbers.has(number)) errors.push(`buildings: missing required building number ${number}`)
  }
  for (const id of geometryIds) {
    if (!seenOsmIds.has(id)) errors.push(`buildings: missing entry for generated footprint ${id}`)
  }
  for (const id of excludedIds) {
    if (geometryIds.has(id)) errors.push(`campus data still contains owner-excluded footprint ${id}; run pnpm data:build`)
    if (seenOsmIds.has(id)) errors.push(`buildings: owner-excluded footprint ${id} must not have an entry`)
  }
  if (entries.length !== 18) errors.push(`buildings: expected 18 entries, found ${entries.length}`)

  for (const [src, path] of seenPhotoSources) {
    if (!isNonEmptyString(src) || src.startsWith('/') || src.includes('..')) continue
    const absolute = resolve(publicDir, src)
    const publicRoot = resolve(publicDir)
    const relativeToPublic = relative(publicRoot, absolute)
    if (relativeToPublic.startsWith('..') || isAbsolute(relativeToPublic)) {
      errors.push(`${path}.src: resolves outside public/`)
      continue
    }
    if (!exists(absolute)) {
      errors.push(`${path}.src: file not found at public/${src}`)
      continue
    }
    try {
      const info = stat(absolute)
      if (!info.isFile()) errors.push(`${path}.src: public/${src} is not a regular file`)
      else if (info.size === 0) errors.push(`${path}.src: public/${src} is empty`)
      else if (info.size > 4 * 1024 * 1024) warnings.push(`${path}.src: public/${src} is larger than 4 MB; compress before release`)
    } catch {
      errors.push(`${path}.src: could not inspect public/${src}`)
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      entries: entries.length,
      numbered: seenNumbers.size,
      blankNames,
      unknownFloors,
      photoCount,
      removedCount,
    },
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function main() {
  let buildingsFile
  let campus
  try {
    buildingsFile = readJson(DEFAULT_BUILDINGS_PATH)
    campus = readJson(DEFAULT_CAMPUS_PATH)
  } catch (error) {
    console.error(`Building validation failed: ${error.message}`)
    process.exit(1)
  }

  const result = validateBuildingsData({ buildingsFile, campus, publicDir: DEFAULT_PUBLIC_DIR })
  for (const warning of result.warnings) console.warn(`warning: ${warning}`)
  if (!result.ok) {
    console.error(`Building validation failed with ${result.errors.length} error(s):`)
    for (const error of result.errors) console.error(`- ${error}`)
    process.exit(1)
  }
  const { stats } = result
  console.log(
    `Validated ${relative(ROOT, DEFAULT_BUILDINGS_PATH)}: ${stats.entries} buildings (${stats.numbered} numbered, ` +
      `${stats.blankNames} blank names, ${stats.unknownFloors} unknown floors, ${stats.photoCount} photos)` +
      (stats.removedCount ? `, ${stats.removedCount} marked remove` : ''),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
