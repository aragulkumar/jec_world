/** Who makes the 3D pictures: a graphics card, the processor (a hundred times slower), or nobody. */
export type Drawer = 'card' | 'processor' | null

/** What browsers and systems call themselves when they draw without a graphics card. */
const PROCESSOR = /swiftshader|llvmpipe|softpipe|swrast|software|basic render/i

export function findDrawer(): Drawer {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return null
    // Firefox tells the name at once; the others give their own and keep the card's in an extension.
    const plain = String(gl.getParameter(gl.RENDERER))
    const more = /webkit/i.test(plain) ? gl.getExtension('WEBGL_debug_renderer_info') : null
    const name = more ? String(gl.getParameter(more.UNMASKED_RENDERER_WEBGL)) : plain
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return PROCESSOR.test(name) ? 'processor' : 'card'
  } catch {
    return null
  }
}
