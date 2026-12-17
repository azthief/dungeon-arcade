#!/usr/bin/env node
/** Register unmodified, transparent pose drawings into one fixed-grid Phaser atlas. */
import fs from 'node:fs';
import path from 'node:path';
import { packAtlas } from '../pose-atlas.mjs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const [, , id, flag] = process.argv;
if (
  !['paladin', 'mercenary', 'witchhunter', 'cleric', 'mage'].includes(id) ||
  (flag && flag !== '--preview') ||
  process.argv.length > 4
) {
  throw Error('Usage: node scripts/heroes/pack.mjs paladin|mercenary|witchhunter|cleric|mage [--preview]');
}
const previewOnly = flag === '--preview';
const cache = path.join(root, '.cache/heroine', id);
const output = path.join(root, 'public/assets/sprites', id + '_battle.png');
const config = JSON.parse(fs.readFileSync(path.join(here, id + '.json'), 'utf8'));

config.grid = { width: 448, height: 336, feet: 308, columns: 8, count: 31, previewColumns: 6 };
packAtlas({ root, id, config, cache, output, sources: path.join(here, 'art', id), previewOnly });
