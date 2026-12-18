// Start Long Haul's local HTTP server, then run this with a path for the MP4.
// Requires Chrome/Chromium, Playwright, FFmpeg and Python 3 on the capture machine.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require(process.env.LH_PLAYWRIGHT || 'playwright');

const args = process.argv.slice(2);
const preview = args[0] === '--preview';
const out = path.resolve(args[preview ? 1 : 0] || (preview ? 'trailer-preview' : 'long-haul-trailer.mp4'));
const url = new URL(process.env.LH_GAME || 'http://127.0.0.1:8773/longhaul/');
const width = Number(process.env.LH_WIDTH || 1280);
const height = Math.round(width * 9 / 16 / 2) * 2;
const fps = 24;
const chrome = process.env.LH_CHROME;

async function main() {
  const { shots, duration } = await import('./shot-list.mjs');
  const browser = await chromium.launch({
    executablePath: chrome,
    args: process.env.LH_SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu'],
  });
  let ffmpeg, temp;
  try {
    const page = await browser.newPage({ viewport: {width, height} });
    page.setDefaultTimeout(120000);
    page.on('pageerror', error => console.error(error));
    await page.addInitScript(() => {
      localStorage.setItem('longhaul-prefs', JSON.stringify({ quality: 'lite', muted: true }));
    });
    await page.goto(url.href);
    await page.waitForFunction(() => !!window.__lh);
    await page.keyboard.press('Space');
    await page.waitForSelector('.lh-loading');
    await page.keyboard.type('thisisslow');
    await page.waitForFunction(() => window.__lh.state === 'menu');
    const stage = new URL('tools/trailer/stage.mjs', url).href;
    await page.evaluate(async ({ stage, width, height, fps, shadows }) => {
      const { createTrailer } = await import(stage);
      window.__trailer = await createTrailer({ width, height, fps, shadows });
    }, { stage, width, height, fps, shadows: process.env.LH_SHADOWS === '1' });

    let encode;
    if (preview) {
      await fs.mkdir(out, { recursive: true });
    } else {
      await fs.mkdir(path.dirname(out), { recursive: true });
      temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lh-trailer-'));
      const score = path.join(temp, 'score.wav');
      let start = 0;
      const cues = Object.fromEntries(shots.map(shot => {
        const at = start;
        start += shot.seconds;
        return [shot.id, { at, endCardAt: shot.endCardAt == null ? null : at + shot.endCardAt }];
      }));
      execFileSync(process.env.LH_PYTHON || 'python3', [path.join(__dirname, 'score.py'), score, String(duration), JSON.stringify(cues)]);
      ffmpeg = spawn(process.env.LH_FFMPEG || 'ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
        '-i', score, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', out,
      ], { stdio: ['pipe', 'inherit', 'inherit'] });
      encode = once(ffmpeg, 'close');
      ffmpeg.stdin.on('error', error => { if (error.code !== 'EPIPE') console.error(error); });
    }

    for (const [index, shot] of shots.entries()) {
      const started = Date.now();
      await page.evaluate(shot => window.__trailer.begin(shot), shot);
      if (preview) {
        for (const fraction of [.18, .49, .85]) {
          const frame = await page.evaluate(i => window.__trailer.frame(i), Math.floor(shot.seconds * fps * fraction));
          const name = `${String(index + 1).padStart(2, '0')}-${shot.id}-${Math.round(fraction * 100)}.jpg`;
          await fs.writeFile(path.join(out, name), Buffer.from(frame, 'base64'));
        }
      } else {
        for (let start = 0; start < shot.seconds * fps; start += 8) {
          const count = Math.min(8, shot.seconds * fps - start);
          const images = await page.evaluate(({ start, count }) => Array.from({ length: count }, (_, j) => window.__trailer.frame(start + j)), { start, count });
          for (const frame of images) {
            if (ffmpeg.exitCode !== null) throw new Error(`FFmpeg exited with status ${ffmpeg.exitCode}`);
            if (!ffmpeg.stdin.write(Buffer.from(frame, 'base64'))) await once(ffmpeg.stdin, 'drain');
          }
        }
      }
      process.stdout.write(`${index + 1}/${shots.length} ${shot.id} (${((Date.now() - started) / 1000).toFixed(1)}s)\n`);
    }

    if (ffmpeg) {
      ffmpeg.stdin.end();
      const [status] = await encode;
      if (status) throw new Error(`FFmpeg exited with status ${status}`);
    }
    process.stdout.write(`${out}\n`);
  } finally {
    if (ffmpeg && ffmpeg.exitCode === null) ffmpeg.kill();
    if (temp) await fs.rm(temp, { recursive: true, force: true });
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
