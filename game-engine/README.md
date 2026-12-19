# Stage 0 — Fondasi Game Arsyad 3D

Tahap 0 menyiapkan infrastruktur global. Gameplay bertahap telah ditambahkan untuk BAB_2 dan BAB_3; BAB_4–BAB_10 masih berupa placeholder sampai tahap implementasinya.

## Modul

- `core.js`: `GameStateManager`, lifecycle scene, `ResourceScope`, pembersihan resource Three.js, dan `UniversalTrigger` one-shot.
- `game-feel.js`: hitstop, camera shake, hit flash, i-frames, popup combat, serta partikel 2D/3D ringan.
- `input.js`: keyboard, pointer/mouse, touch-drag axis, dan input buffer.
- `cutscene.js`: timeline cutscene real-time, keyframe kamera (pan/zoom/shake), slow motion, subtitle tersinkronisasi, dan tombol Lewati.
- `controls.js`: pemetaan tombol virtual dan petunjuk mini sesuai genre.
- `audio.js`: synthesizer Web Audio API tanpa file audio eksternal, satu AudioContext, master gain, low-pass underwater, compressor/limiter, SFX, dan crossfade BGM.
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

Gunakan tombol `🛠 Stage` atau tombol `F2`, pilih BAB_1–BAB_10/CREDITS, lalu tekan Muat. BAB_1 diarahkan ke adapter game lama; BAB_2–BAB_4 telah memiliki scene masing-masing, sedangkan state berikutnya tetap placeholder sampai tahap terkait dikerjakan.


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
- BAB_2 telah diimplementasikan sebagai duel karate side-view. BAB_3 menggunakan runner tiga lajur di atas banjir Cimindi. BAB_4 menggunakan arena first-person ray-cast yang dapat dijelajahi; BAB_5–BAB_10 tetap placeholder sampai tahap berikutnya.
- Implementasi cutscene kemenangan bos per bab dikerjakan saat bab terkait direvisi.

## Tahap 3 — BAB_3: Lautan Banjir Cimindi & Boss Nazwa

`game-engine/bab3.js` mendaftarkan `Stage0.Bab3Scene` ke state `BAB_3`. Scene dibangun sebagai endless runner perspektif 3D-semu di Canvas (bukan eksplorasi bebas atau Three.js), dengan scene lifecycle terpisah dari runner lama Bab 1 dan duel Bab 2.

### Arena dan kontrol
- Lintasan terdiri dari tiga jalur papan apung di atas air, dengan perspektif mendekat, gelombang bergerak, percikan ombak di sisi, siluet kota Cimindi, puing hanyut, dan Fikrul terlihat terbang menjauh di latar.
- Arsyad dan satu instance Aan Jawa dipertahankan dari handoff Bab 2. Audit `window.ArsyadBab3Audit()` memastikan hanya satu representasi Arsyad dan satu Aan pada render queue.
- Pindah lajur: Arrow kiri/kanan atau A/D. Perpindahan lane menggunakan interpolasi eksponensial agar tidak berpindah mendadak.
- Lompat: Space, Arrow Up, atau W. Serang: J/Z/K/X/Enter. Mobile memiliki tombol kiri, kanan, lompat, dan SERANG.
- Tiang miring, puing kayu, dan ombak tinggi memiliki penanda bahaya lajur sebelum tiba. Proyektil air Nazwa juga memberi telegraph lajur dengan waktu reaksi sebelum tabrakan.
- Orb memberi 25 energi. Serangan dasar memberi 18 damage; saat energi mencapai 60, tombol SERANG mengeluarkan serangan spesial 48 damage. Serangan hanya mengenai Nazwa ketika pemain berada dalam lajur dan jarak serang yang sesuai.
- HP pemain dan boss, meter energi, hitstop, camera shake, hit flash, percikan, feedback hit, dan retry ditampilkan selama permainan.

