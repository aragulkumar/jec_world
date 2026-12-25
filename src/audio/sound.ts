/** All sound is synthesised here; there are no audio files. */
import type { Lighting, VehicleKind } from '../contracts'

interface EngineVoice {
  /** idle pitch in Hz */
  pitch: number
  /** putter rate at idle, for single-cylinder engines; 0 for none */
  putter: number
  /** horn notes in Hz */
  horn: number[]
}

const VOICES: Record<VehicleKind, EngineVoice> = {
  car: { pitch: 46, putter: 0, horn: [420, 350] },
  motorbike: { pitch: 66, putter: 17, horn: [520] },
  rickshaw: { pitch: 52, putter: 11, horn: [610, 480] },
  bus: { pitch: 30, putter: 0, horn: [220, 277] },
  // No engine; the bell is its horn.
  bicycle: { pitch: 0, putter: 0, horn: [2100, 2650] },
}

export function createSoundEngine() {
  const context = new AudioContext()
  const master = context.createGain()
  master.gain.value = 0.7
  master.connect(context.destination)

  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1

  const gainNode = (value: number, to: AudioNode = master) => {
    const node = context.createGain()
    node.gain.value = value
    node.connect(to)
    return node
  }
  const filterNode = (type: BiquadFilterType, frequency: number, to: AudioNode) => {
    const node = context.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.connect(to)
    return node
  }
  const oscillator = (type: OscillatorType, frequency: number, to: AudioNode) => {
    const node = context.createOscillator()
    node.type = type
    node.frequency.value = frequency
    node.connect(to)
    node.start()
    return node
  }
  const loop = (to: AudioNode) => {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(to)
    source.start()
    return source
  }
  const ramp = (param: AudioParam, value: number, seconds = 0.08) => param.setTargetAtTime(value, context.currentTime, seconds)

  /** A short sound with a fast rise and a fade. */
  const blip = (source: AudioScheduledSourceNode, gain: GainNode, peak: number, seconds: number, delay = 0) => {
    const start = context.currentTime + delay
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(peak, start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0005, start + seconds)
    source.start(start)
    source.stop(start + seconds + 0.02)
  }

  // Engine: two detuned waves through a low-pass, chopped by the putter.
  const engineOut = gainNode(0)
  const putterGain = gainNode(1, engineOut)
  const engineFilter = filterNode('lowpass', 300, putterGain)
  const engineA = oscillator('sawtooth', 46, engineFilter)
  const engineB = oscillator('square', 23, engineFilter)
  const putterDepth = context.createGain()
  putterDepth.gain.value = 0
  putterDepth.connect(putterGain.gain)
  const putter = oscillator('square', 11, putterDepth)
  // Tyre and chain whirr for the bicycle.
  const whirr = gainNode(0)
  loop(filterNode('bandpass', 2400, whirr))

  let horn: { stop: () => void } | null = null
  const stopHorn = () => {
    horn?.stop()
    horn = null
  }

  // Open air.
  const air = gainNode(0.014)
  loop(filterNode('lowpass', 420, air))

  return {
    vehicle(kind: VehicleKind | null, speedKmh = 0, load = 0) {
      const speed = Math.abs(speedKmh)
      const voice = kind ? VOICES[kind] : null
      const motor = voice !== null && voice.pitch > 0
      ramp(engineOut.gain, motor ? 0.05 + load * 0.06 : 0)
      ramp(whirr.gain, kind === 'bicycle' ? Math.min(speed / 25, 1) * 0.05 : 0)
      if (!motor) return
      const pitch = voice.pitch * (1 + speed / 28) + load * 10
      ramp(engineA.frequency, pitch)
      ramp(engineB.frequency, pitch / 2)
      ramp(engineFilter.frequency, 260 + speed * 11 + load * 250)
      ramp(putter.frequency, voice.putter * (1 + speed / 30) || 1)
      ramp(putterDepth.gain, voice.putter ? 0.45 : 0)
    },
    horn(kind: VehicleKind | null) {
      if (!kind) return stopHorn()
      if (horn) return
      const notes = VOICES[kind].horn
      if (kind === 'bicycle') {
        const ring = () =>
          notes.forEach((note) => {
            const gain = gainNode(0)
            const bell = context.createOscillator()
            bell.frequency.value = note
            bell.connect(gain)
            blip(bell, gain, 0.09, 0.45)
          })
        ring()
        const timer = window.setInterval(ring, 260)
        horn = { stop: () => window.clearInterval(timer) }
        return
      }
      const out = gainNode(0)
      const tones = notes.map((note) => oscillator('square', note, out))
      ramp(out.gain, 0.07, 0.01)
      horn = {
        stop: () => {
          ramp(out.gain, 0, 0.02)
          tones.forEach((tone) => tone.stop(context.currentTime + 0.15))
        },
      }
    },
    footstep(running: boolean) {
      const gain = gainNode(0)
      const source = context.createBufferSource()
      source.buffer = noise
      source.connect(filterNode('lowpass', 650 + Math.random() * 250, gain))
      blip(source, gain, running ? 0.3 : 0.2, 0.09)
    },
    /** One call of a bird by day, or a cricket after dark. */
    wildlife(lighting: Lighting) {
      const night = lighting === 'night' || (lighting === 'dusk' && Math.random() < 0.5)
      const count = night ? 5 : 2 + Math.floor(Math.random() * 3)
      const base = night ? 4300 : 2200 + Math.random() * 1400
      for (let i = 0; i < count; i += 1) {
        const delay = i * (night ? 0.07 : 0.14)
        const gain = gainNode(0)
        const call = context.createOscillator()
        call.frequency.setValueAtTime(base, context.currentTime + delay)
        if (!night) call.frequency.exponentialRampToValueAtTime(base * 1.35, context.currentTime + delay + 0.09)
        call.connect(gain)
        blip(call, gain, night ? 0.012 : 0.022, night ? 0.04 : 0.11, delay)
      }
    },
    suspend: () => void context.suspend(),
    resume: () => void context.resume(),
    close: () => {
      stopHorn()
      void context.close()
    },
  }
}
