/** Street furniture and lamps. All placement is estimated. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Lighting, Quality } from '../contracts'
import type { Structure, CampusData } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { Instances } from './Instances'
import { isPlazaLamp } from './landmarks/plaza'
import { LAMP_HEIGHT_M } from './light/lamps'
import { patchMaterial } from './materials/patch'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'
import { lampHeadGeometry, lampPostGeometry } from './streetGeometry'
import { Streets } from './Streets'

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,230,170,1)')
  gradient.addColorStop(0.3, 'rgba(255,200,110,0.45)')
  gradient.addColorStop(1, 'rgba(255,180,80,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

/** The posts and heads of the street lamps, and their glow in the haze after dark. What they light up is worked out in light/lamps.ts. */
function Lamps({ campus, lighting, quality }: { campus: CampusData; lighting: Lighting; quality: Quality }) {
  const resources = useDisposable(
    useMemo(() => {
      const map = glowTexture()
      const points = new THREE.BufferGeometry()
      points.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          siteDetails.lamps.flatMap((lamp) => [lamp.x, LAMP_HEIGHT_M, lamp.z]),
          3,
        ),
      )
      return {
        map,
        points,
        post: lampPostGeometry(LAMP_HEIGHT_M, quality === 'high'),
        head: lampHeadGeometry(LAMP_HEIGHT_M, quality === 'high'),
        metal: surfaceMaterial({ vertexColors: true }, { panel: true }),
        lens: surfaceMaterial({ vertexColors: true, emissive: '#ffcf7a', emissiveIntensity: 3 }, { panel: true, glows: true }),
        halo: patchMaterial(
          new THREE.PointsMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, size: 5, sizeAttenuation: true }),
        ),
      }
    }, [quality]),
  )
  const items = useMemo(
    () => ({
      posts: siteDetails.lamps.map((lamp): InstanceSetup => ({ position: [lamp.x, 0, lamp.z] })),
      // Beside the plaza the landmarks draw two-arm heads instead.
      heads: siteDetails.lamps.filter((lamp) => !isPlazaLamp(campus, lamp)).map((lamp): InstanceSetup => ({ position: [lamp.x, 0, lamp.z] })),
    }),
    [campus],
  )
  const glowing = lighting === 'dusk' || lighting === 'night'
  resources.halo.opacity = lighting === 'night' ? 0.5 : 0.3

  return (
    <group name="lamps">
      <Instances name="lamp-posts" items={items.posts} geometry={resources.post} material={resources.metal} castShadow />
      <Instances name="lamp-heads" items={items.heads} geometry={resources.head} material={resources.lens} castShadow />
      {glowing && <points name="lamp-halos" geometry={resources.points} material={resources.halo} dispose={null} />}
    </group>
  )
}

interface SceneryProps {
  campus: CampusData
  buildings: Structure[]
  lighting: Lighting
  quality: Quality
}

export function Scenery({ campus, buildings, lighting, quality }: SceneryProps) {
  return (
    <>
      <Streets campus={campus} buildings={buildings} quality={quality} />
      <Lamps campus={campus} lighting={lighting} quality={quality} />
    </>
  )
}
