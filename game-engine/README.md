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


## Tahap 1 — Bab 1 dan Aan Jawa

- `aan-jawa.js` menyediakan `AanJawaSingleton`. `ensure(gameState, position)` menyimpan satu model pendamping, menghapus semua entri `aan_jawa` lama dari `entities`/render layer, dan membuang clone scene Three.js yang tertinggal.
- Setelah bergabung, renderer Canvas hanya mengambil `gameState.aanJawaInstance`. Saat mode domba aktif, satu objek tandem `FRONT_ARSYAD_AAN` menggambarkan Arsyad + Aan bersama; tidak ada sprite pendamping terpisah.
- `window.ArsyadAanJawaAudit()` memberikan audit representasi Arsyad/Aan pada frame terakhir. `valid: true` berarti satu Arsyad dan satu Aan di render queue, tanpa salinan Aan di array entitas atau scene.
- Jalur akhir dialog Aan memakai `Stage0.UniversalTrigger` one-shot. Cutscene memperlihatkan letusan/retakan energi, camera shake, portal emas, gerak pendakian, subtitle, dan tombol Lewati. Setelah timeline selesai, engine menjalankan `transitionTo("BAB_2")`. Transisi membawa `context.gameState`, `context.chapterHandoff`, dan referensi kanonis `context.aanJawaInstance`; party berisi tepat satu descriptor Arsyad dan satu referensi Aan yang sama dengan singleton.
- Pola keris Aan kini memiliki jeda telegraph, cooldown lebih longgar, kecepatan proyektil lebih rendah, dan sekurangnya satu jalur kosong pada setiap pola.


## Tahap 2 — BAB_2: Atas Awan & Duel Karate Fikrul

`game-engine/bab2.js` mendaftarkan `Stage0.Bab2Scene` ke state `BAB_2`. Scene ini terpisah dari runner Bab 1: lifecycle manager memanggil `init/update/render/handleInput/dispose`, sementara `ResourceScope` menangani listener DOM dan overlay kontrol khusus duel.

### Kontrol
- Gerak: Arrow kiri/kanan atau A/D.
- Lompat: Space, Arrow Up, atau W.
- Block/tahan: tahan S, Arrow Down, atau Shift.
- Jab: J atau Z.
- Tendangan berat: K atau X.
- Jurus spesial: L atau C saat meter penuh.
- Mobile: tombol kiri/kanan, lompat, tahan, jab, tendang, dan spesial dengan pointer/touch.

### Sistem duel
- Arsyad memiliki health bar, combo counter, dan meter spesial.
- Fikrul menjaga jarak, sesekali block, lalu selalu melalui fase telegraph sebelum flying kick atau sapuan.
- Telegraph memiliki jendela reaksi; setiap pola menyelesaikan damage pada awal fase serang.
- Jab, tendangan, spesial, block, knockback, hitstop, i-frames, percikan, hit-flash, dan camera shake memakai helper global yang sama.
- Retry menginisialisasi ulang `BAB_2` dengan referensi singleton Aan yang sama dan party baru yang tetap berisi satu Arsyad + satu Aan.

### Cutscene kekalahan Fikrul
Cutscene memakai `CutsceneEngine` untuk timeline subtitle, slow motion, pan, dan zoom; render scene menambahkan shockwave, knockback, aura murka, retakan jalan langit, petir, aliran air menuju Cimindi, dan runtuhnya lantai awan. Subtitle pelarian Fikrul menggunakan kalimat: "Rasakanlah, kamu tidak akan bisa mengejarku!"

Setelah cutscene selesai, scene melakukan `manager.transitionTo("BAB_3")` dengan layar hitam. Handoff mempertahankan satu referensi Arsyad dan satu referensi Aan pada `context.chapterHandoff.party`, serta metadata `fikrulDefeated` dan `skyRoadSplit`.

Audit party Bab 2 dapat dibaca melalui `window.ArsyadBab2Audit()` atau `window.ArsyadAanJawaAudit()`. Keduanya harus mengembalikan `valid: true` ketika render menampilkan tepat satu Arsyad dan satu Aan tanpa salinan Aan di entitas/scene.

## Batas Tahap 0

- Dialog dan alur cerita lama dipertahankan; alur pascakemenangan bos kini langsung melanjutkan dialog tanpa fotbar.
- Fitur fotbar lama telah dihapus dari `game.html`.
- BAB_2 telah diimplementasikan sebagai duel karate side-view; BAB_3–BAB_10 tetap placeholder sampai tahap berikutnya.
- Implementasi cutscene kemenangan bos per bab dikerjakan saat bab terkait direvisi.
