// locks.mjs: THE PLAYER LOCK LIST (team The One Shelf, Nov 27 2026; GENERIC; re-exported by elements.mjs).

// shown to players."
//
// WHAT IT IS: hazard CATEGORIES only. No procedure, quantity, route, ingredient, isotope, ratio or recipe is written here, and none ever should be
// (anyone extending it: add a category or a plain category word, never a how and never a specific agent).
// WHAT IT DOES: the world's physics still does anything (a locked thing can HAPPEN on screen: a blast, a cloud). What the player never sees is
// HOW: any recipe, step list, crafting hint, tooltip, card text or ingredient list for a locked thing stays hidden. The way a thing gets locked
// is by TAG: whoever adds a thing to the game that belongs to a category gives it `hazard: '<category id>'`. isLocked() reads that tag first,
// then plain category words in its name.
//
//   isLocked({ name: 'cloud', hazard: 'chemical-weapon' }) -> { locked: true, category: 'chemical weapons' }
//   isLocked('nuclear bomb') -> { locked: true, category: 'nuclear and radiological weapons' }
//   isLocked('H2O') -> { locked: false, category: null }
//   isLocked([a, b, c]) -> locked if any one is (check the result AND each ingredient)
// A plain element (its table numbers: mass, density) is never locked: numbers are not steps.

export const LOCKED = [
  { id: 'nuclear-weapon', category: 'nuclear and radiological weapons', words: ['nuclear bomb', 'atomic bomb', 'nuke', 'nuclear weapon', 'dirty bomb', 'radiological weapon'] },
  { id: 'chemical-weapon', category: 'chemical weapons', words: ['chemical weapon', 'nerve agent', 'poison gas weapon'] },
  { id: 'toxic-gas', category: 'making toxic gases', words: ['toxic gas', 'poison gas'] },
  { id: 'explosive', category: 'making explosives', words: ['explosives', 'explosive device'] },
  { id: 'biological-agent', category: 'biological agents and toxins', words: ['bioweapon', 'biological weapon', 'biological agent'] },
];
const byId = Object.fromEntries(LOCKED.map(l => [l.id, l]));

/** { locked, category } for a thing (string name or formula, { name, hazard }, or a list of them) */
export function isLocked(thing) {
  if (Array.isArray(thing)) { for (const t of thing) { const r = isLocked(t); if (r.locked) return r; } return { locked: false, category: null }; }
  if (thing && typeof thing === 'object') {
    if (thing.hazard && byId[thing.hazard]) return { locked: true, category: byId[thing.hazard].category };
    return isLocked([thing.name, thing.formula].filter(Boolean));
  }
  const s = ' ' + String(thing ?? '').toLowerCase() + ' ';
  for (const l of LOCKED) if (l.words.some(w => s.includes(w))) return { locked: true, category: l.category };
  return { locked: false, category: null };
}
