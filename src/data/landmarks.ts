import raw from '../../data/landmarks.json'
import type { LandmarkFile } from '../contracts'

export const landmarks = raw as unknown as LandmarkFile
