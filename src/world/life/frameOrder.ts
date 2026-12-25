/**
 * useFrame priorities. React Three Fiber runs lower numbers first, and only a positive one takes
 * rendering over. Whoever moves the player goes first, then what is drawn from those positions;
 * the camera rig, labels and planting keep the default 0 and so see the same frame.
 */
export const FRAME_ORDER = { mover: -2, life: -1 } as const
