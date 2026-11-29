#!/usr/bin/env node
// Builds the Tell demo video from video/edl.json.
//
//   node video/assemble.mjs              -> videos/<output>.mp4 (+ -silent.mp4, -clean.mp4, .srt)
//   node video/assemble.mjs --frames     -> also writes one still per segment to videos/frames/
//   node video/assemble.mjs --cards-only -> only render the PNGs to videos/build/png/ (fast design check)
//   node video/assemble.mjs --tts        -> also (re)makes the placeholder TTS voice-over from the captions
//   node video/assemble.mjs --final      -> refuses to build if any shot or number is still missing
//   node video/assemble.mjs --edl other.json --out name
//
// Footage: put files in videos/inbox/ named after each segment's "file" (any of .mov .mp4 .m4v .webm).
// Voice:   videos/inbox/vo/<segment id>.(m4a|wav|mp3|aif) is placed at that segment's start, and/or one
//          videos/inbox/voiceover.(m4a|wav|mp3|aif) from 0:00. Without voice the main file has a silent track.
// Outputs: <out>.mp4       captions burned in + voice (or silence)
//          <out>-silent.mp4 captions burned in, no audio stream
//          <out>-clean.mp4  no burned captions, the captions as a soft subtitle track (for upload with CC)
//          <out>.srt        the captions
// Footage is always fitted inside the frame (letterbox/pillarbox on map paper), never cropped, so the
// "Google Maps" attribution in a recording can't be cut off by this script.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderAll } from './render-cards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const VIDEOS = path.join(ROOT, 'videos');
const INBOX = path.join(VIDEOS, 'inbox');
const BUILD = path.join(VIDEOS, 'build');
const FPS = 30;
const PAPER = '0xf4f7f5';
// every segment is encoded as limited-range BT.709 yuv420p WITH tags: concat -c copy takes the first segment's tags,
// and a full-range (JPEG-born) web segment first would make every card look grey
const X264 = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'slow', '-crf', '10', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS), '-g', String(FPS * 2), '-video_track_timescale', '15360'];

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const edlPath = path.resolve(opt('--edl') ?? path.join(HERE, 'edl.json'));
const edl = JSON.parse(readFileSync(edlPath, 'utf8'));
const OUT = opt('--out') ?? edl.output ?? 'draft';
const flags = edl.flags ?? {};
const vars = edl.vars ?? {};
const findFile = (dir, base, exts) => exts.map((e) => path.join(dir, base + e)).find(existsSync);
const VIDEO_EXT = ['.mov', '.mp4', '.m4v', '.webm', '.MOV', '.MP4'];
const active = (x) => (!x.onlyIf || flags[x.onlyIf]) && (!x.unless || !flags[x.unless]);

const ff = (a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
const probe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const AUDIO_EXT = ['.m4a', '.wav', '.mp3', '.aif', '.aiff'];
const fillText = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k]?.value != null ? String(vars[k].value) : '[from real take]'));
const usedVars = (s) => [...(s ?? '').matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);

// ---------- timeline ----------
// "optional": true = only in the video once its footage file exists (e.g. the owner's real-iPhone slot)
const segs = edl.segments.filter(active).filter((s) => !s.optional || (s.file && findFile(INBOX, s.file, VIDEO_EXT))).map((s) => ({ ...s, captions: (s.captions ?? []).filter(active) }));
let t = 0;
for (const s of segs) { s.start = t; t += s.dur; }
const total = t;
const max = edl.maxSeconds ?? 179;
if (total > max) { console.error(`Total ${total}s is over the ${max}s limit. Shorten segments in ${path.relative(ROOT, edlPath)}.`); process.exit(1); }
for (const s of segs) for (const c of s.captions) if (c.t + c.d > s.dur + 1e-6) { console.error(`${s.id}: caption "${c.text}" runs past the segment end`); process.exit(1); }
// reading speed: at most ~3 words a second, so the story reads with the sound off
for (const s of segs) for (const c of s.captions) { const w = fillText(c.text).split(/\s+/).filter((x) => /\w/.test(x)).length; if (w / c.d > (edl.maxWordsPerSecond ?? 3.05)) console.warn(`  SLOW DOWN ${s.id}: ${w} words in ${c.d} s (${(w / c.d).toFixed(1)}/s): "${c.text}"`); }

