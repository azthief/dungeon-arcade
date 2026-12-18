import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Vite copies public/ before writeBundle runs. Only touch this build's copy,
// including when preview builds specify a different --outDir.
export function optimizeAssets(release = '') {
  return {
    name: 'optimize-game-images',
    apply: 'build',
    async writeBundle({ dir }) {
      const { default: sharp } = await import('sharp');
      const manifestPath = join(dir, 'assets', 'manifest.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      const webp = { quality: 84, alphaQuality: 100, smartSubsample: true };
      let bytesBefore = 0;
      let bytesAfter = 0;

      // Encode one atlas at a time to keep native memory bounded on Render.
      for (const group of ['portraits', 'backgrounds', 'sprites', 'icons']) {
        for (const [id, entry] of Object.entries(manifest[group])) {
          if (!entry.enabled || !/^assets\/[\w-]+\/[\w-]+\.(png|jpe?g)$/i.test(entry.path)) continue;
          const original = await readFile(join(dir, entry.path));
          const image = sharp(original);
          const target = entry.path.replace(/\.[^.]+$/, '.webp');
          const { size } = await image.clone().webp(webp).toFile(join(dir, target));
          bytesBefore += original.length;
          bytesAfter += size;
          entry.path = target;
          if (group === 'backgrounds' && id.startsWith('stage')) {
            entry.thumbnail = target.replace(/\.webp$/, '.thumb.webp');
            const thumb = await image.resize(192, 112).webp({ quality: 75 }).toFile(join(dir, entry.thumbnail));
            bytesAfter += thumb.size;
          }
        }
      }

      // These WebPs are also referenced directly by the game and art galleries.
      // Keep their URLs and all sprite grid dimensions intact. SpellArt reads
      // actual texture dimensions to support both sizes of the effects sheets.
      for (const group of ['procession', 'spells', 'monsters', 'fixtures']) {
        const folder = join(dir, 'assets', group);
        for (const name of await readdir(folder)) {
          if (!name.endsWith('.webp')) continue;
          const path = join(folder, name);
          const original = await readFile(path);
          const image = sharp(original);
          const options = { ...webp };
          if (group === 'procession') {
            if (name === 'bastion.webp') {
              image.resize({ width: 1440, withoutEnlargement: true });
              options.quality = 80;
            } else {
              image.resize({ height: 780, withoutEnlargement: true });
            }
          } else if (group === 'spells') {
            const { width } = await image.metadata();
            image.resize({ width: Math.round(width * 0.64) });
          }
          const optimized = await image.webp(options).toBuffer();
          if (optimized.length < original.length) await writeFile(path, optimized);
          bytesBefore += original.length;
          bytesAfter += Math.min(original.length, optimized.length);
        }
      }
      // Keep the standalone manifest for previews. The game can read its copy
      // immediately, without a blocking second request before title selection.
      const json = JSON.stringify(manifest);
      await writeFile(manifestPath, json);
      const indexPath = join(dir, 'index.html');
      const html = await readFile(indexPath, 'utf8');
      // Fetch the castle and the five paintings while the engine is loading.
      // Match the URLs used by HeroSelection, down to the version parameter.
      const version = release ? '?v=' + encodeURIComponent(release) : '';
      const hints = (await readdir(join(dir, 'assets/procession')))
        .filter(name => /^[a-z_]+\.webp$/.test(name))
        .map(name => '<link rel="preload" as="image" href="./assets/procession/' + name + version + '">')
        .join('\n');
      const tag = hints + '\n<script id="game-manifest" type="application/json">' + json.replaceAll('<', '\\u003c') + '</script>';
      await writeFile(indexPath, html.replace('</head>', () => tag + '\n</head>'));
      const mib = (bytes) => (bytes / 1048576).toFixed(1);
      console.log(`Game images: ${mib(bytesBefore)} MiB → ${mib(bytesAfter)} MiB (WebP)`);
    },
  };
}
