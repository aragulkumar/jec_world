import type { RefObject } from 'react'
import type { BuildingView, CampusData } from '../data/campus'
import { BuildingMassing } from './BuildingMassing'
import { CameraRig } from './CameraRig'
import { DebugBridge } from './DebugBridge'
import { GroundLayers } from './GroundLayers'
import { LabelProjector } from './LabelProjector'

interface CampusSceneProps {
  campus: CampusData
  buildings: BuildingView[]
  labelElements: RefObject<Map<string, HTMLDivElement>>
  resetToken: number
}

export function CampusScene({ campus, buildings, labelElements, resetToken }: CampusSceneProps) {
  return (
    <>
      <hemisphereLight args={['#f8f4e8', '#7f8f7c', 0.78]} />
      <directionalLight
        castShadow
        position={[470, 330, 360]}
        intensity={3.05}
        color="#ffe8cd"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={20}
        shadow-camera-far={2400}
        shadow-camera-left={-620}
        shadow-camera-right={620}
        shadow-camera-top={620}
        shadow-camera-bottom={-620}
        shadow-bias={-0.0004}
        shadow-normalBias={0.7}
      />
      <GroundLayers campus={campus} />
      <BuildingMassing buildings={buildings} />
      <LabelProjector buildings={buildings} labelElements={labelElements} />
      <CameraRig boundary={campus.boundary} extent={campus.meta.extent} resetToken={resetToken} />
      <DebugBridge />
    </>
  )
}
