(() => {
  'use strict';

  const game = globalThis.P3000 ??= {};
  const scriptUrl = globalThis.document?.currentScript?.src;
  const voiceClips = new Map();
  if (game.Data) {
    voiceClips.set(game.Data.hero.line, 'main');
    game.Data.heroes.forEach(hero => voiceClips.set(hero.line, hero.id));
    game.Data.banter?.forEach(({ line, id }) => voiceClips.set(line, id));
    game.Data.worlds.forEach((world, index) => {
      world.enemies.forEach((enemy, position) => voiceClips.set(enemy.line, `enemy-${index}-${position}`));
      voiceClips.set(world.boss.line, `boss-${index}`);
    });
  }
  const profiles = [
    { bpm: 105, root: 39, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], melody: [19, 15, 14, 12, 15, 12, 10, 7], lead: 'sine', cutoff: 950 },
    { bpm: 117, root: 41, chords: [[0, 3, 7], [3, 7, 10], [10, 14, 17], [5, 8, 12]], melody: [12, 15, 19, 17, 15, 12, 10, 8], lead: 'triangle', cutoff: 1400 },
    { bpm: 122, root: 38, chords: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [10, 14, 17]], melody: [12, 14, 15, 19, 22, 19, 15, 14], lead: 'triangle', cutoff: 1600 },
    { bpm: 136, root: 36, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 6], [8, 12, 15]], melody: [12, 15, 18, 19, 13, 16, 20, 19], lead: 'sawtooth', cutoff: 800 },
    { bpm: 110, root: 43, chords: [[0, 3, 7], [7, 10, 14], [8, 12, 15], [2, 5, 9]], melody: [24, 22, 19, 15, 17, 14, 12, 10], lead: 'sine', cutoff: 1780 },
  ];
  const effects = {
    hit: [[91, 49, 0.1, 0.27, 'triangle']],
    crit: [[220, 47, 0.24, 0.24, 'sawtooth'], [920, 580, 0.14, 0.1, 'triangle', 0.045]],
    death: [[166, 42, 0.4, 0.2, 'triangle'], [207, 63, 0.28, 0.14, 'sawtooth', 0.07]],
    monster: [[125, 72, 0.18, 0.15, 'sawtooth'], [96, 58, 0.23, 0.1, 'triangle', 0.07]],
    boss: [[65, 92, 0.54, 0.24, 'sawtooth'], [98, 65, 0.65, 0.18, 'triangle', 0.12], [130, 72, 0.55, 0.14, 'sawtooth', 0.24]],
    reward: [[392, 392, 0.15, 0.23, 'sine'], [494, 494, 0.16, 0.22, 'sine', 0.075], [587, 587, 0.18, 0.2, 'triangle', 0.15], [784, 784, 0.25, 0.17, 'sine', 0.22]],
    ui: [[450, 600, 0.06, 0.18, 'sine']],
    fail: [[247, 185, 0.19, 0.18, 'triangle'], [185, 98, 0.34, 0.2, 'sine', 0.15]],
    evolve: [[262, 392, 0.22, 0.2, 'triangle'], [392, 523, 0.22, 0.17, 'sine', 0.14], [523, 784, 0.35, 0.2, 'sine', 0.26]],
  };
  const attacks = [
    { tones: [[57, 35, 0.41, 0.38, 'triangle'], [135, 49, 0.26, 0.19, 'sawtooth']], noise: [480, 0.28, 0.21] },
    { tones: [[275, 84, 0.36, 0.18, 'triangle'], [406, 123, 0.24, 0.14, 'sine', 0.14]], noise: [1390, 0.62, 0.19] },
    { tones: [[105, 46, 0.46, 0.29, 'sawtooth'], [350, 78, 0.34, 0.16, 'triangle']], noise: [2100, 0.4, 0.25] },
    { tones: [[61, 29, 0.84, 0.38, 'sawtooth'], [300, 41, 0.72, 0.24, 'triangle'], [695, 49, 0.51, 0.19, 'triangle', 0.09]], noise: [740, 0.92, 0.27] },
    { tones: [[138, 220, 0.49, 0.19, 'triangle'], [174, 277, 0.55, 0.16, 'sine', 0.15], [264, 392, 0.38, 0.16, 'triangle', 0.22]], noise: [2300, 0.53, 0.1] },
    { tones: [[98, 290, 0.36, 0.19, 'triangle'], [147, 588, 0.37, 0.16, 'triangle', 0.1], [215, 730, 0.35, 0.16, 'sine', 0.18]], noise: [4900, 0.22, 0.08] },
    { tones: [[330, 440, 0.26, 0.19, 'sine'], [554, 660, 0.27, 0.19, 'triangle', 0.1], [880, 880, 0.42, 0.13, 'sine', 0.2]], noise: [5700, 0.29, 0.07] },
  ];
  const settings = { master: 1, music: 0.45, sfx: 0.75, voiceVolume: 0.75, voices: true, musicTrack: 'josh' };
  const musicFile = 'Josh Wink - Dont Laugh.mp4';
  const bundledMusic = { url: scriptUrl ? new URL(`../${musicFile}`, scriptUrl).href : musicFile, start: 120 };
  const fartClipLimit = 4;
  const mp3MimeTypes = new Set(['audio/mpeg', 'audio/mp3', 'audio/x-mp3', 'audio/mpeg3', 'audio/x-mpeg-3']);
  const gasProfiles = {
    burst: { length: 0.24, from: 127, to: 62, flutter: 28, air: 0.16, puffs: [[0, 0.1, 0.96], [0.072, 0.12, 0.63]] },
    heavy: { length: 0.54, from: 78, to: 36, flutter: 19, air: 0.19, puffs: [[0, 0.18, 1], [0.105, 0.23, 0.86], [0.272, 0.2, 0.65]] },
    poison: { length: 0.43, from: 169, to: 72, flutter: 39, air: 0.34, puffs: [[0, 0.14, 0.56], [0.09, 0.11, 0.64], [0.172, 0.16, 0.74], [0.282, 0.13, 0.38]] },
    jet: { length: 0.26, from: 91, to: 158, flutter: 47, air: 0.24, puffs: [[0, 0.086, 0.84], [0.053, 0.13, 0.93]] },
  };
  const frequency = note => 440 * 2 ** ((note - 69) / 12);
  const inRange = value => Math.max(0, Math.min(1, value));
  const visible = () => !paused && !globalThis.document?.hidden;
  const musicVolume = () => settings.master * settings.music;
  const effectsVolume = () => settings.master * settings.sfx;
  const voiceVolume = () => settings.voices ? settings.master * settings.voiceVolume : 0;
  const usesWorldMusic = () => settings.musicTrack === 'world' || musicFailed || musicBlocked;
  const clock = () => globalThis.performance?.now() ?? Date.now();
  let paused = false;
  let context, musicBus, effectBus, noiseBuffer;
  let world = 0, boss = false, beat = 0, nextBeat = 0;
  let musicTrack, activeMusic, customMusic, musicRevision = 0;
  let audioUnlocked = false, musicFailed = false, musicBlocked = false;
  const gasSamples = new Map();
  const fartClips = [];
  let externalSource = 'fart.mp3', localSource, mediaFailed = false, playOrder = 0;
  let voiceMedia;
  let lastSynth = -Infinity, lastTeam = -Infinity, lastVoice = -Infinity;

  function unlock() {
    audioUnlocked = true;
    musicBlocked = false;
    syncMusic();
    syncGains();
    if (!context) {
      const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AudioContext) return;
      try {
        context = new AudioContext();
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -17;
        limiter.ratio.value = 6;
        limiter.connect(context.destination);
        musicBus = context.createGain();
        effectBus = context.createGain();
        musicBus.connect(limiter);
        effectBus.connect(limiter);
        noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        configure(settings);
        nextBeat = context.currentTime + 0.075;
        globalThis.setInterval(schedule, 55);
      } catch {
        context = undefined;
        return;
      }
    }
    if (context.state === 'suspended' || context.state === 'interrupted') context.resume().catch(() => {});
  }

  function syncGains() {
    if (!context || !musicBus || !effectBus) return;
    musicBus.gain.setTargetAtTime(visible() && usesWorldMusic() ? musicVolume() * 0.46 : 0, context.currentTime, 0.04);
    effectBus.gain.setTargetAtTime(visible() ? effectsVolume() * 0.77 : 0, context.currentTime, 0.02);
  }

  function configure({ master, music, sfx, voiceVolume: voiceLevel, voices, musicTrack: track } = {}) {
    if (Number.isFinite(master)) settings.master = inRange(master);
    if (Number.isFinite(music)) settings.music = inRange(music);
    if (Number.isFinite(sfx)) settings.sfx = inRange(sfx);
    if (Number.isFinite(voiceLevel)) settings.voiceVolume = inRange(voiceLevel);
    if (typeof voices === 'boolean') settings.voices = voices;
    if (track === 'josh' || track === 'world' || track === 'custom') settings.musicTrack = track;
    syncMusic();
    syncGains();
    for (const { clip } of fartClips) clip.volume = effectsVolume();
    if (!effectsVolume()) stopFartClips();
    if (voiceMedia) voiceMedia.volume = voiceVolume();
    if (!voiceVolume()) {
      voiceMedia?.pause();
      globalThis.speechSynthesis?.cancel();
    }
  }

  function tone(bus, time, start, end, duration, volume, type = 'triangle', cutoff = 2400, attack = 0.009) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    const stop = time + duration;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(start, time);
    if (end !== start) oscillator.frequency.exponentialRampToValueAtTime(end, stop);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + Math.min(duration * 0.45, attack));
    envelope.gain.exponentialRampToValueAtTime(0.0001, stop);
    oscillator.connect(filter).connect(envelope).connect(bus);
    oscillator.onended = () => {
      oscillator.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(stop + 0.01);
  }

  function noise(bus, time, cutoff, duration, volume, mode = 'bandpass') {
    const source = context.createBufferSource();
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    const stop = time + duration;
    source.buffer = noiseBuffer;
    filter.type = mode;
    filter.frequency.value = cutoff;
    filter.Q.value = 0.83;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, stop);
    source.connect(filter).connect(envelope).connect(bus);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(time, Math.random() * (1 - duration));
    source.stop(stop);
  }

  function setWorld(index, isBoss = false) {
    const nextWorld = Number.isInteger(index) && profiles[index] ? index : 0;
    if (world === nextWorld && boss === Boolean(isBoss)) return;
    world = nextWorld;
    boss = Boolean(isBoss);
    beat = 0;
    if (context) nextBeat = context.currentTime + 0.12;
  }

  function failMusic(clip) {
    if (clip && clip !== musicTrack) return;
    if (activeMusic === customMusic && customMusic) {
      customMusic.failed = true;
      syncMusic();
      syncGains();
      return;
    }
    musicFailed = true;
    musicTrack?.pause();
    if (context) nextBeat = context.currentTime + 0.05;
    syncGains();
  }

  function createMusic({ url, start }) {
    if (!globalThis.Audio) return;
    const clip = new globalThis.Audio();
    clip.preload = 'metadata';
    clip.loop = start === 0;
    clip.addEventListener('loadedmetadata', () => {
      if (clip !== musicTrack) return;
      if (!(clip.duration > start)) failMusic(clip);
      else if (clip.currentTime < start) clip.currentTime = start;
    });
    clip.addEventListener('error', () => failMusic(clip));
    clip.addEventListener('ended', () => {
      if (clip !== musicTrack) return;
      clip.currentTime = start;
      syncMusic();
    });
    clip.src = url;
    clip.currentTime = start;
    return clip;
  }

  function disposeMedia(clip) {
    clip?.pause();
    if (clip?.removeAttribute) {
      clip.removeAttribute('src');
      clip.load();
    }
  }

  function syncMusic() {
    const source = settings.musicTrack === 'custom' && customMusic && !customMusic.failed ? customMusic : bundledMusic;
    if (settings.musicTrack !== 'world' && activeMusic !== source) {
      const previous = musicTrack;
      musicTrack = undefined;
      disposeMedia(previous);
      activeMusic = source;
      musicFailed = false;
      musicBlocked = false;
    }
    if (!audioUnlocked) return;
    if (usesWorldMusic() || !musicVolume() || !visible()) {
      musicTrack?.pause();
      return;
    }
    musicTrack ??= createMusic(activeMusic);
    if (!musicTrack) {
      failMusic();
      return;
    }
    musicTrack.volume = musicVolume() * 0.55;
    if (!musicTrack.paused) return;
    const clip = musicTrack;
    clip.play().catch(error => {
      if (clip !== musicTrack) return;
      if (error.name === 'NotAllowedError') {
        musicBlocked = true;
        syncGains();
      }
      else if (error.name !== 'AbortError') failMusic(clip);
    });
  }

  function musicStatus() {
    return { name: customMusic?.name ?? '', persisted: customMusic?.persisted === true };
  }

  function musicStorage(mode, operation) {
    return new Promise(resolve => {
      const storeName = 'music';
      let request;
      try { request = globalThis.indexedDB?.open('p3000-local-media', 1); }
      catch { resolve({ ok: false }); return; }
      if (!request) { resolve({ ok: false }); return; }
      let completed = false;
      const finish = result => { completed = true; resolve(result); };
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = request.onblocked = () => finish({ ok: false });
      request.onsuccess = () => {
        const db = request.result;
        if (completed) { db.close(); return; }
        try {
          const transaction = db.transaction(storeName, mode);
          const result = operation(transaction.objectStore(storeName));
          transaction.oncomplete = () => { db.close(); finish({ ok: true, value: result.result }); };
          transaction.onabort = () => { db.close(); finish({ ok: false }); };
        } catch { db.close(); finish({ ok: false }); }
      };
    });
  }

  function validateMp3(file) {
    const type = (file.type ?? '').split(';', 1)[0].toLowerCase();
    const genericType = type === '' || type === 'application/octet-stream';
    if (file.size === 0 || !(mp3MimeTypes.has(type) || (genericType && /\.mp3$/i.test(file.name ?? '')))) {
      throw new TypeError('Выберите непустой файл MP3.');
    }
  }

  async function prepareMusic(file) {
    validateMp3(file);
    if (!globalThis.Audio) throw new Error('Этот браузер не воспроизводит местные MP3.');
    const url = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => {
        const probe = new globalThis.Audio();
        probe.preload = 'auto';
        const failed = () => finish(new Error('Браузер не смог открыть выбранный MP3.'));
        const timer = setTimeout(failed, 10000);
        function finish(error) {
          clearTimeout(timer);
          probe.removeEventListener('loadedmetadata', ready);
          probe.removeEventListener('loadeddata', ready);
          probe.removeEventListener('error', failed);
          disposeMedia(probe);
          if (error) reject(error);
          else resolve();
        }
        function ready() {
          if (probe.duration > 0) finish();
          else failed();
        }
        probe.addEventListener('loadedmetadata', ready);
        probe.addEventListener('loadeddata', ready);
        probe.addEventListener('error', failed);
        probe.src = url;
        probe.load();
      });
      return { url, start: 0, name: file.name || 'Свой MP3', persisted: false };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  function adoptMusic(source) {
    const previous = customMusic;
    customMusic = source;
    if (previous && activeMusic === previous && settings.musicTrack === 'world') {
      const clip = musicTrack;
      musicTrack = undefined;
      activeMusic = undefined;
      disposeMedia(clip);
    }
    syncMusic();
    syncGains();
    if (previous) URL.revokeObjectURL(previous.url);
  }

  async function setMusicFile(file) {
    if (file != null) validateMp3(file);
    const revision = ++musicRevision;
    if (file == null) {
      const saved = await musicStorage('readwrite', store => store.delete('custom'));
      if (revision !== musicRevision) return musicStatus();
      if (customMusic?.persisted && !saved.ok) throw new Error('Не удалось удалить сохранённый MP3.');
      adoptMusic(undefined);
      return musicStatus();
    }
    const source = await prepareMusic(file);
    if (revision !== musicRevision) {
      URL.revokeObjectURL(source.url);
      return musicStatus();
    }
    adoptMusic(source);
    const saved = await musicStorage('readwrite', store => store.put(file, 'custom'));
    if (revision === musicRevision) {
      source.persisted = saved.ok;
      if (!saved.ok) await musicStorage('readwrite', store => store.delete('custom'));
    }
    return musicStatus();
  }

  async function restoreMusicFile() {
    const revision = musicRevision;
    if (customMusic) return musicStatus();
    const saved = await musicStorage('readonly', store => store.get('custom'));
    if (!saved.ok || !saved.value || revision !== musicRevision || customMusic) return musicStatus();
    try {
      const source = await prepareMusic(saved.value);
      if (revision !== musicRevision || customMusic) URL.revokeObjectURL(source.url);
      else {
        source.persisted = true;
        adoptMusic(source);
      }
    } catch { /* Leave the bundled soundtrack available when stored media no longer decodes. */ }
    return musicStatus();
  }

  function schedule() {
    if (!usesWorldMusic() || !context || context.state !== 'running' || !visible() || !musicVolume()) return;
    const profile = profiles[world];
    const duration = 60 / (profile.bpm * (boss ? 1.17 : 1)) / 2;
    if (nextBeat < context.currentTime - 0.05) nextBeat = context.currentTime + 0.05;
    while (nextBeat < context.currentTime + 0.14) {
      const step = beat % 8;
      const bar = Math.floor(beat / 8) % 4;
      const chord = profile.chords[bar];
      const key = profile.root + chord[0];
      if (step === 0) {
        chord.forEach(note => {
          const pitch = frequency(profile.root + note + 12);
          tone(musicBus, nextBeat, pitch, pitch, duration * 7.9, 0.054, 'triangle', profile.cutoff, 0.24);
        });
      }
      if (step === 0 || step === 3 || step === 4 || (boss && step === 6)) {
        const bass = frequency(key + (step === 3 ? 7 : 0));
        tone(musicBus, nextBeat, bass, bass, duration * 1.48, boss ? 0.23 : 0.18, 'triangle', 530);
      }
      if (step === 0 || step === 4 || (boss && step === 6)) {
        tone(musicBus, nextBeat, 103, 37, 0.17, boss ? 0.24 : 0.17, 'sine', 270);
      }
      if (step === 2 || step === 6) noise(musicBus, nextBeat, 1230, 0.12, boss ? 0.14 : 0.08);
      if (step % 2 === 1) noise(musicBus, nextBeat, 6500, 0.085, boss ? 0.11 : 0.068, 'highpass');
      if (step < 7 && (boss || step !== 4)) {
        const note = profile.melody[(step + bar * 2) % 8];
        const pitch = frequency(profile.root + note + (world === 4 ? 12 : 0));
        tone(musicBus, nextBeat, pitch, pitch, duration * 1.52, boss ? 0.16 : 0.12, profile.lead, profile.cutoff * 1.65);
        if (world === 0 || world === 4) {
          tone(musicBus, nextBeat + duration * 0.77, pitch / 2, pitch / 2, duration * 1.3, 0.046, 'sine');
        }
      }
      beat++;
      nextBeat += duration;
    }
  }

  function stopFartClips() {
    for (const entry of fartClips) {
      entry.order = 0;
      entry.clip.pause();
    }
  }

  function setFartFile(file) {
    let nextSource;
    if (file != null) {
      validateMp3(file);
      nextSource = globalThis.URL.createObjectURL(file);
    }
    stopFartClips();
    fartClips.length = 0;
    if (localSource) globalThis.URL.revokeObjectURL(localSource);
    localSource = nextSource;
    externalSource = localSource ?? 'fart.mp3';
    mediaFailed = false;
    lastSynth = -Infinity;
    return true;
  }

  function createGasSample(profile) {
    const rate = context.sampleRate;
    const sample = context.createBuffer(1, Math.ceil(profile.length * rate), rate);
    const pcm = sample.getChannelData(0);
    const turn = 2 * Math.PI;
    let phase = 0, roughness = 0, breath = 0, buzz = 0;
    for (let i = 0; i < pcm.length; i++) {
      const time = i / rate;
      const progress = time / profile.length;
      roughness += (Math.random() * 2 - 1 - roughness) * 0.045;
      breath += (roughness - breath) * 0.19;
      const wobble = Math.sin(turn * profile.flutter * time);
      const pitch = (profile.from + (profile.to - profile.from) * Math.sqrt(progress)) * (1 + wobble * 0.11 + breath * 0.14);
      phase = (phase + turn * pitch / rate) % turn;
      const harmonics = Math.sin(phase) + 0.53 * Math.sin(2 * phase + wobble * 0.56) + 0.31 * Math.sin(3 * phase) + 0.16 * Math.sin(5 * phase);
      buzz += (harmonics - buzz) * 0.19;
      let pressure = 0;
      for (const [offset, width, strength] of profile.puffs) {
        const age = (time - offset) / width;
        if (age >= 0 && age < 1) pressure += Math.min(1, age * 28) * (1 - age) ** 1.15 * strength;
      }
      const coefficient = Math.min(1, (1 - progress) * 12) * pressure;
      const rasp = buzz * (0.66 + wobble * 0.32);
      pcm[i] = Math.tanh((rasp * 0.88 + breath * profile.air * 4.7) * coefficient * 1.65) * 0.82;
    }
    return sample;
  }

  function synthesizedFart(detail = {}, volume = 1, team = false) {
    if (!context || context.state !== 'running' || !effectsVolume() || !visible()) return;
    const time = clock();
    if (team ? time - lastTeam < 225 : time - lastSynth < 62) return;
    if (team) lastTeam = time;
    else lastSynth = time;
    const variant = Object.hasOwn(gasProfiles, detail.variant) ? detail.variant : 'burst';
    if (!gasSamples.has(variant)) gasSamples.set(variant, createGasSample(gasProfiles[variant]));
    const charge = Number.isFinite(detail.charge) ? inRange(detail.charge) : 0.45;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = gasSamples.get(variant);
    source.playbackRate.value = 1.09 - charge * 0.16 + (Math.random() - 0.5) * 0.15;
    gain.gain.value = Math.min(0.82, volume * (0.64 + charge * 0.24));
    source.connect(gain).connect(effectBus);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start();
    return true;
  }

  function fart(detail) {
    if (!context || context.state !== 'running' || musicBlocked) unlock();
    if (mediaFailed || !globalThis.Audio) {
      synthesizedFart(detail);
      return;
    }
    let entry = fartClips.find(({ clip }) => clip.paused || clip.ended);
    if (!entry && fartClips.length < fartClipLimit) {
      const clip = new globalThis.Audio(externalSource);
      clip.defaultPlaybackRate = 1;
      clip.playbackRate = 1;
      clip.preservesPitch = true;
      entry = { clip, order: 0 };
      fartClips.push(entry);
    }
    if (!entry) {
      entry = fartClips.reduce((oldest, candidate) => candidate.order < oldest.order ? candidate : oldest);
      entry.clip.pause();
    }
    const { clip } = entry;
    const order = ++playOrder;
    entry.order = order;
    clip.volume = effectsVolume();
    clip.currentTime = 0;
    const layered = detail?.variant && synthesizedFart(detail, 0.68);
    clip.play().catch(error => {
      if (entry.order !== order || error.name === 'AbortError') return;
      if (error.name !== 'NotAllowedError') {
        mediaFailed = true;
        stopFartClips();
      }
      if (!layered) synthesizedFart(detail);
    });
  }

  function play(type, detail) {
    if (!effectsVolume() || !visible()) return;
    if (type === 'fart' || type === 'click') {
      fart(detail);
      return;
    }
    if (!context || context.state !== 'running') return;
    const time = context.currentTime;
    if (type === 'skill') {
      const attack = attacks[typeof detail === 'number' ? detail : detail?.index] ?? attacks[0];
      for (const [start, end, length, volume, wave, delay = 0] of attack.tones) {
        tone(effectBus, time + delay, start, end, length, volume, wave);
      }
      noise(effectBus, time, ...attack.noise);
      return;
    }
    if (type === 'team') {
      synthesizedFart(detail, detail?.source === 'formation' ? 0.48 : 0.38, true);
      return;
    }
    for (const [start, end, duration, volume, waveform, delay = 0] of effects[type] ?? []) {
      tone(effectBus, time + delay, start, end, duration, volume, waveform);
    }
    if (type === 'crit' || type === 'boss' || type === 'death') noise(effectBus, time, type === 'crit' ? 1750 : 510, type === 'boss' ? 0.5 : 0.22, 0.14);
  }

  function speakWithBrowser(line, pitch, rate) {
    const speech = globalThis.speechSynthesis;
    const Utterance = globalThis.SpeechSynthesisUtterance;
    if (!speech || !Utterance || !visible() || !voiceVolume()) return;
    const voice = speech.getVoices().find(candidate => /^ru\b/i.test(candidate.lang));
    if (!voice) return;
    const utterance = new Utterance(line);
    utterance.lang = 'ru-RU';
    utterance.voice = voice;
    utterance.pitch = Math.max(0.25, Math.min(2, pitch));
    utterance.rate = Math.max(0.5, Math.min(2, rate));
    utterance.volume = voiceVolume();
    if (speech.speaking) speech.cancel();
    speech.speak(utterance);
  }

  function speak(line, { pitch = 1, rate = 1 } = {}) {
    const now = clock();
    if (!line || !visible() || !voiceVolume() || now - lastVoice < 2300) return;
    lastVoice = now;
    const voice = voiceClips.get(line);
    if (!voice || !globalThis.Audio) {
      speakWithBrowser(line, pitch, rate);
      return;
    }
    const path = `voices/${voice}.wav`;
    const clip = new globalThis.Audio(scriptUrl ? new URL(path, scriptUrl).href : `game/${path}`);
    clip.volume = voiceVolume();
    voiceMedia?.pause();
    voiceMedia = clip;
    clip.play().catch(error => {
      if (clip === voiceMedia && error.name !== 'AbortError') speakWithBrowser(line, pitch, rate);
    });
  }

  function syncPlayback() {
    syncMusic();
    syncGains();
    if (!visible()) {
      stopFartClips();
      voiceMedia?.pause();
      globalThis.speechSynthesis?.cancel();
    } else if (context) nextBeat = context.currentTime + 0.06;
  }

  function setPaused(value) {
    const next = Boolean(value);
    if (paused === next) return;
    paused = next;
    syncPlayback();
  }

  globalThis.document?.addEventListener('visibilitychange', syncPlayback);

  game.Audio = { unlock, configure, setPaused, setWorld, play, speak, setFartFile, setMusicFile, restoreMusicFile, musicStatus };
})();
