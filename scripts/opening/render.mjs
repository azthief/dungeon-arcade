// Pass a list of frame numbers to inspect individual shots.
import { renderFilm } from '../film/render.mjs';
await renderFilm({ frames: process.argv.slice(2).map(Number) });
