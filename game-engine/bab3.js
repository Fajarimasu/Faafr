/* BAB_3 — Cimindi floodwater endless runner and Nazwa boss chase. */
(() => {
  "use strict";
  const NS = window.Stage0 = window.Stage0 || {};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  class Bab3Scene extends NS.BaseScene {
    constructor(context = {}) {
      super(context);
      this.manager = context.manager || null;
      this.width = 960; this.height = 560;
      this.phase = "run"; this.elapsed = 0; this.runTime = 0; this.worldDistance = 0;
      this.speed = 27; this.energy = 0; this.playerMaxHp = 100; this.bossMaxHp = 160;
      this.bossHp = this.bossMaxHp; this.playerHp = this.playerMaxHp;
      this.laneTarget = 1; this.laneVisual = 1; this.aanLaneVisual = 0.82;
      this.jumpTime = -1; this.jumpDuration = 0.76; this.jumpHeight = 0;
      this.attackCooldown = 0; this.attackAnim = 0; this.axisCooldown = 0; this.invulnerable = 0;
      this.spawnTimer = 0.9; this.orbTimer = 1.8; this.bossShotTimer = 2.35;
      this.bossMoveTimer = 3.1; this.bossDistance = 31; this.bossLane = 1; this.bossLaneVisual = 1;
      this.obstacles = []; this.orbs = []; this.projectiles = []; this.splashes = []; this.bubbles = [];
      this.touchDirections = new Set();
      this.audio = window.ArsyadAudio || null;
      this.gameFeel = window.ArsyadGameFeel || new NS.GameFeel();
      this.guard = new NS.AanJawaSingleton();
      this.chapterHandoff = context.chapterHandoff || {};
      this.model = { hasJoinedAanJawa: true, aan_ally: true, aanJawaInstance: null, entities: [], mount_mode: "NONE", aanJawaMesh: null };

      this.player = this.chapterHandoff.player || this.chapterHandoff.party?.find(p => p?.kind === "player") ||
        { id: "arsyad-player", kind: "player", x: 0, y: 0, z: 0 };
      this.aan = context.aanJawaInstance || this.chapterHandoff.companion ||
        this.chapterHandoff.party?.find(p => p?.kind === "aan_jawa") ||
        { id: "aan-jawa-companion", actorId: "aan-jawa-companion", kind: "aan_jawa", ally: true, x: 0, y: 0, z: 0 };
      Object.assign(this.player, { id: "arsyad-player", kind: "player", hp: 100, maxHp: 100, lane: 1, laneTarget: 1 });
      this.model.aanJawaInstance = this.aan;
      this.guard.ensure(this.model, { x: 0, y: 0, z: 0 });

      this.cutscene = null; this.audioStarted = false; this.transitionStarted = false;
      this.controlsRoot = null; this.retryPanel = null; this.sceneAudit = null; this.lastFrameQueue = [];
      this.fx = { geyser: 0, vortex: 0, storm: 0, tsunami: 0, impact: 0, underwater: 0, black: 0 };
    }

    init() {
      this.createControls();
      this.createCutscene();
      this.audio?.setUnderwater?.(false);
      this.audio?.playTrack("bgm_cimindi_runner");
      this.audioStarted = true;
      this.gameFeel.clear();
      window.ArsyadControlManager?.registerGenre?.("cimindi-runner", ["left", "right", "jump", "attack"]);
      this.syncHandoff();
      this.auditFn = () => this.sceneAudit || this.guard.audit(this.model, []);
      window.ArsyadAanJawaAudit = this.auditFn;
      window.ArsyadBab3Audit = this.auditFn;
    }

    syncHandoff() {
      this.model.aanJawaInstance = this.aan;
      this.model.hasJoinedAanJawa = true;
      this.guard.ensure(this.model, { x: 0, y: 0, z: 0 });
      this.chapterHandoff = {
        from: "BAB_2", to: "BAB_3", player: this.player, companion: this.aan,
        party: [this.player, this.aan], fikrulDefeated: true, cimindiFlood: true
      };
      this.sceneAudit = this.guard.audit(this.model, [[0, { kind: "player" }], [0, this.aan]]);
    }

    createControls() {
      const root = document.createElement("div");
      root.className = "bab3-overlay";
      root.setAttribute("aria-label", "Kontrol runner Bab 3");
      const hint = document.createElement("div");
      hint.className = "bab3-key-hint";
      hint.textContent = "← / A  → / D  Pindah lajur  ·  SPACE / W Lompat  ·  J / Z / X atau SERANG";
      root.appendChild(hint);

      const pad = document.createElement("div");
      pad.className = "bab3-touch-controls";
      const addButton = (label, action, css) => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "bab3-touch-button " + (css || "");
        button.textContent = label; button.setAttribute("aria-label", label.replace(/\n/g, " "));
        pad.appendChild(button);
        this.scope.listen(button, "pointerdown", event => {
          event.preventDefault(); this.audio?.unlock?.();
          if (action === "left" || action === "right") this.touchDirections.add(action);
          else this.performAction(action);
        });
        const release = () => this.touchDirections.delete(action);
        this.scope.listen(button, "pointerup", release);
        this.scope.listen(button, "pointercancel", release);
        this.scope.listen(button, "lostpointercapture", release);
        this.scope.listen(window, "pointerup", release);
        this.scope.listen(window, "pointercancel", release);
      };
      addButton("◀", "left", "bab3-dir");
      addButton("▶", "right", "bab3-dir");
      addButton("▲\nLOMPAT", "jump", "bab3-jump");
      addButton("🥋\nSERANG", "attack", "bab3-attack");
      root.appendChild(pad);

      const retry = document.createElement("div");
      retry.className = "bab3-retry-panel";
      retry.innerHTML = "<strong>TERBAWA ARUS!</strong><span>Arsyad dan Aan perlu mencoba lagi.</span>";
      const retryButton = document.createElement("button");
      retryButton.type = "button"; retryButton.className = "bab3-retry-button";
      retryButton.textContent = "ULANGI PENGEJARAN";
      retry.appendChild(retryButton); root.appendChild(retry);
      this.scope.listen(retryButton, "click", () => this.retry());
      this.scope.add(() => root.remove());
      document.getElementById("game-wrapper")?.appendChild(root);
      this.controlsRoot = root; this.retryPanel = retry;
    }

    createCutscene() {
      this.cutscene = new NS.CutsceneEngine({
        camera: { position: { x: 0, y: 0, z: 0 }, zoom: 1, updateProjectionMatrix() {} },
        subtitle: document.getElementById("cutscene-subtitle"),
        skipButton: document.getElementById("cutscene-skip"),
        onComplete: () => this.finishChapter()
      });
      this.scope.own(this.cutscene);
    }

    buildTransitionContext() {
      this.syncHandoff();
      return {
        hasJoinedAanJawa: true, aanJawaInstance: this.aan,
        chapterHandoff: this.chapterHandoff, party: this.chapterHandoff.party,
        previousChapter: "BAB_3", nazwaDefeated: true, cimindiTsunamiOccurred: true
      };
    }

    retry() {
      if (this.transitionStarted || this.phase !== "gameover") return;
      this.audio?.unlock?.(); this.audio?.playSFX("ui");
      this.manager?.transitionTo("BAB_3", { duration: 220, context: this.buildTransitionContext() });
    }

    moveLane(direction) {
      if (this.phase !== "run" || this.transitionStarted) return;
      const next = clamp(this.laneTarget + direction, 0, 2);
      if (next === this.laneTarget) return;
      this.laneTarget = next; this.player.laneTarget = next;
      this.audio?.playSFX("lane");
    }

    performAction(action) {
      if (this.phase !== "run" || this.playerHp <= 0) return;
      this.audio?.unlock?.();
      if (action === "jump") {
        if (this.jumpTime >= 0 || this.jumpHeight > 0) return;
        this.jumpTime = 0.001;
        this.audio?.playSFX("jump");
        this.gameFeel.burst(480 + (this.laneVisual - 1) * 175, 493, 8, "#d7fbff", 90);
        return;
      }
      if (action !== "attack" || this.attackCooldown > 0) return;
      this.attackCooldown = 0.36; this.attackAnim = 0.25;
      const inRange = this.bossDistance <= 28.5 && this.bossDistance >= 7;
      const inLane = Math.abs(this.laneVisual - this.bossLaneVisual) <= 0.36;
      if (!inRange || !inLane) {
        this.gameFeel.popup(!inRange ? "KEJAR NAZWA!" : "LAJUR SALAH!", 480, 360, { color: "#ffe18b", life: 0.55 });
        this.audio?.playSFX("whoosh");
        return;
      }
      const special = this.energy >= 60;
      const damage = special ? 48 : 18;
      this.energy = special ? Math.max(0, this.energy - 60) : Math.min(100, this.energy + 8);
      this.bossHp = Math.max(0, this.bossHp - damage);
      this.bossDistance = Math.max(7, this.bossDistance - (special ? 4.2 : 1.5));
      this.gameFeel.triggerHitstop(special ? 0.14 : 0.075);
      this.gameFeel.cameraShake(special ? 8 : 4.5, 0.16);
      this.gameFeel.hitFlash(0.065);
      this.gameFeel.burst(480 + (this.bossLane - 1) * 112, 245, special ? 26 : 14, special ? "#e1fbff" : "#7ff8ff", special ? 240 : 145);
      this.gameFeel.popup(special ? "SERANGAN AIR MAKSIMUM!" : "HIT NAZWA! -" + damage,
        480 + (this.bossLane - 1) * 110, 204, { color: "#caffff", life: 0.8 });
      this.audio?.playSFX(special ? "special" : "kick");
      this.audio?.playSFX("water_splash");
      if (this.bossHp <= 0) this.beginDefeatCutscene();
    }

    handleInput(input) {
      if (this.phase === "gameover") {
        if (input.consume("Enter", "Space")) this.retry();
        return;
      }
      if (this.phase !== "run") return;
      if (input.consume("ArrowLeft", "KeyA")) this.moveLane(-1);
      if (input.consume("ArrowRight", "KeyD")) this.moveLane(1);
      if (input.consume("Space", "ArrowUp", "KeyW")) this.performAction("jump");
      if (input.consume("KeyJ", "KeyZ", "KeyK", "KeyX", "Enter")) this.performAction("attack");
      const axis = input.getAxis ? input.getAxis() : { x: 0, y: 0 };
      if (this.axisCooldown <= 0 && Math.abs(axis.x) > 0.68) {
        this.moveLane(axis.x > 0 ? 1 : -1); this.axisCooldown = 0.24;
      }
      if (this.touchDirections.has("left")) { this.moveLane(-1); this.touchDirections.delete("left"); }
      if (this.touchDirections.has("right")) { this.moveLane(1); this.touchDirections.delete("right"); }
    }

    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05); this.elapsed += dt;
      const simDt = this.gameFeel.step(dt);
      this.updateAmbient(dt);
      if (this.phase === "run" && simDt > 0) this.updateRunner(simDt);
      else if (this.phase === "cutscene") { this.cutscene?.update(dt); this.updateBubbles(dt); }
      if (this.retryPanel) this.retryPanel.classList.toggle("visible", this.phase === "gameover");
    }

    updateAmbient(dt) {
      for (let i = 0; i < 2; i++) this.splashes.push({
        side: Math.random() < 0.5 ? -1 : 1, x: Math.random(), y: rand(0.35, 0.94),
        life: rand(0.22, 0.6), size: rand(2, 7)
      });
      this.splashes = this.splashes.filter(p => (p.life -= dt) > 0);
    }

    updateRunner(dt) {
      this.runTime += dt; this.worldDistance += this.speed * dt;
      this.speed = Math.min(34, 27 + this.runTime * 0.16);
      this.axisCooldown = Math.max(0, this.axisCooldown - dt);
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      this.attackAnim = Math.max(0, this.attackAnim - dt);
      this.invulnerable = Math.max(0, this.invulnerable - dt);
      this.laneVisual += (this.laneTarget - this.laneVisual) * (1 - Math.exp(-dt * 15));
      this.aanLaneVisual += ((this.laneVisual - 0.16) - this.aanLaneVisual) * (1 - Math.exp(-dt * 8));
      this.player.lane = this.laneVisual;
      if (this.jumpTime >= 0 && this.jumpTime < this.jumpDuration) {
        this.jumpTime += dt;
        const p = clamp(this.jumpTime / this.jumpDuration, 0, 1);
        this.jumpHeight = Math.sin(p * Math.PI) * 112;
      } else { this.jumpTime = -1; this.jumpHeight = 0; }

      this.bossDistance = Math.max(21, this.bossDistance - dt * 1.15);
      this.bossLaneVisual += (this.bossLane - this.bossLaneVisual) * (1 - Math.exp(-dt * 4.8));
      this.bossMoveTimer -= dt;
      if (this.bossMoveTimer <= 0) {
        const choices = [0, 1, 2].filter(lane => lane !== this.bossLane);
        this.bossLane = choices[Math.floor(Math.random() * choices.length)];
        this.bossMoveTimer = rand(2.5, 4.1);
      }

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) { this.spawnObstaclePattern(); this.spawnTimer = rand(1.25, 1.9); }
      this.orbTimer -= dt;
      if (this.orbTimer <= 0) { this.spawnOrb(); this.orbTimer = rand(2.25, 3.2); }
      this.bossShotTimer -= dt;
      if (this.bossShotTimer <= 0) { this.spawnBossProjectile(); this.bossShotTimer = rand(2.65, 3.55); }

      const advance = this.speed * dt;
      this.obstacles = this.obstacles.filter(item => {
        item.z -= advance;
        if (item.z <= 2.2 && !item.resolved) {
          item.resolved = true;
          if (Math.abs(this.laneVisual - item.lane) < 0.43 && this.jumpHeight <= item.jumpThreshold)
            this.takeRunnerHit(item.kind === "wave" ? 18 : 14, item.kind);
        }
        return item.z > -4;
      });
      this.projectiles = this.projectiles.filter(item => {
        item.z -= advance * 1.12;
        if (item.z <= 2.2 && !item.resolved) {
          item.resolved = true;
          if (Math.abs(this.laneVisual - item.lane) < 0.43 && this.jumpHeight < 58) this.takeRunnerHit(16, "projectile");
        }
        return item.z > -4;
      });
      this.orbs = this.orbs.filter(item => {
        item.z -= advance;
        if (item.z <= 2.5 && !item.resolved) {
          item.resolved = true;
          if (Math.abs(this.laneVisual - item.lane) < 0.43) {
            this.energy = Math.min(100, this.energy + 25);
            this.gameFeel.triggerHitstop(0.035);
            this.gameFeel.burst(480 + (item.lane - 1) * 160, 440, 11, "#9affed", 95);
            this.gameFeel.popup("+25 ENERGI", 480 + (item.lane - 1) * 160, 395, { color: "#a6fff2" });
            this.audio?.playSFX("collect");
          }
        }
        return item.z > -4;
      });
      if (this.playerHp <= 0) this.phase = "gameover";
    }

    spawnObstaclePattern() {
      const lane = Math.floor(Math.random() * 3);
      const kind = ["pole", "debris", "wave"][Math.floor(Math.random() * 3)];
      this.obstacles.push({ lane, z: rand(64, 73), kind, resolved: false,
        jumpThreshold: kind === "wave" ? 82 : (kind === "pole" ? 58 : 42) });
      if (Math.random() < 0.52) {
        const safe = [0, 1, 2].filter(v => v !== lane);
        this.orbs.push({ lane: safe[Math.floor(Math.random() * safe.length)], z: rand(69, 76), resolved: false });
      }
    }

    spawnOrb() {
      const lane = Math.floor(Math.random() * 3);
      this.orbs.push({ lane, z: rand(67, 74), resolved: false });
      if (Math.random() < 0.4) this.orbs.push({ lane, z: rand(77, 82), resolved: false });
    }

    spawnBossProjectile() {
      const safe = [0, 1, 2].filter(lane => lane !== this.laneTarget);
      const lane = Math.random() < 0.68 ? safe[Math.floor(Math.random() * safe.length)] : this.laneTarget;
      this.projectiles.push({ lane, z: 58, resolved: false });
      this.gameFeel.popup("⚠ NAZWA → LAJUR " + (lane + 1), 480 + (lane - 1) * 115, 128,
        { color: "#ffb5bf", life: 0.72 });
      this.audio?.playSFX("nazwa_shot");
    }

    takeRunnerHit(damage, kind) {
      if (this.invulnerable > 0 || this.phase !== "run") return;
      this.playerHp = Math.max(0, this.playerHp - damage);
      this.player.hp = this.playerHp;
      this.invulnerable = 0.82; this.gameFeel.grantIFrames(0.82);
      this.gameFeel.hitFlash(0.15); this.gameFeel.triggerHitstop(0.075);
      this.gameFeel.cameraShake(7, 0.2);
      this.gameFeel.burst(480 + (this.laneVisual - 1) * 150, 440, 14,
        kind === "projectile" ? "#ffadbd" : "#d5faff", 125);
      this.gameFeel.popup(kind === "projectile" ? "TERKENA AIR!" : "AWAS PUING!", 480, 355, { color: "#ffd2d2" });
      this.audio?.playSFX(kind === "projectile" ? "hit" : "wood_hit");
    }

    beginDefeatCutscene() {
      if (this.phase !== "run") return;
      this.phase = "cutscene"; this.touchDirections.clear();
      this.obstacles.length = 0; this.orbs.length = 0; this.projectiles.length = 0;
      this.gameFeel.clear();
      this.fx = { geyser: 0, vortex: 0, storm: 0, tsunami: 0, impact: 0, underwater: 0, black: 0 };
      this.audio?.playSFX("shockwave");
      this.cutscene?.play([
        { at: 0, slowMo: 0.22, subtitle: "Pukulan terakhir membelah permukaan banjir Cimindi!", subtitleDuration: 1.2,
          run: () => { this.fx.geyser = 0.2; this.gameFeel.cameraShake(10, 0.45); } },
        { at: 0.48, slowMo: 1, subtitle: "SEMBURAN AIR MENJULANG KE LANGIT!", subtitleDuration: 1.2,
          run: () => { this.fx.geyser = 1; this.audio?.playSFX("water_splash"); } },
        { at: 1.55, subtitle: "Nazwa terhempas. Pusaran banjir Cimindi lepas kendali!", subtitleDuration: 1.5,
          run: () => { this.fx.vortex = 1; this.gameFeel.cameraShake(6, 0.45); } },
        { at: 2.7, subtitle: "Langit menghitam—petir menyambar dari balik awan!", subtitleDuration: 1.5,
          run: () => { this.fx.storm = 1; this.audio?.playSFX("lightning"); } },
        { at: 3.65, subtitle: "TSUNAMI RAKSASA MENJULANG DI HADAPAN MEREKA!", subtitleDuration: 1.55,
          run: () => { this.fx.tsunami = 0.25; this.audio?.playSFX("tsunami"); } },
        { at: 4.8, subtitle: "Arsyad! Aan Jawa! Pegangan—!", subtitleDuration: 1.1,
          run: () => { this.fx.impact = 1; this.gameFeel.triggerHitstop(0.16); this.gameFeel.cameraShake(14, 0.62); this.audio?.playSFX("water_splash"); } },
        { at: 5.55, subtitle: "Suara dunia meredam di bawah permukaan air...", subtitleDuration: 1.5,
          run: () => { this.fx.underwater = 1; this.audio?.setUnderwater?.(true, 0.6); this.audio?.playSFX("underwater_pulse"); } },
        { at: 7.0, subtitle: "", subtitleDuration: 0.1, run: () => { this.fx.black = 0.25; } },
        { at: 8.0, subtitle: "", subtitleDuration: 0.1, run: () => { this.fx.black = 1; } }
      ]);
    }

    finishChapter() {
      if (this.transitionStarted || !this.manager) return;
      this.transitionStarted = true;
      this.audio?.setUnderwater?.(true, 0.1);
      this.manager.transitionTo("BAB_4", { duration: 900, context: this.buildTransitionContext() });
    }

    updateBubbles(dt) {
      if (this.fx.underwater > 0) {
        const amount = 3 + Math.floor(dt * 30);
        for (let i = 0; i < amount; i++) this.bubbles.push({
          x: rand(0, this.width), y: rand(400, 575), r: rand(2, 8), life: rand(1.1, 2.8), drift: rand(-9, 9)
        });
      }
      this.bubbles = this.bubbles.filter(b => {
        b.y -= 70 * dt; b.x += b.drift * dt; b.life -= dt;
        return b.life > 0 && b.y > -20;
      });
    }

    project(lane, z) {
      const t = clamp(1 - z / 76, 0, 1);
      const depth = Math.pow(t, 1.72);
      const laneGap = 26 + depth * 170;
      return { t, depth, x: this.width * 0.5 + (lane - 1) * laneGap,
        y: 154 + depth * 380, scale: 0.2 + depth * 1.02, laneGap };
    }

    laneCenterX(lane, depth = 1) {
      const gap = 26 + clamp(depth, 0, 1) * 170;
      return this.width * 0.5 + (lane - 1) * gap;
    }

    render(ctx) {
      if (!ctx) return;
      const w = ctx.canvas?.width || this.width, h = ctx.canvas?.height || this.height;
      ctx.save();
      const shake = this.gameFeel.shakeOffset();
      ctx.translate(shake.x, shake.y);
      if (this.phase === "cutscene") this.drawCutscene(ctx, w, h);
      else this.drawRunnerWorld(ctx, w, h);
      this.gameFeel.render2D(ctx);
      ctx.restore();
      this.lastFrameQueue = [
        { actorId: this.player.id, kind: "player" },
        { actorId: this.aan.actorId || this.aan.id, kind: "aan_jawa" }
      ];
      this.sceneAudit = this.guard.audit(this.model, [
        [this.laneVisual, { kind: "player" }], [this.aanLaneVisual, this.aan]
      ]);
    }

    drawSky(ctx, w, h, dark = 0) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, lerpColor("#4d80a7", "#080e20", dark));
      sky.addColorStop(0.65, lerpColor("#a5c4ce", "#26384d", dark));
      sky.addColorStop(1, lerpColor("#6a9ba6", "#153d53", dark));
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(245,248,236," + (0.24 * (1 - dark)) + ")";
      ctx.beginPath(); ctx.arc(745, 82, 55, 0, TAU); ctx.fill();
      for (let i = 0; i < 18; i++) {
        const x = (i * 83 + this.elapsed * (8 + i % 4) * 0.6) % (w + 120) - 60;
        const y = 36 + (i % 5) * 24;
        ctx.fillStyle = "rgba(242,250,250," + (0.12 * (1 - dark)) + ")";
        ctx.beginPath(); ctx.ellipse(x, y, 42 + (i % 3) * 8, 9 + (i % 2) * 3, 0, 0, TAU); ctx.fill();
      }
      this.drawDistantCity(ctx, w, h, dark);
      this.drawFikrulFar(ctx, w);
    }

    drawDistantCity(ctx, w, h, dark) {
      ctx.save(); ctx.globalAlpha = 0.38 * (1 - dark * 0.55); ctx.fillStyle = "#405a69";
      for (let i = 0; i < 23; i++) {
        const bw = 22 + (i * 17) % 34, bh = 24 + (i * 29) % 68, x = i * 45 - 8;
        ctx.fillRect(x, 194 - bh, bw, bh);
        ctx.fillStyle = "rgba(225,245,244,.28)";
        for (let j = 0; j < 3; j++) ctx.fillRect(x + 5 + j * 8, 202 - bh, 3, Math.max(5, bh - 10));
        ctx.fillStyle = "#405a69";
      }
      ctx.restore();
    }

    drawFikrulFar(ctx, w) {
      const x = w * 0.82 + Math.sin(this.elapsed * 0.55) * 17;
      const y = 104 + Math.sin(this.elapsed * 1.1) * 7;
      ctx.save(); ctx.globalAlpha = 0.78; ctx.translate(x, y); ctx.scale(0.42, 0.42);
      ctx.fillStyle = "#175f50"; ctx.beginPath(); ctx.ellipse(0, 0, 17, 23, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#edd3b5"; ctx.beginPath(); ctx.arc(0, -26, 10, 0, TAU); ctx.fill();
      ctx.fillStyle = "#176a58"; ctx.beginPath(); ctx.moveTo(-9, -35); ctx.lineTo(0, -46);
      ctx.lineTo(10, -35); ctx.lineTo(7, -20); ctx.lineTo(-8, -20); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(235,255,255,.7)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-37, 14); ctx.moveTo(8, 1); ctx.lineTo(38, -13); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "rgba(240,249,255,.7)"; ctx.font = "700 10px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("Fikrul kabur", x, y + 26);
    }

    drawWater(ctx, w, h, dark = 0) {
      const water = ctx.createLinearGradient(0, 170, 0, h);
      water.addColorStop(0, lerpColor("#4f9fb2", "#173d53", dark));
      water.addColorStop(0.45, lerpColor("#176c91", "#052d49", dark));
      water.addColorStop(1, lerpColor("#06466a", "#010d20", dark));
      ctx.fillStyle = water; ctx.fillRect(0, 170, w, h - 170);
      for (let row = 0; row < 17; row++) {
        const y = 194 + row * 24;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) {
          const wave = Math.sin(x * 0.021 + this.elapsed * 2.3 + row) * (2 + row * 0.25);
          if (x === 0) ctx.moveTo(x, y + wave); else ctx.lineTo(x, y + wave);
        }
        ctx.strokeStyle = "rgba(190,245,245," + ((0.14 + row * 0.004) * (1 - dark * 0.4)) + ")";
        ctx.lineWidth = 1.1 + row * 0.045; ctx.stroke();
      }
      this.drawSideFoam(ctx, w, h);
    }

    drawSideFoam(ctx, w, h) {
      ctx.save();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 13; i++) {
          const phase = this.elapsed * (2.3 + i * 0.04) + i * 1.7;
          const y = 220 + ((i * 47 + this.elapsed * (56 + i * 2)) % 350);
          const x = side < 0 ? 12 + Math.sin(phase) * 13 : w - 12 - Math.sin(phase) * 13;
          const size = 5 + (i % 4) * 2;
          ctx.strokeStyle = "rgba(211,255,255," + (0.35 + (i % 3) * 0.1) + ")";
          ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
          ctx.fillStyle = "rgba(222,255,255,.4)"; ctx.beginPath(); ctx.arc(x + side * 8, y - size, 2 + (i % 2), 0, TAU); ctx.fill();
        }
      }
      for (const p of this.splashes) {
        const x = p.side < 0 ? p.x * 55 : w - p.x * 55, y = 170 + p.y * 370;
        ctx.globalAlpha = clamp(p.life / 0.6, 0, 1); ctx.fillStyle = "#ddffff";
        ctx.beginPath(); ctx.arc(x, y, p.size, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    drawRaftTrack(ctx, w, h) {
      const topY = 158, bottomY = h + 20, topGap = 27, bottomGap = 169;
      const topLeft = w * 0.5 - topGap * 1.52, topRight = w * 0.5 + topGap * 1.52;
      const bottomLeft = w * 0.5 - bottomGap * 1.52, bottomRight = w * 0.5 + bottomGap * 1.52;
      ctx.fillStyle = "rgba(1,23,37,.28)";
      ctx.beginPath(); ctx.moveTo(topLeft - 12, topY); ctx.lineTo(topRight + 12, topY);
      ctx.lineTo(bottomRight + 36, bottomY); ctx.lineTo(bottomLeft - 36, bottomY); ctx.closePath(); ctx.fill();
      for (let lane = 0; lane < 3; lane++) {
        const tx = w * 0.5 + (lane - 1) * topGap, bx = w * 0.5 + (lane - 1) * bottomGap;
        const tHalf = 24, bHalf = 96;
        ctx.fillStyle = lane === 1 ? "#8c6845" : "#795a3e";
        ctx.beginPath(); ctx.moveTo(tx - tHalf, topY); ctx.lineTo(tx + tHalf, topY);
        ctx.lineTo(bx + bHalf, bottomY); ctx.lineTo(bx - bHalf, bottomY); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(255,220,158,.23)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(tx - tHalf + 3, topY); ctx.lineTo(bx - bHalf + 7, bottomY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tx + tHalf - 3, topY); ctx.lineTo(bx + bHalf - 7, bottomY); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(38,26,19,.72)"; ctx.lineWidth = 3;
      for (let i = 0; i < 15; i++) {
        const p = (i / 15 + (this.worldDistance * 0.026) % 1) % 1;
        const y = topY + Math.pow(p, 1.22) * (bottomY - topY), gap = lerp(topGap, bottomGap, p);
        ctx.beginPath(); ctx.moveTo(w * 0.5 - gap * 1.5, y); ctx.lineTo(w * 0.5 + gap * 1.5, y); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(217,250,247,.35)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(topLeft, topY); ctx.lineTo(bottomLeft, bottomY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(topRight, topY); ctx.lineTo(bottomRight, bottomY); ctx.stroke();
      ctx.strokeStyle = "rgba(211,229,215,.65)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(topLeft + 4, topY + 3); ctx.lineTo(bottomLeft + 13, bottomY - 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(topRight - 4, topY + 3); ctx.lineTo(bottomRight - 13, bottomY - 10); ctx.stroke();
    }

    drawRunnerWorld(ctx, w, h) {
      this.drawSky(ctx, w, h, 0); this.drawWater(ctx, w, h, 0); this.drawRaftTrack(ctx, w, h);
      this.drawEntities(ctx); this.drawNazwa(ctx, this.bossLaneVisual, this.bossDistance, 1);
      this.drawRunnerPair(ctx); this.drawHud(ctx, w, h);
    }

    drawLaneTelegraph(ctx, lane, z, label, color = "#ff5e71") {
      const p = this.project(lane, z), half = 18 + p.depth * 76, y = p.y, height = 15 + p.depth * 30;
      ctx.save();
      ctx.fillStyle = color === "#ff5e71" ? "rgba(255,55,82,.23)" : "rgba(255,193,71,.20)";
      ctx.strokeStyle = color; ctx.lineWidth = 2 + p.depth * 1.4; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(p.x - half, y - height); ctx.lineTo(p.x + half, y - height);
      ctx.lineTo(p.x + half * 1.12, y + height); ctx.lineTo(p.x - half * 1.12, y + height);
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      if (p.depth > 0.08) {
        ctx.font = "900 " + Math.max(9, 10 + p.depth * 3) + "px sans-serif";
        ctx.textAlign = "center"; ctx.fillStyle = color; ctx.shadowColor = "#071522"; ctx.shadowBlur = 5;
        ctx.fillText(label || ("LAJUR " + (lane + 1)), p.x, y - height - 7); ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    drawEntities(ctx) {
      for (const item of this.obstacles) {
        const p = this.project(item.lane, item.z);
        if (item.z < 54 && item.z > 2) this.drawLaneTelegraph(ctx, item.lane, item.z, "⚠ LAJUR " + (item.lane + 1), "#ffbd58");
        this.drawObstacle(ctx, item.kind, p);
      }
      for (const orb of this.orbs) this.drawOrb(ctx, this.project(orb.lane, orb.z));
      for (const shot of this.projectiles) {
        if (shot.z < 60 && shot.z > 1) this.drawLaneTelegraph(ctx, shot.lane, shot.z, "BAHAYA · LAJUR " + (shot.lane + 1), "#ff5e71");
        this.drawWaterProjectile(ctx, this.project(shot.lane, shot.z));
      }
    }

    drawObstacle(ctx, kind, p) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.scale, p.scale);
      ctx.fillStyle = "rgba(0,18,29,.28)"; ctx.beginPath(); ctx.ellipse(0, 8, 48, 12, 0, 0, TAU); ctx.fill();
      if (kind === "pole") {
        ctx.strokeStyle = "#493d32"; ctx.lineWidth = 15; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-27, 2); ctx.lineTo(25, -74); ctx.stroke();
        ctx.strokeStyle = "#b98b60"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-30, -1); ctx.lineTo(22, -77); ctx.stroke();
        ctx.fillStyle = "#e5b16d"; ctx.fillRect(17, -81, 16, 8);
      } else if (kind === "debris") {
        ctx.fillStyle = "#91623b"; ctx.beginPath(); ctx.moveTo(-49, -12); ctx.lineTo(-36, -30);
        ctx.lineTo(45, -25); ctx.lineTo(51, -8); ctx.lineTo(16, 1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#c28a51"; ctx.fillRect(-34, -25, 54, 7); ctx.fillRect(-12, -13, 44, 6);
      } else {
        ctx.fillStyle = "rgba(133,235,245,.80)"; ctx.beginPath(); ctx.moveTo(-54, 6);
        ctx.quadraticCurveTo(-28, -54, -5, -23); ctx.quadraticCurveTo(22, -88, 55, 6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(236,255,255,.9)"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-42, 1); ctx.quadraticCurveTo(-12, -38, 5, -20);
        ctx.quadraticCurveTo(34, -56, 47, 2); ctx.stroke();
      }
      ctx.restore();
    }

    drawOrb(ctx, p) {
      ctx.save(); ctx.translate(p.x, p.y - 16 * p.scale); ctx.scale(p.scale, p.scale);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 35);
      glow.addColorStop(0, "rgba(233,255,246,.95)"); glow.addColorStop(0.35, "rgba(88,255,218,.7)");
      glow.addColorStop(1, "rgba(39,210,218,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 35, 0, TAU); ctx.fill();
      ctx.fillStyle = "#b9ffe8"; ctx.strokeStyle = "#e7fff7"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#43dabc"; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(8, 0);
      ctx.lineTo(0, 9); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    }

    drawWaterProjectile(ctx, p) {
      ctx.save(); ctx.translate(p.x, p.y - 30 * p.scale); ctx.scale(p.scale, p.scale);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
      glow.addColorStop(0, "rgba(255,230,241,.96)"); glow.addColorStop(0.35, "rgba(255,73,124,.82)");
      glow.addColorStop(1, "rgba(255,39,91,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fa7194"; ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#ffe4ec"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 18 + Math.sin(this.elapsed * 10) * 3, 0, TAU); ctx.stroke(); ctx.restore();
    }

    drawNazwa(ctx, lane, z, alpha = 1, thrown = false, throwT = 0) {
      const p = this.project(lane, Math.max(0, z));
      const scale = p.scale * 0.88;
      const x = thrown ? 510 + Math.sin(throwT * 7) * 95 : p.x;
      const y = thrown ? 220 - throwT * 95 : p.y - 5;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
      if (thrown) ctx.rotate(throwT * 1.3);
      this.drawPerson(ctx, scale, "nazwa", 0); ctx.restore();
    }

    drawPerson(ctx, scale, kind, attack = 0) {
      ctx.save(); ctx.scale(scale, scale);
      const palette = {
        arsyad: { shirt: "#2566bf", pants: "#24364e", skin: "#d99b73", trim: "#83c8ff" },
        aan: { shirt: "#9b633c", pants: "#3c2e2a", skin: "#d9a17c", trim: "#e7bf7b" },
        nazwa: { shirt: "#8a4ab1", pants: "#402b62", skin: "#d79a83", trim: "#eac2ff" }
      }[kind];
      const bob = Math.sin(this.elapsed * 11 + (kind === "aan" ? 1 : 0)) * 2.2;
      ctx.fillStyle = "rgba(0,16,28,.32)"; ctx.beginPath(); ctx.ellipse(0, 3, 30, 8, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = palette.pants; ctx.lineWidth = 13; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-10, -27 + bob); ctx.lineTo(-15, -4); ctx.moveTo(9, -27 + bob); ctx.lineTo(14, -4); ctx.stroke();
      ctx.strokeStyle = "#262a36"; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-17, -4); ctx.lineTo(-6, -2); ctx.moveTo(12, -4); ctx.lineTo(24, -2); ctx.stroke();
      ctx.fillStyle = palette.shirt; ctx.beginPath(); ctx.moveTo(-20, -72 + bob);
      ctx.quadraticCurveTo(0, -82 + bob, 20, -72 + bob); ctx.lineTo(23, -31);
      ctx.quadraticCurveTo(0, -22, -23, -31); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = palette.trim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -73 + bob); ctx.lineTo(0, -34); ctx.stroke();
      ctx.strokeStyle = palette.shirt; ctx.lineWidth = 10; ctx.beginPath();
      ctx.moveTo(-16, -65 + bob); ctx.lineTo(-29 - attack * 28, -46 + bob);
      ctx.moveTo(16, -65 + bob); ctx.lineTo(28 + attack * 34, -49 + bob); ctx.stroke();
      ctx.fillStyle = palette.skin;
      ctx.beginPath(); ctx.arc(-29 - attack * 28, -46 + bob, 6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(28 + attack * 34, -49 + bob, 6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -91 + bob, 15, 18, 0, 0, TAU); ctx.fill();
      if (kind === "arsyad") {
        ctx.fillStyle = "#143c7a"; ctx.beginPath(); ctx.moveTo(-16, -103 + bob);
        ctx.quadraticCurveTo(0, -118 + bob, 17, -101 + bob); ctx.lineTo(15, -95 + bob);
        ctx.quadraticCurveTo(0, -101 + bob, -15, -94 + bob); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#dbefff"; ctx.fillRect(-5, -101 + bob, 10, 3);
      } else if (kind === "aan") {
        ctx.fillStyle = "#2e2525"; ctx.beginPath(); ctx.ellipse(0, -103 + bob, 17, 8, 0, Math.PI, TAU); ctx.fill();
        ctx.fillRect(-16, -105 + bob, 32, 5); ctx.strokeStyle = "#c89a5d"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-11, -102 + bob, 5, Math.PI, TAU); ctx.stroke();
      } else {
        // Kerudung wraps the crown, cheeks, neck and shoulders; no hair is exposed.
        ctx.fillStyle = "#43215f"; ctx.beginPath(); ctx.moveTo(-19, -96 + bob);
        ctx.quadraticCurveTo(-23, -121 + bob, 0, -126 + bob); ctx.quadraticCurveTo(24, -119 + bob, 20, -91 + bob);
        ctx.lineTo(27, -62 + bob); ctx.quadraticCurveTo(9, -53 + bob, 0, -65 + bob);
        ctx.quadraticCurveTo(-13, -53 + bob, -27, -63 + bob); ctx.closePath(); ctx.fill();
        ctx.fillStyle = palette.skin; ctx.beginPath(); ctx.ellipse(0, -92 + bob, 10.5, 14, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#5e347b"; ctx.beginPath(); ctx.moveTo(-10, -105 + bob);
        ctx.quadraticCurveTo(0, -113 + bob, 11, -104 + bob); ctx.lineTo(9, -98 + bob);
        ctx.quadraticCurveTo(0, -103 + bob, -10, -98 + bob); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#d9b2f0"; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(-21, -72 + bob); ctx.quadraticCurveTo(0, -59 + bob, 22, -73 + bob); ctx.stroke();
        ctx.fillStyle = "#f1d9ff"; ctx.beginPath(); ctx.arc(12, -66 + bob, 3, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = "#28202a"; ctx.beginPath(); ctx.arc(-5, -92 + bob, 1.5, 0, TAU); ctx.arc(5, -92 + bob, 1.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#8a4c4b"; ctx.lineWidth = 1.4; ctx.beginPath();
      ctx.moveTo(-3, -84 + bob); ctx.quadraticCurveTo(0, -82 + bob, 3, -84 + bob); ctx.stroke();
      ctx.restore();
    }

    drawRunnerPair(ctx) {
      const centerX = this.laneCenterX(this.laneVisual, 1), aanX = this.laneCenterX(this.aanLaneVisual, 1) - 16;
      const baseY = 506, shadowY = baseY - this.jumpHeight;
      ctx.save();
      ctx.globalAlpha = this.invulnerable > 0 && Math.floor(this.elapsed * 18) % 2 ? 0.45 : 1;
      this.drawPersonAt(ctx, aanX - 12, baseY + 2, 0.78, "aan", 0);
      this.drawPersonAt(ctx, centerX + 24, shadowY, 1.03, "arsyad", this.attackAnim > 0 ? this.attackAnim / 0.25 : 0);
      ctx.restore();
    }

    drawPersonAt(ctx, x, y, scale, kind, attack) {
      ctx.save(); ctx.translate(x, y); this.drawPerson(ctx, scale, kind, attack); ctx.restore();
    }

    drawHud(ctx, w, h) {
      ctx.save(); ctx.textAlign = "left"; ctx.fillStyle = "rgba(4,19,34,.70)";
      roundRect(ctx, 14, 12, 204, 65, 13); ctx.fill();
      ctx.fillStyle = "#e6fbff"; ctx.font = "900 12px sans-serif"; ctx.fillText("ARSYAD + AAN JAWA", 26, 32);
      drawBar(ctx, 26, 42, 178, 10, this.playerHp / this.playerMaxHp, "#62e5cb");
      ctx.fillStyle = "#e6fbff"; ctx.font = "800 10px sans-serif"; ctx.fillText("HP " + this.playerHp + " / " + this.playerMaxHp, 26, 66);
      ctx.fillStyle = "rgba(4,19,34,.70)"; roundRect(ctx, w - 292, 12, 278, 65, 13); ctx.fill();
      ctx.textAlign = "right"; ctx.fillStyle = "#ffe8f4"; ctx.font = "900 13px sans-serif"; ctx.fillText("BOSS · NAZWA", w - 26, 32);
      drawBar(ctx, w - 278, 42, 250, 11, this.bossHp / this.bossMaxHp, "#f16ba5");
      ctx.fillStyle = "#ffe8f4"; ctx.font = "800 10px sans-serif"; ctx.fillText("HP " + this.bossHp + " / " + this.bossMaxHp, w - 26, 66);
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(4,19,34,.72)";
      roundRect(ctx, 14, h - 54, 252, 39, 10); ctx.fill();
      ctx.fillStyle = "#a8fff0"; ctx.font = "900 11px sans-serif"; ctx.fillText("ORB ENERGI", 26, h - 37);
      drawBar(ctx, 112, h - 45, 140, 12, this.energy / 100, "#55f2d1");
      ctx.fillStyle = "#eaffff"; ctx.font = "900 10px sans-serif"; ctx.fillText(this.energy + "%", 221, h - 35);
      ctx.textAlign = "center"; ctx.fillStyle = "rgba(4,19,34,.68)";
      roundRect(ctx, w / 2 - 122, h - 49, 244, 31, 11); ctx.fill();
      ctx.fillStyle = "#e6faff"; ctx.font = "800 10px sans-serif";
      ctx.fillText("← → PINDAH LAJUR   ·   SPACE LOMPAT   ·   J SERANG", w / 2, h - 29);
      ctx.fillStyle = "rgba(6,27,44,.75)"; roundRect(ctx, w / 2 - 102, 88, 204, 27, 10); ctx.fill();
      ctx.fillStyle = this.bossDistance > 28.5 ? "#ffe6a8" : "#aaffed";
      ctx.font = "900 11px sans-serif";
      ctx.fillText(this.bossDistance > 28.5 ? "JARAK SERANG: " + Math.ceil(this.bossDistance - 28.5) + " m" :
        (this.energy >= 60 ? "SERANG SPESIAL TERISI!" : "MASUK JALUR NAZWA · SERANG!"), w / 2, 106);
      ctx.restore();
    }

    drawCutscene(ctx, w, h) {
      const time = this.cutscene?.time || 0, dark = clamp((time - 2.65) / 1.4, 0, 0.78);
      this.drawSky(ctx, w, h, dark); this.drawWater(ctx, w, h, dark); this.drawRaftTrack(ctx, w, h);
      this.drawRunnerPair(ctx);
      if (this.fx.geyser > 0) this.drawGeyser(ctx, w, h, time);
      if (this.fx.vortex > 0) this.drawVortex(ctx, w, h, time);
      if (this.fx.storm > 0) this.drawStorm(ctx, w, h, time);
      if (this.fx.tsunami > 0) this.drawTsunami(ctx, w, h, time);
      if (this.fx.underwater > 0) this.drawUnderwater(ctx, w, h, time);
      if (time > 0.52 && time < 2.65) this.drawNazwa(ctx, this.bossLane, 23, 1, true, time - 0.5);
      if (this.fx.black > 0) {
        ctx.fillStyle = "rgba(0,0,0," + clamp((time - 6.8) / 1.45, 0, 1) + ")";
        ctx.fillRect(0, 0, w, h);
      }
    }

    drawGeyser(ctx, w, h, time) {
      const power = clamp((time - 0.35) / 0.55, 0, 1) * (1 - clamp((time - 2.35) / 1.0, 0, 1));
      ctx.save(); ctx.globalAlpha = power;
      for (let i = 0; i < 7; i++) {
        const x = 480 + Math.sin(time * 3 + i * 2.2) * (28 + i * 10), top = 70 + i * 24 + Math.sin(time * 5 + i) * 20;
        ctx.strokeStyle = i % 2 ? "rgba(175,255,255,.9)" : "rgba(70,190,235,.95)";
        ctx.lineWidth = 12 - i * 0.7; ctx.beginPath();
        ctx.moveTo(480 + (i - 3) * 12, h + 20);
        ctx.bezierCurveTo(x - 75, 350 - i * 8, x + 80, top + 80, x, top); ctx.stroke();
      }
      for (let i = 0; i < 28; i++) {
        const x = 480 + Math.sin(time * 4 + i * 7) * (40 + i * 2);
        const y = 120 + ((i * 37 - time * 150) % 290 + 290) % 290;
        ctx.fillStyle = "rgba(215,255,255,.88)"; ctx.beginPath(); ctx.arc(x, y, 2 + i % 4, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    drawVortex(ctx, w, h, time) {
      const radius = 42 + (time - 1.45) * 42; ctx.save(); ctx.translate(w * 0.5, 424);
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = "rgba(93,231,247," + (0.48 - i * 0.045) + ")";
        ctx.lineWidth = 8 - i * 0.6; ctx.beginPath();
        ctx.ellipse(0, 0, radius + i * 23, (radius + i * 23) * 0.28, time * (i % 2 ? -0.45 : 0.45), 0, TAU * 0.88);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawStorm(ctx, w, h, time) {
      const flash = Math.max(0, Math.sin(time * 10) - 0.65) * 0.65;
      if (flash > 0) { ctx.fillStyle = "rgba(201,231,255," + flash + ")"; ctx.fillRect(0, 0, w, h); }
      ctx.save(); ctx.strokeStyle = "rgba(218,240,255,.92)"; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const x = 140 + i * 330 + Math.sin(time * 5 + i) * 30;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x - 15, 67); ctx.lineTo(x + 18, 104);
        ctx.lineTo(x - 12, 155); ctx.lineTo(x + 26, 208); ctx.stroke();
      }
      ctx.restore();
    }

    drawTsunami(ctx, w, h, time) {
      const progress = clamp((time - 3.65) / 1.45, 0, 1), crestY = 180 + (1 - progress) * 280;
      ctx.save(); ctx.fillStyle = "rgba(14,91,132,.94)";
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, crestY + 60);
      ctx.bezierCurveTo(w * 0.16, crestY - 90, w * 0.26, crestY + 30, w * 0.43, crestY - 34);
      ctx.bezierCurveTo(w * 0.62, crestY - 150, w * 0.76, crestY + 30, w, crestY - 90);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(207,255,255,.96)"; ctx.lineWidth = 18;
      ctx.beginPath(); ctx.moveTo(0, crestY + 60);
      ctx.bezierCurveTo(w * 0.16, crestY - 90, w * 0.26, crestY + 30, w * 0.43, crestY - 34);
      ctx.bezierCurveTo(w * 0.62, crestY - 150, w * 0.76, crestY + 30, w, crestY - 90); ctx.stroke();
      ctx.fillStyle = "rgba(163,239,249,.3)";
      for (let i = 0; i < 10; i++) {
        const x = i * 110 + Math.sin(time * 4 + i) * 16;
        ctx.beginPath(); ctx.ellipse(x, crestY + 55 + (i % 3) * 15, 34, 9, 0, 0, TAU); ctx.fill();
      }
      if (progress > 0.78) {
        ctx.fillStyle = "rgba(15,103,153," + (clamp((progress - 0.78) / 0.22, 0, 1) * 0.85) + ")";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }

    drawUnderwater(ctx, w, h, time) {
      const alpha = clamp((time - 5.35) / 1.1, 0, 1); ctx.save();
      const underwater = ctx.createLinearGradient(0, 0, 0, h);
      underwater.addColorStop(0, "#031a37"); underwater.addColorStop(0.48, "#07395a"); underwater.addColorStop(1, "#010a1b");
      ctx.globalAlpha = alpha; ctx.fillStyle = underwater; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++) {
        const x = 80 + i * 205 + Math.sin(time * 0.7 + i) * 28;
        ctx.fillStyle = "rgba(91,204,255,.09)"; ctx.beginPath();
        ctx.moveTo(x - 65, 0); ctx.lineTo(x + 5, 0); ctx.lineTo(x + 155, h); ctx.lineTo(x + 55, h); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = "rgba(128,209,236,.12)";
      for (let i = 0; i < 12; i++) {
        const y = (i * 48 + time * 20) % h; ctx.beginPath(); ctx.moveTo(0, y + Math.sin(time * 2 + i) * 5);
        ctx.quadraticCurveTo(w * 0.5, y - 9, w, y + Math.cos(time + i) * 6); ctx.stroke();
      }
      for (const bubble of this.bubbles) {
        ctx.globalAlpha = alpha * clamp(bubble.life, 0, 1); ctx.strokeStyle = "rgba(211,249,255,.75)";
        ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bubble.x, bubble.y, bubble.r, 0, TAU); ctx.stroke();
        ctx.fillStyle = "rgba(202,244,255,.12)"; ctx.beginPath();
        ctx.arc(bubble.x - bubble.r * 0.28, bubble.y - bubble.r * 0.3, bubble.r * 0.28, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    dispose() {
      const snapshot = this.sceneAudit ? { ...this.sceneAudit } : this.guard.audit(this.model, []);
      if (window.ArsyadAanJawaAudit === this.auditFn) window.ArsyadAanJawaAudit = () => snapshot;
      if (window.ArsyadBab3Audit === this.auditFn) window.ArsyadBab3Audit = null;
      this.touchDirections.clear();
      this.audio?.setUnderwater?.(false, 0.12);
      if (this.audioStarted) this.audio?.stopTrack(0.16);
      this.cutscene?.dispose();
      window.ArsyadBab3Audit = null;
      super.dispose();
    }
  }

  function lerpColor(a, b, t) {
    const parse = value => value.match(/\w\w/g).map(part => parseInt(part, 16));
    const aa = parse(a), bb = parse(b);
    return "#" + aa.map((v, i) => Math.round(lerp(v, bb[i], clamp(t, 0, 1))).toString(16).padStart(2, "0")).join("");
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawBar(ctx, x, y, w, h, value, color) {
    ctx.fillStyle = "rgba(219,244,250,.16)"; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = color; roundRect(ctx, x, y, Math.max(3, w * clamp(value, 0, 1)), h, h / 2); ctx.fill();
  }
  window.Stage0 = window.Stage0 || {};
  window.Stage0.Bab3Scene = Bab3Scene;
})();