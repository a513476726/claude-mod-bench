import { expect, test } from 'claude-code/testing'

import type { EngineInterface } from 'claude-code'
import { play } from './panes'

import {
  DEFAULT_PICKS,
  SOUND_CATALOG,
  SOUND_EVENTS,
  SOUND_FAMILIES,
  assetOf,
  familyNameOf,
  freshSounds,
  pickOf,
  soundNameOf,
  soundsByFamily,
} from './sounds'

test('the catalogue has 24 clips: six families of four, every id unique', () => {
  expect(SOUND_CATALOG).toHaveLength(24)
  expect(SOUND_FAMILIES).toHaveLength(6)

  const ids = new Set(SOUND_CATALOG.map(one => one.id))
  expect(ids.size).toBe(24)

  for (const family of SOUND_FAMILIES) {
    expect(SOUND_CATALOG.filter(one => one.family === family.id)).toHaveLength(4)
  }

  const grouped = soundsByFamily()
  expect(grouped.map(one => one.id)).toEqual(SOUND_FAMILIES.map(one => one.id))
  expect(grouped.flatMap(one => one.items)).toHaveLength(24)
})

test('every default pick is a catalogue clip, one per event', () => {
  const ids = new Set(SOUND_CATALOG.map(one => one.id))

  expect(SOUND_EVENTS).toEqual(['decision', 'done', 'error'])

  for (const event of SOUND_EVENTS) {
    expect(ids.has(DEFAULT_PICKS[event])).toBe(true)
  }
})

test('an unknown or missing pick falls back to the event default', () => {
  const settings = freshSounds()

  expect(pickOf(settings, 'done')).toBe(DEFAULT_PICKS.done)
  expect(pickOf({ ...settings, picks: { ...settings.picks, done: 'chime-drop' } }, 'done')).toBe('chime-drop')
  expect(pickOf({ ...settings, picks: { ...settings.picks, done: 'nope' } }, 'done')).toBe(DEFAULT_PICKS.done)
  expect(pickOf({ ...settings, picks: undefined as never }, 'decision')).toBe(DEFAULT_PICKS.decision)
})

test('a fresh set has its own picks, and clips live under sounds/<id>.wav', () => {
  const a = freshSounds()
  const b = freshSounds()
  a.picks.done = 'chime-bright'

  expect(b.picks.done).toBe(DEFAULT_PICKS.done)
  expect(assetOf('chime-bright')).toBe('sounds/chime-bright.wav')

  expect(soundNameOf('bell-classic', 'zh')).toBe('经典铃音')
  expect(soundNameOf('bell-classic', 'en')).toBe('Classic Bell')
  expect(soundNameOf('nope', 'zh')).toBe('nope')
  expect(familyNameOf('retro', 'zh')).toBe('复古')
  expect(familyNameOf('retro', 'en')).toBe('Retro')
})

test('play honours both switches, preview ignores only the event switch, and the pick chooses the clip', async () => {
  const played: string[] = []
  const $ = {
    audio: {
      play: async (clip: { asset?: string }) => {
        played.push(String(clip.asset ?? ''))
      },
    },
  } as unknown as EngineInterface

  const base = freshSounds()
  const off = { ...base, done: false }
  const muted = { ...base, isOn: false }
  const picked = { ...base, picks: { ...base.picks, decision: 'soft-harp' } }

  await play($, off, 'done')
  expect(played).toEqual([])

  // A preview hears the clip even when that event's own switch is off.
  await play($, off, 'done', true)
  expect(played).toEqual(['sounds/bell-classic.wav'])

  // The master switch still gates a preview.
  await play($, muted, 'done', true)
  expect(played).toEqual(['sounds/bell-classic.wav'])

  await play($, picked, 'decision')
  expect(played[played.length - 1]).toBe('sounds/soft-harp.wav')

  // An unknown stored id falls back to the event default instead of a missing file.
  const bad = { ...base, picks: { ...base.picks, error: 'nope' } }
  await play($, bad, 'error')
  expect(played[played.length - 1]).toBe('sounds/retro-gameover.wav')
})
