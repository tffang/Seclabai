const avatarThemes = [
  { key: 'a1', icon: '🛡', bg: 'linear-gradient(135deg, #1d4ed8, #2563eb)' },
  { key: 'a2', icon: '🧠', bg: 'linear-gradient(135deg, #0f766e, #14b8a6)' },
  { key: 'a3', icon: '⚡', bg: 'linear-gradient(135deg, #b45309, #f59e0b)' },
  { key: 'a4', icon: '🛰', bg: 'linear-gradient(135deg, #4338ca, #6366f1)' },
  { key: 'a5', icon: '🔐', bg: 'linear-gradient(135deg, #0f172a, #334155)' },
  { key: 'a6', icon: '🧩', bg: 'linear-gradient(135deg, #1f2937, #4b5563)' }
]

function toSeedNumber(seed) {
  if (seed === null || seed === undefined) return 0
  const str = String(seed)
  let hash = 0
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return hash
}

export function getAvatarThemeBySeed(seed) {
  const idx = toSeedNumber(seed) % avatarThemes.length
  return avatarThemes[idx]
}

export function getAvatarThemeList() {
  return avatarThemes
}
