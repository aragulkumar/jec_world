/** The light of the chosen time of day: sun or moon with its shadows, sky, haze and lamps. Times glide into each other. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../../contracts'
import type { CampusData, Structure } from '../../data/campus'
import { runtimeState } from '../debug'
import { setFineLight } from '../materials/patch'
import { placeLamps } from './lamps'
import { lightBetween, lightOf, luma, type Light } from './light'
import { Shade } from './shade'
import { SkyMap } from './skyMap'
import { lightUniforms } from './state'
import { Surround } from './surround'

const GLIDE_S = 1.8

/** Seen from the air there is little white and much dark green, so the eye opens a little. */
const exposureAt = (height: number) => 1 + 0.38 * Math.min(1, Math.max(0, (height - 30) / 330)) ** 0.8

/** Hands a light to all materials. */
function show(light: Light, sky: SkyMap) {
  const u = lightUniforms
  u.sunWay.value.fromArray(light.way)
  u.sunLight.value.fromArray(light.sun)
  u.skyLight.value.forEach((value, index) => value.fromArray(light.ambient, index * 3))
  u.groundLight.value.fromArray(light.ground)
  u.airLoss.value.fromArray(light.loss)
  u.lampLevel.value = light.lamps
  u.roomLamps.value.fromArray(light.rooms)
  u.cloudLight.value.forEach((value, index) => value.fromArray(light.cloudLight, index * 3))
  u.stars.value = light.stars
  u.filmOpened.value = light.opened
  sky.write(light.sky)
  u.skyMap.value = sky.texture
  u.wallLight.value.forEach((value, index) => value.fromArray(light.walls, index * 3))
}

interface DaylightProps {
  campus: CampusData
  buildings: Structure[]
  lighting: Lighting
  quality: Quality
}

export function Daylight({ campus, buildings, lighting, quality }: DaylightProps) {
  const invalidate = useThree((state) => state.invalidate)
  const scene = useThree((state) => state.scene)
  const gl = useThree((state) => state.gl)
  setFineLight(quality === 'high')

  const sky = useMemo(() => new SkyMap(), [])
  useEffect(() => () => sky.dispose(), [sky])
  const shade = useMemo(() => new Shade(quality, scene, gl), [quality, scene, gl])
  useEffect(() => () => shade.dispose(), [shade])
  useEffect(placeLamps, [])
  /** `due` counts the pictures until the ground can be painted: the shadows it reads are drawn with the first. */
  const surround = useMemo(() => ({ maps: new Surround(campus, buildings, quality), rim: true, due: 0 }), [campus, buildings, quality])
  useEffect(() => () => surround.maps.dispose(), [surround])
  // A graphics context that comes back has lost everything that was painted.
  useEffect(() => {
    const repaint = () => {
      shade.renew(gl)
      surround.rim = true
      invalidate()
    }
    gl.domElement.addEventListener('webglcontextrestored', repaint)
    return () => gl.domElement.removeEventListener('webglcontextrestored', repaint)
  }, [gl, invalidate, shade, surround])

  const glide = useRef<{ from: Light; now: Light; to: Light; t: number; last: number; shown: Light | null }>(null)
  glide.current ??= { from: lightOf(lighting), now: lightOf(lighting), to: lightOf(lighting), t: 1, last: 0, shown: null }

  useLayoutEffect(() => {
    const state = glide.current
    if (!state) return
    const to = lightOf(lighting)
    if (to !== state.to) {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      Object.assign(state, { from: state.now, to, t: still ? 1 : 0, last: performance.now() })
    }
    runtimeState.lightSettled = state.t >= 1
    invalidate()
  }, [invalidate, lighting, quality])

  useFrame(({ camera }) => {
    const state = glide.current
    if (!state) return
    if (state.t < 1) {
      const now = performance.now()
      state.t = Math.min(1, state.t + (now - state.last) / 1000 / GLIDE_S)
      state.last = now
      invalidate()
    }
    // Slow at both ends, as a cloud passing the sun.
    state.now = lightBetween(state.from, state.to, state.t * state.t * (3 - 2 * state.t))
    const turned = state.now !== state.shown || shade.lights[0].userData.fresh !== true
    if (turned) {
      show(state.now, sky)
      state.shown = state.now
      shade.lights[0].userData.fresh = true
      // Only told, for tests: our materials read the light from the uniforms.
      for (const light of shade.lights) light.intensity = luma(state.now.sun)
    }
    if (surround.rim) surround.maps.paintRim(gl)
    if (surround.due > 0) {
      surround.maps.paintFloor(gl)
      surround.due = 0
    }
    if (shade.follow(camera, state.now.way, turned) || surround.rim) {
      surround.due = 1
      invalidate()
    }
    surround.rim = false
    runtimeState.lightSettled = state.t >= 1 && surround.due === 0
    gl.toneMappingExposure = exposureAt(camera.position.y)
  })

  return (
    <>
      {shade.lights.map((light) => (
        <primitive key={light.uuid} object={light} dispose={null} />
      ))}
    </>
  )
}
