/** The place the tour is showing; written by the camera, read by the interface. */
import { createStore } from './walkStore'

export const flightCaption = createStore<string>()