const missingShots = [];
for (const s of segs) {
  if (s.kind === 'card') continue;
  s.footage = s.file ? findFile(INBOX, s.file, VIDEO_EXT) : undefined;
  if (!s.footage) missingShots.push(s);
  // "mark": start at a marker of the take (videos/inbox/<file>.take.json, or .marks.tsv for Simulator takes) + "off" seconds
  if (s.footage && s.mark) {
    const tj = path.join(INBOX, `${s.file}.take.json`), tsv = path.join(INBOX, `${s.file}.marks.tsv`);
    const marks = existsSync(tj) ? JSON.parse(readFileSync(tj, 'utf8')).markers
      : existsSync(tsv) ? readFileSync(tsv, 'utf8').trim().split('\n').map((l) => { const [t, label] = l.split('\t'); return { t: Number(t) - (s.movOffset ?? 0), label }; }) : [];
    const hit = marks.find((x) => x.label === s.mark);
    if (!hit) { console.error(`${s.id}: no marker "${s.mark}" in ${s.file}`); process.exit(1); }
    s.in = Math.max(0, +(hit.t + (s.off ?? 0)).toFixed(2));
  }
}
const missingVars = [...new Set(segs.flatMap((s) => [...s.captions.flatMap((c) => usedVars(c.text)), ...Object.values(s.card ?? {}).flatMap((v) => (typeof v === 'string' ? usedVars(v) : []))]))].filter((k) => vars[k]?.value == null);
const draft = missingShots.length > 0 || missingVars.length > 0;
if (draft && flag('--final')) {
  console.error('Not final. Missing shots:', missingShots.map((s) => `${s.id} -> videos/inbox/${s.file}.*`).join(', ') || 'none');
  console.error('Numbers still to fill from a real take:', missingVars.join(', ') || 'none');
  process.exit(1);
}

// ---------- render PNGs ----------
rmSync(BUILD, { recursive: true, force: true });
for (const d of ['png', 'seg']) mkdirSync(path.join(BUILD, d), { recursive: true });
const png = (name) => path.join(BUILD, 'png', name + '.png');
const jobs = [];
const WHO = { iphone: "JAKE'S IPHONE SHOT HERE", web: 'WEB SCREEN RECORDING HERE', mac: 'MAC SCREEN RECORDING HERE' };
for (const s of segs) {
  if (s.kind === 'card') jobs.push({ out: png(s.id), card: s.card });
  else if (!s.footage && s.card) jobs.push({ out: png(s.id), card: s.card }); // a placeholder with its own card
  else if (!s.footage) jobs.push({ out: png(s.id), card: {
    template: 'placeholder', who: `${WHO[s.source] ?? 'FOOTAGE HERE'} — ${s.dur} s`,
    meta: `${s.id} · ${fmtClock(s.start)}–${fmtClock(s.start + s.dur)}`,
    how: { web: `Record with <code>node video/record-web.mjs --shot ${s.file}</code>`, iphone: 'iPhone screen recording from Control Center (or <code>video/record-sim.sh</code> for the Simulator).', mac: 'Whole-screen recording on the Mac: Cmd+Shift+5.' }[s.source] ?? '',
    what: s.what, mustShow: s.mustShow, drop: `videos/inbox/${s.file}.mov`,
  } });
  s.captions.forEach((c, i) => jobs.push({ out: png(`${s.id}-cap${i}`), card: { template: 'caption', text: c.text, pos: s.capPos }, transparent: true }));
  if (s.badge) jobs.push({ out: png(`${s.id}-badge`), card: { template: 'badge', ...s.badge }, transparent: true });
  if (s.side) jobs.push({ out: png(`${s.id}-side`), card: { template: 'side', ...s.side }, transparent: true });
}
const stampText = draft ? ['DRAFT', missingShots.length && `${missingShots.length} shot${missingShots.length === 1 ? '' : 's'} missing`, missingVars.length && `${missingVars.length} number${missingVars.length === 1 ? '' : 's'} to fill`].filter(Boolean).join(' · ') : null;
if (stampText) jobs.push({ out: png('stamp'), card: { template: 'stamp', text: stampText }, transparent: true });
console.log(`Rendering ${jobs.length} PNGs…`);
const warnings = await renderAll(jobs, { ...vars, __flags: flags });
for (const w of warnings) console.warn('  WARN', w);
if (flag('--cards-only')) { console.log(`PNGs in ${path.relative(ROOT, path.join(BUILD, 'png'))}/`); process.exit(warnings.length ? 1 : 0); }

