// Safe Recorder: 3-second mic test. Uses the same mic settings and the same
// Web Audio -> MediaRecorder (Opus 192k) path as real recording, then analyzes the result.
(() => {
  const $ = (id) => document.getElementById(id);
  const db = (x) => (x > 0 ? 20 * Math.log10(x) : -120);
  const f = (n, d = 1) => n.toFixed(d);
  const bn = (s) => String(s).replace(/\d/g, (c) => '০১২৩৪৫৬৭৮৯'[c]);
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const LBL = { ok: 'ঠিক আছে', warn: 'সতর্কতা', bad: 'সমস্যা' };

  function analyze(buf) {
    const sr = buf.sampleRate, ch = buf.numberOfChannels;
    const d = [];
    for (let c = 0; c < ch; c++) d.push(buf.getChannelData(c));
    const skip = Math.min(Math.round(sr * 0.2), Math.floor(buf.length / 3)); // encoder start-up
    const n = buf.length - skip;
    let peak = 0, sum = 0, clip = 0;
    for (let c = 0; c < ch; c++) {
      for (let i = skip; i < buf.length; i++) {
        const x = d[c][i], a = x < 0 ? -x : x;
        if (a > peak) peak = a;
        if (a >= 0.99) clip++;
        sum += x;
      }
    }
    const dc = sum / (n * ch);
    const win = Math.max(1, Math.round(sr * 0.05)), wd = [];
    for (let s = skip; s + win <= buf.length; s += win) {
      let q = 0;
      for (let c = 0; c < ch; c++) for (let i = s; i < s + win; i++) q += d[c][i] * d[c][i];
      wd.push(db(Math.sqrt(q / (win * ch))));
    }
    const so = wd.slice().sort((a, b) => a - b);
    const nf = so[Math.floor(so.length * 0.1)], vl = so[Math.floor(so.length * 0.9)];
    let run = 0, drops = 0;
    const minRun = Math.round(sr * 0.02);
    for (let i = skip; i < buf.length; i++) {
      if (d[0][i] === 0) run++; else { if (run >= minRun) drops++; run = 0; }
    }
    return { peak: db(peak), nf, vl, snr: vl - nf, clip, clipPct: (clip / (n * ch)) * 100, dc, drops, dur: buf.duration };
  }

  function rows(a, se, label, sr) {
    const R = [];
    const add = (name, val, st, why, fix) => R.push({ name, val, st, why, fix });

    const bt = /bluetooth|hands-free|handsfree|headset|airpods|buds/i.test(label || '');
    const rate = se.sampleRate || sr;
    add('মাইক ডিভাইস', label || 'অজানা', bt ? 'warn' : 'ok',
      'ব্লুটুথ হেডসেটের মাইক সাধারণত ৮–১৬ kHz এ নেমে যায়, তাই শব্দ ফোনের মতো ঘোলা শোনায় এবং হঠাৎ খারাপ হতে পারে।',
      'ওয়্যার্ড বা USB মাইক ব্যবহার করুন।');
    add('মাইকের স্যাম্পল রেট', f(rate / 1000, rate % 1000 ? 1 : 0) + ' kHz', rate >= 44100 ? 'ok' : rate >= 32000 ? 'warn' : 'bad',
      'ভালো: ৪৪.১ বা ৪৮ kHz। ৩২ এর নিচে হলে উচ্চ পিচের শব্দ (স, শ) কেটে যায়।',
      'Windows সাউন্ড সেটিংসে মাইকের ফরম্যাট ৪৮০০০ Hz করুন, ব্লুটুথ এড়ান।');
    add('অটো গেইন (AGC)', se.autoGainControl ? 'চালু' : 'বন্ধ', se.autoGainControl ? 'warn' : 'ok',
      'AGC নিজে নিজে ভলিউম ওঠানামা করায়। কথার ফাঁকে নয়েজ ফুলে ওঠে, জোরে বললে হঠাৎ নেমে যায়। রেকর্ডিংয়ের মাঝে শব্দ খারাপ হওয়ার একটা বড় কারণ এটা।',
      'নিচের AGC টিক তুলে দিন, মাইক লেভেল Windows-এ ঠিক করুন।');
    add('নয়েজ সাপ্রেশন', se.noiseSuppression ? 'চালু' : 'বন্ধ', se.noiseSuppression ? 'warn' : 'ok',
      'ব্রাউজারের নয়েজ কমানো কণ্ঠের শুরু বা শেষ কেটে দিতে পারে, কণ্ঠ ধাতব শোনাতে পারে।',
      'ঘর শান্ত হলে বন্ধ রাখুন, পরে এডিটরে নয়েজ রিমুভ করুন।');
    const p = a.peak, pst = p >= -0.5 ? 'bad' : p >= -3 ? 'warn' : p >= -12 ? 'ok' : p >= -20 ? 'warn' : 'bad';
    add('সর্বোচ্চ পিক', f(p) + ' dBFS', pst,
      'ভালো: -৩ থেকে -১২। -৩ এর উপরে ক্লিপিং ঝুঁকি, -২০ এর নিচে অনেক নিচু।',
      p > -3 ? 'মাইক গেইন কমান বা মাইক থেকে একটু দূরে বসুন।' : 'মাইক গেইন বাড়ান বা মাইকের কাছে আসুন।');
    const v = a.vl, vst = v >= -10 ? 'bad' : v >= -14 ? 'warn' : v >= -26 ? 'ok' : v >= -32 ? 'warn' : 'bad';
    add('কণ্ঠের লেভেল (RMS)', f(v) + ' dBFS', vst,
      'ভালো: -২৬ থেকে -১৪। কথা না বললে এটা কম দেখাবে।',
      v > -14 ? 'গেইন কমান।' : 'গেইন বাড়ান বা মাইকের কাছে বসুন।');
    const nst = a.nf < -60 ? 'ok' : a.nf < -50 ? 'warn' : 'bad';
    add('নয়েজ ফ্লোর', f(a.nf) + ' dBFS', nst,
      'ভালো: -৬০ এর নিচে। -৫০ এর উপরে ফ্যান, এসি বা মাইকের হিস স্পষ্ট শোনা যাবে। (শেষে একটু চুপ থাকলে ঠিকমতো মাপা যায়।)',
      'ফ্যান/এসি বন্ধ করুন, মাইক মুখের কাছে আনুন।');
    const sst = a.snr >= 40 ? 'ok' : a.snr >= 30 ? 'warn' : 'bad';
    add('সিগন্যাল-টু-নয়েজ', f(a.snr, 0) + ' dB', sst, 'ভালো: ৪০ dB+। ৩০ এর নিচে নয়েজ কানে লাগবে।', 'ব্যাকগ্রাউন্ড শব্দ কমান অথবা মাইকের কাছে যান।');
    const cst = a.clip === 0 ? 'ok' : a.clipPct < 0.01 ? 'warn' : 'bad';
    add('ক্লিপিং', a.clip === 0 ? 'নেই' : a.clip + ' স্যাম্পল', cst,
      'শব্দ কেটে গেলে পরে ঠিক করা যায় না। (সিস্টেম সাউন্ড আর মাইক একসাথে চালু থাকলে দুটো যোগ হয়ে আরও সহজে ক্লিপ করে, এই টেস্টে শুধু মাইক ধরা হয়।)',
      'গেইন কমিয়ে আবার টেস্ট করুন।');
    const dst = Math.abs(a.dc) < 0.005 ? 'ok' : Math.abs(a.dc) < 0.02 ? 'warn' : 'bad';
    add('DC অফসেট', f(a.dc * 100, 2) + '%', dst, 'ভালো: ০.৫% এর কম।', 'মাইক/সাউন্ড কার্ড বদলে দেখুন।');
    add('হঠাৎ নীরবতা (ড্রপআউট)', a.drops === 0 ? 'নেই' : a.drops + ' বার', a.drops === 0 ? 'ok' : a.drops < 3 ? 'warn' : 'bad',
      'শূন্য শব্দের ছোট বিরতি। USB/ব্লুটুথ বা CPU চাপের লক্ষণ।', 'USB পোর্ট বদলান, ভারী অ্যাপ বন্ধ রাখুন।');
    return R;
  }

  function show(R) {
    const bad = R.filter((r) => r.st === 'bad').length, warn = R.filter((r) => r.st === 'warn').length;
    const vc = bad ? '#e11d2e' : warn ? '#f59e0b' : '#14a44d';
    const vt = bad ? 'সমস্যা আছে, রেকর্ডিংয়ের আগে লাল বিষয়গুলো ঠিক করুন।' : warn ? 'মোটামুটি চলবে, তবে কিছু বিষয়ে উন্নতি করলে ভালো।' : 'সব ঠিক আছে, রেকর্ড শুরু করতে পারেন।';
    const col = { ok: '#14a44d', warn: '#f59e0b', bad: '#e11d2e' };
    let h = `<div style="margin:10px 0;padding:10px 12px;border-radius:8px;font-weight:700;background:${vc};color:${warn && !bad ? '#111827' : '#fff'}">${vt}</div>`;
    R.forEach((r) => {
      h += `<div style="border-top:1px solid #2a3b6e;padding:8px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${esc(r.name)}</b><span><b>${esc(r.val)}</b> <span style="background:${col[r.st]};color:${r.st === 'warn' ? '#111827' : '#fff'};border-radius:99px;padding:1px 9px;font-size:12px;font-weight:700">${LBL[r.st]}</span></span></div><div style="font-size:13px;color:#9fb3d9">${esc(r.why)}</div>${r.st !== 'ok' && r.fix ? `<div style="font-size:13px;color:#ffd24d">কী করবেন: ${esc(r.fix)}</div>` : ''}</div>`;
    });
    $('atOut').innerHTML = h;
  }

  async function runTest() {
    const btn = $('bTest'), m = $('atMsg');
    if ($('bRec').textContent.includes('⏹')) { m.textContent = 'রেকর্ডিং চলছে, আগে বন্ধ করুন।'; return; }
    btn.disabled = true; $('atOut').innerHTML = '';
    let stream = null, actx = null;
    try {
      const dev = $('sMic').value;
      stream = await navigator.mediaDevices.getUserMedia({ audio: {
        deviceId: dev ? { exact: dev } : undefined,
        echoCancellation: false,
        noiseSuppression: $('cNs').checked,
        autoGainControl: $('cAgc').checked
      } });
      const track = stream.getAudioTracks()[0], se = track.getSettings();
      actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') await actx.resume();
      const dest = actx.createMediaStreamDestination();
      actx.createMediaStreamSource(stream).connect(dest);
      const mr = new MediaRecorder(dest.stream, { audioBitsPerSecond: 192000 }), chunks = [];
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise((r) => { mr.onstop = r; });
      mr.start();
      let left = 3;
      m.textContent = 'এখন কথা বলুন, শেষে একটু চুপ থাকুন... ' + bn(left);
      const t = setInterval(() => { left--; if (left > 0) m.textContent = 'এখন কথা বলুন, শেষে একটু চুপ থাকুন... ' + bn(left); }, 1000);
      await new Promise((r) => setTimeout(r, 3000));
      clearInterval(t); mr.stop(); await stopped;
      m.textContent = 'বিশ্লেষণ হচ্ছে...';
      const buf = await actx.decodeAudioData(await new Blob(chunks).arrayBuffer());
      const devs = await navigator.mediaDevices.enumerateDevices();
      const found = devs.find((x) => x.kind === 'audioinput' && x.deviceId === se.deviceId);
      show(rows(analyze(buf), se, found ? found.label : '', actx.sampleRate));
      m.textContent = 'টেস্ট শেষ (' + bn(f(buf.duration, 1)) + ' সেকেন্ড)।';
    } catch (e) {
      m.textContent = 'টেস্ট করা যায়নি: ' + (e && e.message ? e.message : e);
    } finally {
      if (stream) stream.getTracks().forEach((x) => x.stop());
      if (actx) { try { await actx.close(); } catch (e) {} }
      btn.disabled = false;
    }
  }
  $('bTest').onclick = runTest;
})();
