import type { CampusSceneProps } from '../contracts'
import { Atmosphere } from './Atmosphere'
import { Beacon } from './Beacon'
import { BuildingMassing } from './BuildingMassing'
import { CameraRig } from './CameraRig'
import { DebugBridge } from './DebugBridge'
import { GroundLayers } from './GroundLayers'
import { LabelProjector } from './LabelProjector'
import { Landmarks } from './landmarks/Landmarks'
import { Picker } from './Picker'
import { Scenery } from './Scenery'
import { Surroundings } from './Surroundings'
import { Walker } from './Walker'

export function CampusScene({ campus, buildings, labelElements, resetToken, selectedId, onSelect, focus, lighting, quality, mode, walkInput, onWalkStatus }: CampusSceneProps) {
  const walking = mode === 'walk'
  const selected = buildings.find((building) => building.id === selectedId)
  return (
    <>
      <Atmosphere lighting={lighting} quality={quality} />
      <Surroundings boundary={campus.boundary} lighting={lighting} />
      <GroundLayers campus={campus} />
      <Landmarks lighting={lighting} quality={quality} />
      <BuildingMassing buildings={buildings} selectedId={selectedId} lighting={lighting} quality={quality} />
      <Scenery campus={campus} buildings={buildings} lighting={lighting} quality={quality} />
      <Picker onSelect={onSelect} />
      <CameraRig
        boundary={campus.boundary}
        extent={campus.meta.extent}
        resetToken={resetToken}
        buildings={buildings}
        focus={focus}
        selectedId={selectedId}
        walking={walking}
      />
      {walking && (
        <Walker
          campus={campus}
          buildings={buildings}
          walkInput={walkInput}
          onWalkStatus={onWalkStatus}
          resetToken={resetToken}
          selectedId={selectedId}
        />
      )}
      {walking && selected && <Beacon building={selected} />}
      {/* After the camera owners, so badges are projected from this frame's camera. */}
      <LabelProjector buildings={buildings} only={walking ? selectedId : undefined} labelElements={labelElements} />
      <DebugBridge />
    </>
  )
}