// ---------- zoom ----------
// "crop": {x, y, w?, h?} or {w?, h?, keys: [{t, x, y}, ...]} in 1920x1080 source pixels. The cropped area is scaled into
// the top 1920x880 of the frame; the 200 px band below stays map paper and holds the captions, so they never cover
// the app. Default size 1280x587 = 1.5x. Between keys the crop pans with an ease-in-out.
const BAND = 200, CW = 1920, CH = 1080 - BAND;
function cropFilter(c, Z = 1) {
  // Z: the footage's work scale (2880x1620 hi-DPI takes = 1.5). Crop numbers stay in 1920x1080 units.
  if (!c) return Z === 1 ? '' : `,scale=1920:1080:flags=lanczos,setsar=1`;
  // fit: the whole frame, scaled to sit above the caption band (nothing cut off)
  if (c.fit) return `,scale=-2:${CH}:flags=lanczos,setsar=1,pad=1920:1080:(ow-iw)/2:0:color=${PAPER},drawbox=x=0:y=${CH}:w=1920:h=2:color=0xc3cec8:t=fill`;
  const w0 = c.w ?? Math.round(CW / 1.5), h0 = c.h ?? Math.round((w0 * CH) / CW);
  const w = Math.round(w0 * Z), h = Math.round(h0 * Z);
  const keys = (c.keys ?? [{ t: 0, x: c.x, y: c.y }]).map((k) => ({ t: k.t, x: Math.round(k.x * Z), y: Math.round(k.y * Z) }));
  const axis = (k) => {
    let e = String(keys.at(-1)[k]);
    for (let i = keys.length - 2; i >= 0; i--) {
      const a = keys[i], b = keys[i + 1], d = Math.max(0.01, b.t - a.t);
      const p = `((t-${a.t})/${d})`;
      e = `if(lt(t,${a.t}),${a[k]},if(lt(t,${b.t}),${a[k]}+(${b[k] - a[k]})*${p}*${p}*(3-2*${p}),${e}))`;
    }
    return e;
  };
  // a crop with another shape than 1920x880 is fitted inside that area on map paper (never stretched)
  const k = Math.min(CW / w0, CH / h0, c.maxScale ?? Infinity), ow = Math.min(CW, Math.round((w0 * k) / 2) * 2), oh = Math.min(CH, Math.round((h0 * k) / 2) * 2);
  return `,crop=${w}:${h}:'${axis('x')}':'${axis('y')}',scale=${ow}:${oh}:flags=lanczos,setsar=1,pad=1920:1080:(${CW}-iw)/2:(${CH}-ih)/2:color=${PAPER},drawbox=x=0:y=${CH}:w=1920:h=2:color=0xc3cec8:t=fill`;
}

