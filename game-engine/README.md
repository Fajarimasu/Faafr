# Stage 0 — Fondasi Game Arsyad 3D

Tahap 0 menyiapkan infrastruktur global. Implementasi gameplay baru untuk BAB_2 sampai BAB_10 belum dibuat; state tersebut masih berupa placeholder untuk pengujian perpindahan scene.

## Modul

- `core.js`: `GameStateManager`, lifecycle scene, `ResourceScope`, pembersihan resource Three.js, dan `UniversalTrigger` one-shot.
- `game-feel.js`: hitstop, camera shake, hit flash, i-frames, popup combat, serta partikel 2D/3D ringan.
- `input.js`: keyboard, pointer/mouse, touch-drag axis, dan input buffer.
- `cutscene.js`: timeline cutscene real-time, keyframe kamera (pan/zoom/shake), slow motion, subtitle tersinkronisasi, dan tombol Lewati.
- `controls.js`: pemetaan tombol virtual dan petunjuk mini sesuai genre.
- `audio.js`: synthesizer Web Audio API tanpa file audio eksternal, satu AudioContext, master gain, compressor/limiter, SFX, dan crossfade BGM.
- `stage0.css`: styling overlay transisi, stage loader, hint kontrol, dan subtitle cutscene.

## Lifecycle scene

Setiap scene mengikuti kontrak:

```js
init()
update(dt)
render(renderer)
handleInput(input)
dispose()
```

Daftarkan scene baru melalui `window.ArsyadStageManager.register("BAB_2", SceneClass)`, lalu pindah dengan `transitionTo("BAB_2")`. Perpindahan melakukan fade-to-black, dispose scene lama, reset input/effect sementara, mount scene baru, lalu fade-in.

Scene sebaiknya mendaftarkan listener dan timer melalui `this.scope`. Untuk objek Three.js, gunakan `this.scope.ownThree(root)` agar geometry, material, dan texture ikut dibersihkan.

## Trigger universal

```js
const trigger = new Stage0.UniversalTrigger({
  contains: actor => actor.x >= gate.x && actor.x <= gate.x + gate.width,
  onEnter: () => window.ArsyadStageManager.transitionTo("BAB_2")
});
```

Panggil `trigger.check(actor)` dari pemeriksaan gerak/posisi setiap frame. Trigger bersifat one-shot secara default.

## Game feel dan input

Akses helper global melalui `window.ArsyadGameFeel`, `window.ArsyadInput`, dan `window.ArsyadControlManager`. Daftarkan layout genre baru dengan `window.ArsyadControlManager.registerGenre("nama-genre", ["left", "right", "jump"])`. Popup mendukung `HIT!`, `COMBO!`, `DODGE!`, dan `PERFECT!`. Input pointer menyediakan `getAxis()` untuk drag/virtual joystick; tombol virtual lama tetap digunakan Bab 1.

## Cutscene

Akses `window.ArsyadCutscene`. Gunakan `scaleDelta(dt)` untuk memperoleh delta yang sudah dikalikan slow-motion. Timeline menerima event berisi `at`, `subtitle`, `subtitleDuration`, `slowMo`, `camera`, dan callback `run`. Setiap kemenangan bos pada tahap implementasi bab berikutnya harus memakai engine ini, bukan overlay teks statis.

## Debug Stage Loader

Gunakan tombol `🛠 Stage` atau tombol `F2`, pilih BAB_1–BAB_10/CREDITS, lalu tekan Muat. BAB_1 diarahkan ke adapter game lama; state lainnya tetap placeholder sampai tahap bab terkait dikerjakan.

## Batas Tahap 0

- Dialog dan alur cerita lama dipertahankan; alur pascakemenangan bos kini langsung melanjutkan dialog tanpa fotbar.
- Fitur fotbar lama telah dihapus dari `game.html`.
- Belum ada konten gameplay baru untuk BAB_2–BAB_10.
- Implementasi cutscene kemenangan bos per bab dikerjakan saat bab terkait direvisi.
