/** What a running page holds in memory, told by who asked for it. Used by flame.mjs --held. */

/**
 * Runs in the page before the app. Notes for every buffer, texture and render target on the graphics card, and for
 * every typed array, how large it is and by which calls it came to be; `window.__HELD__()` lists those still there.
 */
export function watchHeld() {
  Error.stackTraceLimit = 80
  const births = new WeakMap()
  const arrays = []
  const calls = () => new Error().stack.split('\n').slice(3).join('\n')
  const note = (made) => {
    if (made.byteLength < 256 || births.has(made.buffer)) return made
    const stack = calls()
    births.set(made.buffer, stack)
    arrays.push({ ref: new WeakRef(made.buffer), bytes: made.buffer.byteLength, stack })
    return made
  }
  for (const name of ['Float32Array', 'Float64Array', 'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array']) {
    const Original = window[name]
    const shown = new Proxy(Original, {
      construct: (target, args, asked) => note(Reflect.construct(target, args, asked === shown ? target : asked)),
    })
    window[name] = shown
  }
  const Typed = Object.getPrototypeOf(Float32Array.prototype)
  const { slice } = Typed
  Typed.slice = function (...args) {
    return note(slice.apply(this, args))
  }

  const held = new Map()
  const gl = WebGL2RenderingContext.prototype
  /** Bytes of one pixel. */
  const SIZES = {
    R8: 1, R8UI: 1, RG8: 2, RGB8: 4, SRGB8: 4, RGBA8: 4, SRGB8_ALPHA8: 4, RGB10_A2: 4, RGBA4: 2, RGB565: 2, RGB5_A1: 2,
    R16F: 2, RG16F: 4, RGB16F: 8, RGBA16F: 8, R32F: 4, RG32F: 8, RGB32F: 16, RGBA32F: 16, R11F_G11F_B10F: 4, RGB9_E5: 4,
    R16UI: 2, R32UI: 4, RG32UI: 8, RGBA32UI: 16, RGBA32I: 16, RGBA8UI: 4,
    DEPTH_COMPONENT16: 2, DEPTH_COMPONENT24: 4, DEPTH_COMPONENT32F: 4, DEPTH24_STENCIL8: 4, DEPTH32F_STENCIL8: 8,
    RGBA: 4, RGB: 4, ALPHA: 1, LUMINANCE: 1, LUMINANCE_ALPHA: 2, RED: 1, DEPTH_COMPONENT: 4, DEPTH_STENCIL: 4,
  }
  const names = new Map(Object.keys(SIZES).map((name) => [gl[name], name]))
  const bound = (context, target) =>
    context.getParameter(
      {
        [gl.TEXTURE_2D]: gl.TEXTURE_BINDING_2D,
        [gl.TEXTURE_3D]: gl.TEXTURE_BINDING_3D,
        [gl.TEXTURE_2D_ARRAY]: gl.TEXTURE_BINDING_2D_ARRAY,
        [gl.RENDERBUFFER]: gl.RENDERBUFFER_BINDING,
        [gl.ARRAY_BUFFER]: gl.ARRAY_BUFFER_BINDING,
        [gl.ELEMENT_ARRAY_BUFFER]: gl.ELEMENT_ARRAY_BUFFER_BINDING,
        [gl.UNIFORM_BUFFER]: gl.UNIFORM_BUFFER_BINDING,
        [gl.PIXEL_PACK_BUFFER]: gl.PIXEL_PACK_BUFFER_BINDING,
        [gl.PIXEL_UNPACK_BUFFER]: gl.PIXEL_UNPACK_BUFFER_BINDING,
      }[target] ?? gl.TEXTURE_BINDING_CUBE_MAP,
    )
  const keep = (context, target, kind, what, level, bytes, stack, whole = false) => {
    const object = bound(context, target)
    if (!object) return
    const entry = held.get(object) ?? { kind, levels: {}, stack }
    entry.levels[level] = bytes
    Object.assign(entry, { kind, what, stack, whole })
    held.set(object, entry)
  }
  const wrap = (name, before) => {
    const original = gl[name]
    gl[name] = function (...args) {
      before(this, args)
      return original.apply(this, args)
    }
  }
  const pixel = (format) => SIZES[names.get(format)] ?? 4
  const say = (format, ...sizes) => `${names.get(format) ?? format} ${sizes.join('x')}`
  wrap('bufferData', (context, [target, data]) => {
    const bytes = typeof data === 'number' ? data : (data?.byteLength ?? 0)
    const stack = (data && births.get(data.buffer ?? data)) ?? calls()
    const kind = { [gl.ELEMENT_ARRAY_BUFFER]: 'indices', [gl.ARRAY_BUFFER]: 'vertices' }[target] ?? 'other buffers'
    keep(context, target, kind, `${(bytes / 1024).toFixed(0)} KB`, 0, bytes, stack)
  })
  wrap('texStorage2D', (context, [target, levels, format, width, height]) => {
    let bytes = 0
    for (let level = 0; level < levels; level += 1) bytes += Math.max(1, width >> level) * Math.max(1, height >> level) * pixel(format)
    keep(context, target, 'textures', say(format, width, height), 0, target === gl.TEXTURE_CUBE_MAP ? bytes * 6 : bytes, calls(), levels > 1)
  })
  wrap('texStorage3D', (context, [target, levels, format, width, height, depth]) => {
    let bytes = 0
    for (let level = 0; level < levels; level += 1)
      bytes += Math.max(1, width >> level) * Math.max(1, height >> level) * (target === gl.TEXTURE_3D ? Math.max(1, depth >> level) : depth) * pixel(format)
    keep(context, target, 'textures', say(format, width, height, depth), 0, bytes, calls(), levels > 1)
  })
  // Smaller copies of a picture that was made with one size only: a third more, a seventh for one with a depth.
  wrap('generateMipmap', (context, [target]) => {
    const entry = held.get(bound(context, target))
    if (!entry || entry.whole) return
    delete entry.levels.copies
    entry.levels.copies = Object.values(entry.levels).reduce((sum, bytes) => sum + bytes, 0) / (target === gl.TEXTURE_3D ? 7 : 3)
  })
  wrap('texImage2D', (context, args) => {
    const [target, level, format] = args
    const [width, height] = args.length > 6 ? [args[3], args[4]] : [args[5]?.width ?? 0, args[5]?.height ?? 0]
    keep(context, target, 'textures', say(format, width, height), `${target} ${level}`, width * height * pixel(format), calls())
  })
  wrap('texImage3D', (context, [target, level, format, width, height, depth]) =>
    keep(context, target, 'textures', say(format, width, height, depth), level, width * height * depth * pixel(format), calls()),
  )
  wrap('renderbufferStorage', (context, [target, format, width, height]) => keep(context, target, 'renderbuffers', say(format, width, height), 0, width * height * pixel(format), calls()))
  wrap('renderbufferStorageMultisample', (context, [target, samples, format, width, height]) =>
    keep(context, target, 'renderbuffers', `${say(format, width, height)} x${samples}`, 0, width * height * pixel(format) * Math.max(1, samples), calls()),
  )
  for (const name of ['deleteBuffer', 'deleteTexture', 'deleteRenderbuffer']) wrap(name, (_context, [object]) => held.delete(object))

  window.__HELD__ = () => ({
    card: [...held.values()].map(({ kind, what, levels, stack }) => ({ kind, what, bytes: Object.values(levels).reduce((sum, bytes) => sum + bytes, 0), stack })),
    arrays: arrays.filter(({ ref }) => ref.deref()?.byteLength).map(({ bytes, stack }) => ({ kind: 'arrays', what: '', bytes, stack })),
  })
}

