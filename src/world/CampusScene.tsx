import type { CampusSceneProps } from '../contracts'
import { Atmosphere } from './Atmosphere'
import { BuildingMassing } from './BuildingMassing'
import { CameraRig } from './CameraRig'
import { DebugBridge } from './DebugBridge'
import { GroundLayers } from './GroundLayers'
import { LabelProjector } from './LabelProjector'
import { Picker } from './Picker'
import { Scenery } from './Scenery'

export function CampusScene({ campus, buildings, labelElements, resetToken, selectedId, onSelect, focus, lighting, quality }: CampusSceneProps) {
  return (
    <>
      <Atmosphere lighting={lighting} quality={quality} />
      <GroundLayers campus={campus} />
      <BuildingMassing buildings={buildings} selectedId={selectedId} lighting={lighting} quality={quality} />
      <Scenery campus={campus} buildings={buildings} lighting={lighting} quality={quality} />
      <Picker onSelect={onSelect} />
      <LabelProjector buildings={buildings} labelElements={labelElements} />
      <CameraRig
        boundary={campus.boundary}
        extent={campus.meta.extent}
        resetToken={resetToken}
        buildings={buildings}
        focus={focus}
      />
      <DebugBridge />
    </>
  )
}
