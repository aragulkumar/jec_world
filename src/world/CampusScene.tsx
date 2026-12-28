import { useEffect, useMemo } from 'react'
import { unnumberedStructures } from '../data/campus'
import { runtimeState } from './debug'
import type { CampusSceneProps } from '../contracts'
import { Beacon } from './Beacon'
import { BuildingMassing } from './BuildingMassing'
import { CameraRig } from './CameraRig'
import { DebugBridge } from './DebugBridge'
import { Flora } from './flora/Flora'
import { Grass } from './flora/Grass'
import { FACADE_DETAIL } from './facade'
import { GroundLayers } from './GroundLayers'
import { LabelProjector } from './LabelProjector'
import { GateLeaves } from './landmarks/GateLeaves'
import { Landmarks } from './landmarks/Landmarks'
import { Driver } from './life/Driver'
import { Life } from './life/Life'
import { createLifeStore } from './life/store'
import { Daylight } from './light/Daylight'
import { Picture } from './light/Picture'
import { SurfaceMaps } from './materials/SurfaceMaps'
import { Pigeons } from './motion/Pigeons'
import { Picker } from './Picker'
import { Scenery } from './Scenery'
import { Sky } from './sky/Sky'
import { Weather } from './sky/Weather'
import { Surroundings } from './Surroundings'
import { Walker } from './Walker'

export function CampusScene({ campus, buildings, labelElements, resetToken, selectedId, onSelect, focus, lighting, quality, mode, walkInput, onWalkStatus, drive, flight, onFlightEnd, held }: CampusSceneProps & { held: boolean }) {
  const walking = mode === 'walk'
  const driving = mode === 'drive' && drive !== undefined
  /** Everything that stands in the way, the glass building without a number included. */
  const structures = useMemo(() => [...buildings, ...unnumberedStructures], [buildings])
  // Not made anew for another quality, or everybody would be somewhere else.
  const life = useMemo(() => createLifeStore(campus, structures, FACADE_DETAIL[quality]), [campus, structures])
  useEffect(() => {
    if (mode === 'orbit') life.exit = null
  }, [life, mode])
  /** Where a vehicle is brought to: the walker, else the chosen building, else the viewed spot. */
  const startPoint = (): [number, number] => {
    const status = runtimeState.walk
    if (status) return status.position
    if (selected) return selected.geometry.anchor
    return [runtimeState.target.x, runtimeState.target.z]
  }
  const selected = buildings.find((building) => building.id === selectedId)
  return (
    <>
      <SurfaceMaps quality={quality} />
      <Sky />
      <Surroundings boundary={campus.boundary} quality={quality} />
      <GroundLayers campus={campus} buildings={structures} quality={quality} />
      <Landmarks campus={campus} quality={quality} />
      <GateLeaves store={life} quality={quality} mode={mode} />
      <BuildingMassing buildings={structures} selectedId={selectedId} quality={quality} />
      <Scenery campus={campus} buildings={structures} lighting={lighting} quality={quality} />
      <Picker onSelect={onSelect} />
      <CameraRig
        boundary={campus.boundary}
        extent={campus.meta.extent}
        resetToken={resetToken}
        buildings={buildings}
        focus={focus}
        selectedId={selectedId}
        walking={walking || driving}
        flight={flight}
        onFlightEnd={onFlightEnd}
        held={held}
      />
      {walking && (
        <Walker
          buildings={buildings}
          walkInput={walkInput}
          onWalkStatus={onWalkStatus}
          resetToken={resetToken}
          selectedId={selectedId}
          life={life}
          onNear={drive?.onNear}
        />
      )}
      {driving && <Driver drive={drive} store={life} buildings={structures} from={startPoint} />}
      {/* May hold the camera in place of its owners; all below look at where it is then. */}
      <DebugBridge />
      <Life store={life} lighting={lighting} quality={quality} mode={mode} />
      <Pigeons lighting={lighting} quality={quality} />
      {/* After the camera owners: which plants and blades are grown depends on where the viewer is. */}
      <Flora campus={campus} buildings={structures} quality={quality} />
      <Grass buildings={structures} quality={quality} />
      {(walking || driving) && selected && <Beacon building={selected} />}
      {/* After the camera owners and everything that moves, whose shadows it draws. */}
      <Daylight campus={campus} buildings={structures} lighting={lighting} quality={quality} />
      <Weather lighting={lighting} quality={quality} />
      {/* After the camera owners, so badges are projected from this frame's camera. */}
      <LabelProjector buildings={buildings} only={walking || driving ? selectedId : undefined} labelElements={labelElements} />
      <Picture quality={quality} />
    </>
  )
}