/** The list as nodes of a profile, outermost call first; the last box of each branch names the thing itself. */
export function asNodes(list) {
  const nodes = [{ id: 1, callFrame: { functionName: '(root)', url: '', lineNumber: 0, columnNumber: 0 }, children: [], kb: 0 }]
  const found = new Map()
  const below = (parent, callFrame) => {
    const key = `${parent.id} ${callFrame.functionName} ${callFrame.url} ${callFrame.lineNumber} ${callFrame.columnNumber}`
    let node = found.get(key)
    if (!node) {
      node = { id: nodes.length + 1, callFrame, children: [], kb: 0 }
      nodes.push(node)
      parent.children.push(node.id)
      found.set(key, node)
    }
    return node
  }
  for (const { kind, what, bytes, stack } of list) {
    let node = below(nodes[0], { functionName: kind, url: '', lineNumber: 0, columnNumber: 0 })
    const calls = stack.split('\n').flatMap((line) => {
      const [, name, url, row, column] = line.match(/^\s*at (?:(.*?) \()?(https?:.*?):(\d+):(\d+)\)?$/) ?? []
      return url ? [{ functionName: (name ?? '').replace(/^(new|async|Object\.|get )\s*/, ''), url, lineNumber: Number(row) - 1, columnNumber: Number(column) - 1 }] : []
    })
    for (const call of calls.reverse()) node = below(node, call)
    if (what) node = below(node, { functionName: what, url: '', lineNumber: 0, columnNumber: 0 })
    node.kb += bytes / 1024
  }
  return nodes
}
