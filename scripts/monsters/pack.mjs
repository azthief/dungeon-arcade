#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packAtlas } from '../pose-atlas.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const [, , id, flag] = process.argv;
if (!id || !/^[a-z_]+$/.test(id) || (flag && flag !== '--preview') || process.argv.length > 4) {
  throw Error('Usage: node scripts/monsters/pack.mjs <id> [--preview]');
}
const config = JSON.parse(fs.readFileSync(path.join(here, id + '.json'), 'utf8'));
const regular = { width: 448, height: 320, feet: 292, columns: 4, count: 12 };
const humanoid = { width: 640, height: 448, feet: 412, columns: 5, count: 15 };
const monster = { width: 704, height: 480, feet: 444, columns: 3, count: 9 };
const size = config.sheets.reduce((n, sheet) => Math.max(n, ...sheet.frames), -1) + 1;
config.grid ??= size === 12 ? regular : size === 15 ? humanoid : monster;
packAtlas({
  root,
  id,
  config,
  cache: path.join(root, '.cache/monsters', id),
  output: path.join(root, 'public/assets/monsters', id + '.webp'),
  sources: path.join(here, 'art'),
  previewOnly: flag === '--preview',
});
