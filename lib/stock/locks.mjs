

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
