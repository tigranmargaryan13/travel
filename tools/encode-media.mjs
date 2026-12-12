// Encodes the homepage journey media listed in src/data/journey.json into public/journey/.
//   npm run media          (only re-encodes what changed)
//   npm run media -- --force
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import ffmpeg from 'ffmpeg-static';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'src/data/journey.json'), 'utf8'));
const out = path.join(root, 'public/journey');
const force = process.argv.includes('--force');
fs.mkdirSync(out, { recursive: true });

const run = (args) => {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
};
const probe = (file) => {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const m = /, (\d{2,5})x(\d{2,5})[, ]/.exec(r.stderr);
  return { w: +m[1], h: +m[2] };
};
const fresh = (dst, src) => !force && fs.existsSync(dst) && fs.statSync(dst).mtimeMs > fs.statSync(src).mtimeMs;
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

const manifest = {};
for (const ch of cfg.chapters) {
  for (const sc of ch.scenes) {
    const src = path.join(root, cfg.sourceDir, sc.source);
    if (!fs.existsSync(src)) { console.warn(`! missing source for ${sc.id}: ${sc.source}`); continue; }
    const { w, h } = probe(src);
    const focus = sc.focus ?? 0.5;
    // portrait crop (9:16) taken from the full source height
    const cw = even(Math.min(w, h * 9 / 16));
    const cx = Math.round((w - cw) * focus);
    const mobileCrop = `crop=${cw}:${h}:${cx}:0`;
    const dst = (s) => path.join(out, `${sc.id}${s}`);
    process.stdout.write(`• ${sc.id} (${w}x${h}) `);

    if (sc.type === 'image') {
      if (!fresh(dst('.jpg'), src)) run(['-i', src, '-vf', `scale='min(2400,iw)':-2`, '-q:v', '4', dst('.jpg')]);
      if (!fresh(dst('-m.jpg'), src)) run(['-i', src, '-vf', `${mobileCrop},scale=-2:'min(1920,ih)'`, '-q:v', '4', dst('-m.jpg')]);
      manifest[sc.id] = { type: 'image' };
    } else {
      const [t0, t1] = sc.trim ?? [0, 9999];
      const trim = ['-ss', String(t0), '-to', String(t1)];
      const scrub = sc.type === 'video';
      // short GOP so seeking backwards/forwards while scrolling is fast
      const enc = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        ...(scrub ? ['-g', '8', '-keyint_min', '1', '-sc_threshold', '0', '-bf', '0', '-crf', '30'] : ['-crf', '30'])];
      const dw = Math.min(w, 1280);
      if (!fresh(dst('.mp4'), src)) run([...trim, '-i', src, '-vf', `scale=${even(dw)}:-2`, ...enc, dst('.mp4')]);
      if (!fresh(dst('-m.mp4'), src)) run([...trim, '-i', src, '-vf', `${mobileCrop},scale=-2:'min(1280,ih)'`, ...enc, dst('-m.mp4')]);
      if (!fresh(dst('.jpg'), src)) run(['-ss', String(t0 + 0.05), '-i', src, '-frames:v', '1', '-vf', `scale=${even(dw)}:-2`, '-q:v', '5', dst('.jpg')]);
      if (!fresh(dst('-m.jpg'), src)) run(['-ss', String(t0 + 0.05), '-i', src, '-frames:v', '1', '-vf', `${mobileCrop},scale=-2:'min(1280,ih)'`, '-q:v', '5', dst('-m.jpg')]);
      manifest[sc.id] = { type: sc.type, duration: +(Math.min(t1, 9999) - t0).toFixed(3) };
    }
    const kb = (f) => (fs.existsSync(f) ? Math.round(fs.statSync(f).size / 1024) : 0);
    console.log(sc.type === 'image' ? `${kb(dst('.jpg'))} KB / ${kb(dst('-m.jpg'))} KB` : `${kb(dst('.mp4'))} KB / ${kb(dst('-m.mp4'))} KB`);
  }
}
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('done →', path.relative(root, out));
