/** Every sound is synthesised here; there are no audio files. */
import { load, save } from './store.ts'

let context: AudioContext | null = null
let muted = load('muted', false)

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  save('muted', value)
}

function audio(): AudioContext | null {
  if (muted) return null
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
    return context
  } catch {
    return null
  }
}

interface Tone {
  at?: number
  from: number
  to?: number
  length: number
  type?: OscillatorType
  gain?: number
}

function tone(ctx: AudioContext, { at = 0, from, to = from, length, type = 'sine', gain = 0.2 }: Tone) {
  const start = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, start)
  osc.frequency.exponentialRampToValueAtTime(to, start + length)
  amp.gain.setValueAtTime(0.0001, start)
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.008)
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(amp).connect(ctx.destination)
  osc.start(start)
  osc.stop(start + length + 0.02)
}

/** A short burst of filtered noise: the mechanical part of clicks and ticks. */
function knock(ctx: AudioContext, frequency: number, gain: number, length = 0.03) {
  const samples = Math.ceil(ctx.sampleRate * length)
  const buffer = ctx.createBuffer(1, samples, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < samples; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / samples) ** 3
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = frequency
  filter.Q.value = 2
  amp.gain.value = gain
  source.connect(filter).connect(amp).connect(ctx.destination)
  source.start()
}

const sounds = {
  click(ctx: AudioContext) {
    knock(ctx, 1800, 0.25, 0.02)
    tone(ctx, { from: 320, to: 190, length: 0.05, type: 'triangle', gain: 0.09 })
  },
  pop(ctx: AudioContext) {
    tone(ctx, { from: 280, to: 900, length: 0.09, gain: 0.22 })
    tone(ctx, { at: 0.06, from: 520, to: 1400, length: 0.1, gain: 0.14 })
  },
  tick(ctx: AudioContext) {
    knock(ctx, 2600, 0.3, 0.015)
    tone(ctx, { from: 1150, to: 900, length: 0.025, type: 'square', gain: 0.018 })
  },
  win(ctx: AudioContext) {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(ctx, { at: i * 0.11, from: f, length: i === 3 ? 0.7 : 0.22, type: 'triangle', gain: 0.2 })
      tone(ctx, { at: i * 0.11, from: f * 2, length: 0.16, gain: 0.05 })
    })
    tone(ctx, { at: 0.46, from: 1567.98, length: 0.6, gain: 0.07 })
  },
  lose(ctx: AudioContext) {
    ;[392, 349.23, 311.13].forEach((f, i) => tone(ctx, { at: i * 0.17, from: f, to: f * 0.97, length: 0.2, type: 'triangle', gain: 0.18 }))
    tone(ctx, { at: 0.51, from: 261.63, to: 98, length: 0.6, type: 'triangle', gain: 0.2 })
  },
}

export function sound(name: keyof typeof sounds) {
  const ctx = audio()
  if (ctx) sounds[name](ctx)
}
