// node scripts/ending/render.mjs [classId] [frame numbers ...]
import { renderFilm } from '../film/render.mjs';
const heroes = ['paladin', 'mercenary', 'witchhunter', 'cleric', 'mage'];
const [id, ...frames] = process.argv.slice(2);
if (id && !heroes.includes(id)) throw Error('Expected one of ' + heroes.join(', '));
for (const ending of id ? [id] : heroes) await renderFilm({ ending, frames: frames.map(Number) });