### Cutscene kekalahan Nazwa
Cutscene memakai `CutsceneEngine` dengan urutan slow-motion serangan terakhir, semburan air vertikal, pusaran banjir, badai petir, gelombang tsunami raksasa, dan kamera bawah air. Underwater menggunakan gelembung, cahaya biru gelap, distorsi garis air, serta low-pass filter audio. Pada akhir timeline scene memanggil `transitionTo('BAB_4')` dalam fade hitam.

`dispose()` membersihkan cutscene, listener tombol sentuh, overlay retry, BGM runner, dan mengembalikan filter audio dari mode underwater. Handoff Bab 4 mempertahankan referensi pemain dan Aan yang sama serta metadata kemenangan Nazwa dan tsunami.

## Tahap 4 — BAB_4: Dunia Anime Ciburial & Boss Revi

`game-engine/bab4.js` mendaftarkan `Stage0.Bab4Scene` ke state `BAB_4`. Scene memiliki renderer first-person ray-cast berbasis Canvas, peta sel dengan collision, arena eksplorasi hutan Ciburial, gerbang dimensi, dan duel Revi.

### Eksplorasi dan kontrol
- Pemain memulai di jalur hutan yang terhubung ke area gerbang. Ray casting membuat dinding dan pepohonan memiliki kedalaman perspektif; pemain bebas menjelajah area walkable sebelum encounter dipicu saat mendekati gerbang.
- Collision memakai empat sampel sudut capsule kecil pada peta grid, lalu memisahkan sumbu X/Z agar gerakan dapat meluncur di sepanjang tembok tanpa menembusnya. Kecepatan gerak dan rotasi kamera dihitung berbasis `dt`.
- Kamera memiliki FOV sekitar 62 derajat, pitch dibatasi, dan tidak memakai roll agar pandangan tidak terbalik atau mudah memusingkan.
- PC: WASD untuk bergerak, panah kiri/kanan untuk rotasi kamera, mouse untuk melihat, J/K/Enter atau klik untuk pukulan, G/Shift atau klik kanan untuk tangkis, Q/E untuk dodge.
- Mobile portrait: joystick kiri untuk bergerak, drag pada sisi kanan canvas untuk melihat, tombol PUKUL dan TANGKIS di area bawah canvas. Posisi kontrol mengikuti bounding box canvas supaya tidak menutupi area pandang utama.
- Langit anime cerah, bukit berlapis, pepohonan, kelopak pink, jalur kelopak bercahaya, dan gerbang dimensi dipakai sebagai petunjuk visual ke tujuan.

### Duel Revi
- Revi tampil sebagai boss bernuansa pink dengan pedang anime bercahaya dan aura energi.
- Arsyad ditampilkan dalam first-person melalui animasi kepalan tangan; Aan Jawa tetap hadir sebagai satu karakter pendamping di sisi pandangan.
- Revi memberikan telegraph silang/vertikal yang memiliki fase kilatan sebelum serangan. Guard pada jendela akhir menghasilkan Perfect Parry; dodge samping atau mundur menghindari tebasan bila jarak sudah cukup.
- Pukulan jarak dekat memerlukan jarak dan arah kamera yang sesuai. Combo pukulan menaikkan damage, dengan HP boss, HP pemain, jarak, hitstop, percikan energi, camera shake, dan reticle yang memberi feedback.

### Cutscene kekalahan Revi
Cutscene dimulai dengan slow-motion pukulan terakhir yang memecahkan aura dan pedang Revi, speed-lines dan flash putih, kelopak pink, lalu pose Revi terduduk. Retakan kaca poligonal muncul pada langit ketika subtitle berbunyi: "Setelah keluar gerbang, realitas 3D ini akan hancur." Gerbang meledak, pusaran cahaya menarik Arsyad dan Aan, lalu layar memudar ke hitam dan `transitionTo('BAB_5')` dijalankan.

`dispose()` menghapus joystick dan tombol mobile, melepaskan listener pointer/mouse/keyboard milik scene, keluar dari pointer-lock bila aktif, menghentikan BGM, dan membuang cutscene. Handoff ke BAB_5 mempertahankan referensi pemain dan Aan yang sama, beserta metadata kemenangan Revi.
