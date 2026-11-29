

//   const { skin, fill, glue } = fillSkin(world, { pos, idx }, { skin: 'silicone', wall: 0.04, fill: 'oobleck', colliders, cells });
//     skin: any playdough-form material in materials.mjs (silicone, rubber, foam, modelling clay, paraffin wax...)
//     fill: 'oobleck' (+ dial), any playdough-form material ('polyester fibrefill' = a plush toy, 'foam', 'modelling clay'), or 'air' (nothing: it sags)
//   after world.finalize() + begin(): glue.set(world, 0.05) (the skin holds its fill where they touch). Returns kg of both.
import { make } from './materials.mjs';
import { hollow } from './hollow.mjs';
import { oobleck } from './oobleck.mjs';
import { STOCK } from './stock.mjs';
export function fillSkin(world, shape, o = {}) {
  const h = hollow(shape, { wall: o.wall ?? 0.03 }), n = shape.pos.length / 3, cells = o.cells || [10, 14, 10], colliders = o.colliders || [];
  const shell = { positions: new Float32Array([...shape.pos, ...h.inside.pos]), index: new Uint32Array([...shape.idx, ...h.inside.idx.map(v => v + n)]) };
  const inside = { positions: new Float32Array(h.inside.pos), index: new Uint32Array(shape.idx) };
  const skin = make(world, o.skin || 'silicone', shell, { colliders, cells, ...(o.skinDial ? { dial: o.skinDial } : {}) });
  let fill = null, glue = { set() {} };
  if ((o.fill || 'oobleck') !== 'air') { fill = o.fill === 'oobleck' || !o.fill ? oobleck(world, inside, { dial: o.fillDial || 'classic', colliders, cells }) : make(world, o.fill, inside, { colliders, cells });
    glue = STOCK.glue(world, skin, fill); }
  return { skin, fill, glue, wall: h.wall, kg: { skin: +skin.kg.toFixed(2), fill: fill ? +fill.kg.toFixed(2) : 0 }, outerVerts: n };
}