// ---------- segments ----------
function buildSegment(s, withCaps) {
  const inputs = [];
  let base;
  if (s.kind !== 'card' && s.footage) {
    if (s.in) inputs.push('-ss', String(s.in));
    // "speed": 2 = plays twice as fast (the segment says so on screen with a badge)
    // "use": only the first N seconds of footage, then the last frame is held (a still screen outlasting the take's next action)
    inputs.push('-t', String(Math.min(s.use ?? Infinity, s.dur) * (s.speed ?? 1)), '-i', s.footage);
    // srcCrop: cut the ORIGINAL footage first (e.g. one card of a native-resolution phone recording), so it stays sharp
    const sc = s.srcCrop ? `crop=${s.srcCrop.w}:${s.srcCrop.h}:${s.srcCrop.x}:${s.srcCrop.y},` : '';
    const fw = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', s.footage]).toString().trim());
    const Z = !s.srcCrop && fw >= 2880 ? 1.5 : 1, WW = 1920 * Z, WH = 1080 * Z;
    base = `[0:v]${sc}${s.speed ? `setpts=(PTS-STARTPTS)/${s.speed},` : ''}scale=${WW}:${WH}:force_original_aspect_ratio=decrease:flags=lanczos:out_range=tv:out_color_matrix=bt709,pad=${WW}:${WH}:(ow-iw)/2:(oh-ih)/2:color=${PAPER},setsar=1,fps=${FPS},format=yuv420p,tpad=stop_mode=clone:stop_duration=${s.dur},trim=duration=${s.dur},setpts=PTS-STARTPTS${cropFilter(s.crop, Z)}`;
  } else {
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(s.dur), '-i', png(s.id));
    base = `[0:v]setsar=1,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p`;
  }
  const chain = [base + '[v0]'];
  let last = 'v0', n = 1;
  const over = (file, a, b, fade) => {
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(s.dur), '-i', file);
    const f = fade ? `,fade=t=in:st=${a}:d=0.15:alpha=1,fade=t=out:st=${Math.max(a, b - 0.15)}:d=0.15:alpha=1` : '';
    chain.push(`[${n}:v]format=rgba${f}[o${n}]`);
    chain.push(`[${last}][o${n}]overlay=0:0:enable='between(t,${a},${b})'[v${n}]`);
    last = `v${n}`; n++;
  };
  // a badge is part of the picture (e.g. OFFLINE), so it is in the clean version too
  if (s.side) over(png(`${s.id}-side`), 0, s.dur, false);
  if (s.badge) over(png(`${s.id}-badge`), s.badge.t ?? 0, s.badge.d != null ? (s.badge.t ?? 0) + s.badge.d : s.dur, true);
  if (withCaps) s.captions.forEach((c, i) => over(png(`${s.id}-cap${i}`), c.t, c.t + c.d, true));
  if (stampText) over(png('stamp'), 0, s.dur, false);
  if (s.fadeOut) { chain.push(`[${last}]fade=t=out:st=${s.dur - s.fadeOut}:d=${s.fadeOut}[vf]`); last = 'vf'; }
  chain.push(`[${last}]format=yuv420p[out]`);
  const out = path.join(BUILD, 'seg', `${s.id}${withCaps ? '' : '-clean'}.mp4`);
  ff([...inputs, '-filter_complex', chain.join(';'), '-map', '[out]', '-an', ...X264, '-t', String(s.dur), out]);
  return out;
}
const lists = { caps: [], clean: [] };
for (const s of segs) {
  process.stdout.write(`  ${s.id} ${s.kind}${s.footage ? ' (footage: ' + path.basename(s.footage) + ')' : s.kind === 'card' ? '' : ' (PLACEHOLDER)'} ${s.dur}s\n`);
  lists.caps.push(buildSegment(s, true));
  lists.clean.push(buildSegment(s, false));
}

