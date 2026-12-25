import type { SoundEvent, SoundSettings } from '../types'

/** The style families the picker groups sounds under, in display order. */
export type SoundFamilyId = 'classic' | 'chime' | 'soft' | 'retro' | 'tech' | 'nature'

/** One built-in clip: its id is also its file name under `sounds/`. */
export type SoundDef = {
  id: string
  family: SoundFamilyId
  zh: string
  en: string
}

/** The six families, 4 clips each: 24 in all. */
export const SOUND_FAMILIES: { id: SoundFamilyId; zh: string; en: string }[] = [
  { id: 'classic', zh: '经典', en: 'Classic' },
  { id: 'chime', zh: '清脆', en: 'Chime' },
  { id: 'soft', zh: '柔和', en: 'Soft' },
  { id: 'retro', zh: '复古', en: 'Retro' },
  { id: 'tech', zh: '电子', en: 'Tech' },
  { id: 'nature', zh: '自然', en: 'Nature' },
]

/**
 * The built-in sounds. The files are generated at build time by
 * `scripts/gen_sounds.py` and cached inside the project's `sounds/` folder —
 * the panel never fetches audio over the network; it plays `sounds/<id>.wav`.
 */
export const SOUND_CATALOG: SoundDef[] = [
  { id: 'bell-classic', family: 'classic', zh: '经典铃音', en: 'Classic Bell' },
  { id: 'bell-silver', family: 'classic', zh: '银铃', en: 'Silver Bell' },
  { id: 'bell-deep', family: 'classic', zh: '低沉钟声', en: 'Deep Bell' },
  { id: 'bell-chime', family: 'classic', zh: '双音铃', en: 'Double Bell' },
  { id: 'chime-bright', family: 'chime', zh: '清脆叮', en: 'Bright Ping' },
  { id: 'chime-drop', family: 'chime', zh: '玻璃珠', en: 'Glass Bead' },
  { id: 'chime-sparkle', family: 'chime', zh: '闪亮星', en: 'Sparkle' },
  { id: 'chime-echo', family: 'chime', zh: '回响清脆', en: 'Echo Ping' },
  { id: 'soft-warm', family: 'soft', zh: '暖光', en: 'Warm Glow' },
  { id: 'soft-harp', family: 'soft', zh: '竖琴', en: 'Harp' },
  { id: 'soft-bowl', family: 'soft', zh: '颂钵', en: 'Singing Bowl' },
  { id: 'soft-breeze', family: 'soft', zh: '微风', en: 'Soft Breeze' },
  { id: 'retro-coins', family: 'retro', zh: '金币', en: 'Coins' },
  { id: 'retro-jump', family: 'retro', zh: '跳跃', en: 'Jump' },
  { id: 'retro-power', family: 'retro', zh: '蓄力', en: 'Power Up' },
  { id: 'retro-gameover', family: 'retro', zh: '游戏结束', en: 'Game Over' },
  { id: 'tech-pulse', family: 'tech', zh: '脉冲', en: 'Pulse' },
  { id: 'tech-laser', family: 'tech', zh: '激光', en: 'Laser' },
  { id: 'tech-radio', family: 'tech', zh: '电台', en: 'Radio' },
  { id: 'tech-warp', family: 'tech', zh: '跃迁', en: 'Warp' },
  { id: 'nature-drop', family: 'nature', zh: '水滴', en: 'Water Drop' },
  { id: 'nature-wood', family: 'nature', zh: '木鱼', en: 'Woodblock' },
  { id: 'nature-wind', family: 'nature', zh: '风铃', en: 'Wind Chime' },
  { id: 'nature-cuckoo', family: 'nature', zh: '布谷', en: 'Cuckoo' },
]

/** The default pick for each event: one classic, one bright, one failure cue. */
export const DEFAULT_PICKS: Record<SoundEvent, string> = {
  decision: 'chime-bright',
  done: 'bell-classic',
  error: 'retro-gameover',
}

/** A fresh set of sound settings: every switch on, defaults picked. */
export const DEFAULT_SOUNDS: SoundSettings = {
  isOn: true,
  decision: true,
  done: true,
  error: true,
  picks: { ...DEFAULT_PICKS },
}

/** A fresh copy of the defaults (its own `picks` object, so a write never shares one). */
export function freshSounds(): SoundSettings {
  return { ...DEFAULT_SOUNDS, picks: { ...DEFAULT_PICKS } }
}

/** Every event a sound can be picked for, in the page's draw order. */
export const SOUND_EVENTS: SoundEvent[] = ['decision', 'done', 'error']

const BY_ID: Map<string, SoundDef> = new Map(SOUND_CATALOG.map(one => [one.id, one]))

export function soundOf(id: string): SoundDef | undefined {
  return BY_ID.get(id)
}

export function soundNameOf(id: string, lang: 'zh' | 'en'): string {
  const def = BY_ID.get(id)

  if (def === undefined) {
    return id
  }

  return lang === 'en' ? def.en : def.zh
}

export function familyNameOf(id: SoundFamilyId, lang: 'zh' | 'en'): string {
  const family = SOUND_FAMILIES.find(one => one.id === id)

  if (family === undefined) {
    return id
  }

  return lang === 'en' ? family.en : family.zh
}

/** The pick for one event, falling back to the default when the stored id is unknown. */
export function pickOf(settings: SoundSettings, event: SoundEvent): string {
  const picked = settings.picks?.[event]

  if (typeof picked === 'string' && BY_ID.has(picked)) {
    return picked
  }

  return DEFAULT_PICKS[event]
}

/** The bundled clip path for one sound id, relative to the plugin directory. */
export function assetOf(id: string): string {
  return `sounds/${id}.wav`
}

/** The catalogue grouped by family, in display order. */
export function soundsByFamily(): { id: SoundFamilyId; items: SoundDef[] }[] {
  return SOUND_FAMILIES.map(family => ({
    id: family.id,
    items: SOUND_CATALOG.filter(one => one.family === family.id),
  }))
}
