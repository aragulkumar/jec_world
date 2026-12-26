/**
 * Two PNG screenshots beside each other, each `half` pixels wide under a line of text: the sheet as a JPEG in base64,
 * how far the pictures are apart, and how many pixels of each stand alone among four much darker or much brighter ones.
 * `crop` shows a part only. Any open page can do the drawing.
 */
export async function sideBySide(page, pictures, captions, half, crop) {
  return page.evaluate(
    async ({ sources, captions, half, crop }) => {
      const images = await Promise.all(sources.map(async (data) => createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())))
      const [left, top, wide, tall] = crop ?? [0, 0, images[0].width, images[0].height]
      const [width, height] = [half, Math.round((half * tall) / wide)]
      const [bar, gap] = [30, 4]
      const sheet = new OffscreenCanvas(width * 2 + gap, height + bar)
      const context = sheet.getContext('2d')
      context.fillStyle = '#fff'
      context.fillRect(0, 0, sheet.width, sheet.height)
      // What is enlarged shows its pixels as they are.
      context.imageSmoothingEnabled = wide >= half
      context.imageSmoothingQuality = 'high'
      const pixels = images.map((image, index) => {
        context.drawImage(image, left, top, wide, tall, index * (width + gap), bar, width, height)
        context.fillStyle = '#111'
        context.font = `600 ${half < 700 ? 13 : 16}px sans-serif`
        context.fillText(captions[index], index * (width + gap) + 8, 21, width - 16)
        return context.getImageData(index * (width + gap), bar, width, height).data
      })
      let [sum, changed] = [0, 0]
      for (let at = 0; at < pixels[0].length; at += 4) {
        const off = Math.abs(pixels[0][at] - pixels[1][at]) + Math.abs(pixels[0][at + 1] - pixels[1][at + 1]) + Math.abs(pixels[0][at + 2] - pixels[1][at + 2])
        sum += off
        if (off > 36) changed += 1
      }
      const count = pixels[0].length / 4
      const specks = images.map((image) => {
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
        context.drawImage(image, 0, 0)
        const { data, width } = context.getImageData(0, 0, image.width, image.height)
        const grey = Float32Array.from({ length: data.length / 4 }, (_, at) => 0.3 * data[at * 4] + 0.59 * data[at * 4 + 1] + 0.11 * data[at * 4 + 2])
        let found = 0
        for (let at = width; at < grey.length - width; at += 1) {
          const around = [grey[at - 1], grey[at + 1], grey[at - width], grey[at + width]]
          if (Math.min(...around) - grey[at] >= 60 || grey[at] - Math.max(...around) >= 60) found += 1
        }
        return found
      })
      const blob = await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.84 })
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let text = ''
      for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768))
      return { data: btoa(text), mean: (sum / count / 765) * 100, changed: (changed / count) * 100, specks }
    },
    { sources: pictures.map((picture) => picture.toString('base64')), captions, half, crop },
  )
}