// ---------- captions ----------
const srtTime = (x) => { const ms = Math.round(x * 1000); const p = (v, w = 2) => String(v).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const cues = segs.flatMap((s) => s.captions.map((c) => ({ a: s.start + c.t, b: s.start + c.t + c.d, text: fillText(c.text) })));
const srtPath = path.join(VIDEOS, `${OUT}.srt`);
writeFileSync(srtPath, cues.map((c, i) => `${i + 1}\n${srtTime(c.a)} --> ${srtTime(c.b)}\n${c.text}\n`).join('\n'));

// ---------- draft voice (TTS) ----------
// --tts: a PLACEHOLDER voice-over from the captions with macOS `say` (best installed English voice), one clip per caption,
// placed at its start and sped up (max 1.3x) only if it would run into the next one. Saved as
// videos/inbox/voiceover-draft-tts.m4a. The owner's own videos/inbox/voiceover.* always wins over it.
if (flag('--tts')) {
  const dir = path.join(BUILD, 'tts'); mkdirSync(dir, { recursive: true });
  const voices = execFileSync('say', ['-v', '?']).toString();
  const VOICE = ['Ava (Premium)', 'Zoe (Premium)', 'Evan (Premium)', 'Ava (Enhanced)', 'Samantha (Enhanced)', 'Daniel', 'Samantha'].find((v) => voices.includes(v + ' ')) ?? 'Samantha';
  const speak = (t) => t.replace(/(\d)\s?km\b/g, '$1 kilometres').replace(/(\d)\s?m\b/g, '$1 metres').replace(/[“”]/g, '"').replace(/on_device/g, 'on device').replace(/…/g, '...');
  const parts = [];
  cues.forEach((c, i) => {
    const f = path.join(dir, `c${String(i).padStart(3, '0')}.aiff`);
    execFileSync('say', ['-v', VOICE, '-r', '186', '-o', f, speak(c.text)]);
    const d = probe(f), room = Math.max(0.5, (cues[i + 1]?.a ?? total) - c.a - 0.12);
    const tempo = d > room ? Math.min(1.3, d / room) : 1;
    if (d / tempo > room + 0.05) console.warn(`  TTS overruns by ${(d / tempo - room).toFixed(1)} s: "${c.text}"`);
    parts.push({ f, at: c.a, tempo });
  });
  const a = ['-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'];
  const fc = [];
  parts.forEach((v, i) => { a.push('-i', v.f); fc.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo${v.tempo > 1 ? `,atempo=${v.tempo.toFixed(3)}` : ''},adelay=${Math.round(v.at * 1000)}:all=1[a${i}]`); });
  fc.push(`[0:a]${parts.map((_, i) => `[a${i}]`).join('')}amix=inputs=${parts.length + 1}:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5[aout]`);
  const out = path.join(INBOX, 'voiceover-draft-tts.m4a');
  ff([...a, '-filter_complex', fc.join(';'), '-map', '[aout]', '-t', String(total), '-c:a', 'aac', '-b:a', '160k', out]);
  console.log(`Draft TTS voice (${VOICE}): ${path.relative(ROOT, out)}`);
}

// ---------- audio ----------
const voice = [];
const global = findFile(INBOX, 'voiceover', AUDIO_EXT) ?? findFile(INBOX, 'voiceover-draft-tts', AUDIO_EXT);
if (global) voice.push({ file: global, at: 0 });
for (const s of segs) { const f = findFile(path.join(INBOX, 'vo'), s.id, AUDIO_EXT); if (f) voice.push({ file: f, at: s.start }); }
const audio = path.join(BUILD, 'audio.wav');
// "sound": self-made sound design, synthesized here with ffmpeg (no samples, no third-party audio, no licence needed):
// a quiet warm pad for the whole film + soft bell tones at named beats ({seg, off, freq}), loudness-normalised to "lufs".
const sound = edl.sound && !voice.length ? edl.sound : null;
if (sound) {
  const segStart = Object.fromEntries(segs.map((s) => [s.id, s.start]));
  const T = total.toFixed(2);
  // pad: A-major-ish drone with a slow swell, lowpassed; never louder than the tones
  const pad = `aevalsrc='0.20*sin(2*PI*110*t)+0.13*sin(2*PI*164.81*t)+0.09*sin(2*PI*220*t)+0.05*sin(2*PI*277.18*t)+0.03*sin(2*PI*329.63*t)|0.20*sin(2*PI*110.4*t)+0.13*sin(2*PI*164.5*t)+0.09*sin(2*PI*220.6*t)+0.05*sin(2*PI*277.6*t)+0.03*sin(2*PI*329.2*t)':s=48000:d=${T},volume='0.55+0.45*sin(2*PI*t/14)':eval=frame,lowpass=f=900,afade=t=in:d=3,afade=t=out:st=${(total - 4).toFixed(2)}:d=4`;
  const a = ['-f', 'lavfi', '-i', pad];
  const fc = [];
  (sound.tones ?? []).forEach((tn, i) => {
    const at = (segStart[tn.seg] ?? 0) + (tn.off ?? 0), f = tn.freq ?? 660, g = tn.gain ?? 1;
    a.push('-f', 'lavfi', '-i', `aevalsrc='${(0.5 * g).toFixed(3)}*(sin(2*PI*${f}*t)+0.35*sin(2*PI*${f * 2}*t)*exp(-2*t)+0.15*sin(2*PI*${f * 3}*t)*exp(-4*t))*exp(-1.6*t)*min(1,t*80)':s=48000:d=3.5`);
    fc.push(`[${i + 1}:a]aformat=channel_layouts=stereo,aecho=0.6:0.4:120|240:0.25|0.15,adelay=${Math.round(at * 1000)}:all=1[t${i}]`);
  });
  const n = (sound.tones ?? []).length;
  fc.push(`[0:a]volume=${sound.padGain ?? 0.5}[pad]`);
  fc.push(`[pad]${Array.from({ length: n }, (_, i) => `[t${i}]`).join('')}amix=inputs=${n + 1}:normalize=0:duration=first,loudnorm=I=${sound.lufs ?? -26}:TP=-3:LRA=11[aout]`);
  ff([...a, '-filter_complex', fc.join(';'), '-map', '[aout]', '-t', T, '-ar', '48000', audio]);
} else {
  const a = ['-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'];
  const fc = [];
  voice.forEach((v, i) => { a.push('-i', v.file); fc.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(v.at * 1000)}:all=1[a${i}]`); });
  fc.push(`[0:a]${voice.map((_, i) => `[a${i}]`).join('')}amix=inputs=${voice.length + 1}:normalize=0:duration=first[aout]`);
  ff([...a, '-filter_complex', fc.join(';'), '-map', '[aout]', '-t', String(total), audio]);
}

// ---------- concat + mux ----------
const concat = (files, name) => { const l = path.join(BUILD, name); writeFileSync(l, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n')); return l; };
const main = path.join(VIDEOS, `${OUT}.mp4`);
const silent = path.join(VIDEOS, `${OUT}-silent.mp4`);
const clean = path.join(VIDEOS, `${OUT}-clean.mp4`);
const capsList = concat(lists.caps, 'caps.txt');
const cleanList = concat(lists.clean, 'clean.txt');
ff(['-f', 'concat', '-safe', '0', '-i', capsList, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(total), '-movflags', '+faststart', main]);
ff(['-f', 'concat', '-safe', '0', '-i', capsList, '-map', '0:v', '-c:v', 'copy', '-an', '-t', String(total), '-movflags', '+faststart', silent]);
ff(['-f', 'concat', '-safe', '0', '-i', cleanList, '-i', audio, '-i', srtPath, '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-t', String(total), '-movflags', '+faststart', clean]);

const dur = probe(main);
console.log(`\n${path.relative(ROOT, main)}  ${fmtClock(dur)} (${dur.toFixed(2)} s, limit ${fmtClock(max)})`);
console.log(`${path.relative(ROOT, silent)}\n${path.relative(ROOT, clean)}\n${path.relative(ROOT, srtPath)}  (${cues.length} captions)`);
console.log(`Voice files used: ${voice.length ? voice.map((v) => path.relative(ROOT, v.file)).join(', ') : sound ? 'none (synthesized sound design: pad + ' + (sound.tones ?? []).length + ' tones)' : 'none (silent track)'}`);
if (draft) {
  console.log(`\nDRAFT. Missing footage (${missingShots.length}):`);
  for (const s of missingShots) console.log(`  ${s.id.padEnd(5)} ${fmtClock(s.start)}  videos/inbox/${s.file}.mov  (${s.source}, ${s.dur} s)`);
  if (missingVars.length) console.log(`Numbers to fill in ${path.relative(ROOT, edlPath)} "vars" from a real take: ${missingVars.join(', ')}`);
}
if (dur > max + 0.05) { console.error(`Output is ${dur.toFixed(2)} s, over the limit.`); process.exit(1); }

// ---------- stills for review ----------
if (flag('--frames')) {
  const dir = path.join(VIDEOS, 'frames');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const s of segs) {
    const c = s.captions[Math.min(1, s.captions.length - 1)];
    const at = s.start + (c ? c.t + c.d / 2 : s.dur / 2);
    ff(['-ss', at.toFixed(2), '-i', main, '-frames:v', '1', path.join(dir, `${s.id}.png`)]);
  }
  console.log(`Stills: ${path.relative(ROOT, dir)}/<segment>.png`);
}

function fmtClock(x) { const m = Math.floor(x / 60); const s = x - m * 60; return `${m}:${s.toFixed(s % 1 ? 1 : 0).padStart(s % 1 ? 4 : 2, '0')}`; }
