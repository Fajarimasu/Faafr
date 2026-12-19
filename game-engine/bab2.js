/* BAB 2 — Side-view Karate Duel above the clouds.
   Isolated scene: owns its input surface, timers, cutscene and audio lifecycle. */
(() => {
  "use strict";
  const NS = window.Stage0 = window.Stage0 || {};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const TAU = Math.PI * 2;

  class Bab2Scene extends NS.BaseScene {
    constructor(context = {}) {
      super(context);
      this.manager = context.manager || null;
      this.width = 960;
      this.height = 560;
      this.groundY = 414;
      this.phase = "fight";
      this.elapsed = 0;
      this.simTime = 0;
      this.gameFeel = window.ArsyadGameFeel || new NS.GameFeel();
      this.audio = window.ArsyadAudio || null;
      this.guard = new NS.AanJawaSingleton();
      this.chapterHandoff = context.chapterHandoff || {};
      this.playerActor = this.chapterHandoff.player || { id: "arsyad-player", kind: "player", x: 300, y: 0, z: 0 };
      this.aan = context.aanJawaInstance || this.chapterHandoff.companion || this.chapterHandoff.party?.find(p => p?.kind === "aan_jawa") || {
        id: "aan-jawa-companion", actorId: "aan-jawa-companion", kind: "aan_jawa", ally: true, x: 190, y: 0, z: 0
      };
      this.model = {
        hasJoinedAanJawa: true,
        aan_ally: true,
        aanJawaInstance: this.aan,
        entities: [],
        mount_mode: "NONE",
        aanJawaMesh: null
      };
      this.guard.ensure(this.model, { x: 190, y: 0, z: 0 });
      this.player = this.playerActor;
      Object.assign(this.player, {
        id: "arsyad-player", kind: "player", x: 310, y: this.groundY,
        vx: 0, vy: 0, hp: 100, maxHp: 100, facing: 1,
        grounded: true, blocking: false, attack: null, attackCooldown: 0,
        stun: 0, hurtFlash: 0, jumpCount: 0
      });
      Object.assign(this.aan, {
        id: "aan-jawa-companion", actorId: "aan-jawa-companion",
        kind: "aan_jawa", ally: true, x: 172, y: this.groundY,
        glow: true, cheering: true
      });
      this.fikrul = {
        id: "fikrul-boss", kind: "fikrul", x: 700, y: this.groundY,
        vx: 0, vy: 0, hp: 180, maxHp: 180, facing: -1,
        grounded: true, blocking: false, attack: null, stun: 0,
        hurtFlash: 0, phase: "approach", phaseTime: 0.8,
        attackKind: "flying-kick", hitDone: false,
        aiCooldown: 1.05, rage: false
      };
      this.specialMeter = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.totalHits = 0;
      this.lastAction = "READY";
      this.touchAxis = 0;
      this.moveAxis = 0;
      this.touchBlock = false;
      this.touchButtons = new Set();
      this.touchMoveTap = 0;
      this.particles = [];
      this.cloudShockwave = null;
      this.wind = Array.from({ length: 26 }, (_, i) => ({
        x: (i * 137 + 31) % this.width,
        y: 36 + (i * 67) % 350,
        length: 22 + (i * 19) % 52,
        speed: 40 + (i * 13) % 105,
        alpha: 0.12 + (i % 4) * 0.035
      }));
      this.clouds = [];
      for (let layer = 0; layer < 4; layer++) {
        for (let i = 0; i < 8; i++) {
          this.clouds.push({
            x: (i * 143 + layer * 53) % 1120 - 80,
            y: 35 + layer * 76 + (i % 3) * 18,
            scale: 0.62 + (i % 4) * 0.15,
            speed: (10 + layer * 12) * (i % 2 ? 1 : -1),
            layer
          });
        }
      }
      this.camera = { x: 0, y: 0, zoom: 1, shake: 0 };
      this.lightningCooldown = 0;
      this.cinematicElapsed = 0;
      this.cinematicBeat = "impact";
      this.skyCrack = 0;
      this.flood = 0;
      this.platformCollapse = 0;
      this.transitionStarted = false;
      this.retryVisible = false;
      this.sceneAudit = null;
      this.auditFn = null;
      this.lastFrameQueue = [];
      this.root = null;
      this.controls = null;
      this.retryPanel = null;
      this.cutscene = null;
      this.audioStarted = false;
      this.startTime = 0;
    }

    init() {
      this.createControls();
      this.createCutscene();
      this.manager.register("BAB_2", Bab2Scene);
      this.audio?.playTrack("bgm_karate_duel");
      this.audioStarted = true;
      this.startTime = performance.now();
      this.gameFeel.clear();
      if (window.ArsyadControlManager?.registerGenre) {
        window.ArsyadControlManager.registerGenre("karate", ["left", "right", "jump", "block", "jab", "kick", "special"]);
      }
      this.syncHandoff();
      this.auditFn = () => this.sceneAudit || this.guard.audit(this.model, []);
      window.ArsyadAanJawaAudit = this.auditFn;
      window.ArsyadBab2Audit = this.auditFn;
    }

    syncHandoff() {
      const nextParty = [
        this.player,
        this.aan
      ];
      this.chapterHandoff = {
        from: "BAB_1",
        to: "BAB_2",
        player: this.player,
        companion: this.aan,
        party: nextParty
      };
      this.model.aanJawaInstance = this.aan;
      this.model.hasJoinedAanJawa = true;
      this.guard.ensure(this.model, { x: this.aan.x, y: this.aan.y, z: this.aan.z || 0 });
      this.sceneAudit = this.guard.audit(this.model, [
        [this.player.x, { kind: "player" }],
        [this.aan.x, this.aan]
      ]);
    }

    createControls() {
      const doc = document;
      this.root = doc.createElement("div");
      this.root.className = "bab2-overlay";
      this.root.setAttribute("aria-label", "Kontrol duel karate Bab 2");
      const hint = doc.createElement("div");
      hint.className = "bab2-key-hint";
      hint.textContent = "ARROW / WASD Gerak  ·  SPACE Lompat  ·  S / ↓ Tahan  ·  J / Z Jab  ·  K / X Tendang  ·  L / C Spesial";
      this.root.appendChild(hint);

      this.controls = doc.createElement("div");
      this.controls.className = "bab2-touch-controls";
      const definitions = [
        ["left", "◀", "KIRI"], ["right", "▶", "KANAN"], ["jump", "▲", "LOMPAT"],
        ["block", "▣", "TAHAN"], ["jab", "J", "JAB"], ["kick", "K", "TENDANG"], ["special", "✦", "SPESIAL"]
      ];
      for (const [action, glyph, label] of definitions) {
        const button = doc.createElement("button");
        button.type = "button";
        button.className = "bab2-touch-button bab2-" + action;
        button.setAttribute("aria-label", label);
        button.dataset.action = action;
        button.textContent = glyph;
        const down = event => {
          event.preventDefault();
          event.stopPropagation();
          this.audio?.unlock();
          try { button.setPointerCapture?.(event.pointerId); } catch (_) {}
          this.touchButtons.add(action);
          if (action === "left") this.touchMoveTap = -1;
          if (action === "right") this.touchMoveTap = 1;
          if (action === "block") this.touchBlock = true;
          if (action === "jump" || action === "jab" || action === "kick" || action === "special") this.performAction(action);
        };
        const up = event => {
          event.preventDefault?.();
          event.stopPropagation?.();
          this.touchButtons.delete(action);
          if (action === "block") this.touchBlock = false;
        };
        this.scope.listen(button, "pointerdown", down);
        this.scope.listen(button, "pointerup", up);
        this.scope.listen(button, "pointercancel", up);
        this.scope.listen(button, "lostpointercapture", up);
        this.controls.appendChild(button);
      }
      this.root.appendChild(this.controls);

      this.retryPanel = doc.createElement("div");
      this.retryPanel.className = "bab2-retry-panel";
      const retryTitle = doc.createElement("strong");
      retryTitle.textContent = "ARSYAD TERJATUH";
      const retryText = doc.createElement("span");
      retryText.textContent = "Coba lagi duel melawan Fikrul.";
      const retryButton = doc.createElement("button");
      retryButton.type = "button";
      retryButton.className = "bab2-retry-button";
      retryButton.textContent = "↻ ULANGI DUEL";
      this.scope.listen(retryButton, "click", () => this.retry());
      this.retryPanel.append(retryTitle, retryText, retryButton);
      this.root.appendChild(this.retryPanel);
      doc.body.appendChild(this.root);
      this.scope.add(() => this.root?.remove());
      this.scope.listen(window, "keydown", event => {
        if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space"].includes(event.code)) event.preventDefault();
      });
      this.scope.listen(window, "blur", () => {
        this.touchButtons.clear();
        this.touchMoveTap = 0;
        this.touchBlock = false;
      });
    }

    createCutscene() {
      const subtitle = document.getElementById("cutscene-subtitle");
      const skipButton = document.getElementById("cutscene-skip");
      this.cutscene = new NS.CutsceneEngine({
        camera: { position: { x: 0, y: 0, z: 0 }, zoom: 1, updateProjectionMatrix() {} },
        subtitle,
        skipButton,
        onComplete: () => this.finishChapter()
      });
      this.scope.own(this.cutscene);
    }

    buildTransitionContext() {
      this.syncHandoff();
      return {
        hasJoinedAanJawa: true,
        aanJawaInstance: this.aan,
        chapterHandoff: this.chapterHandoff,
        party: this.chapterHandoff.party,
        previousChapter: "BAB_2"
      };
    }

    retry() {
      // A retry is valid only after the player has actually been defeated.
      // Enter/Space during a victory cutscene must not cancel it and restart the boss.
      if (this.transitionStarted || this.phase !== "fight" || this.player.hp > 0) return;
      this.audio?.unlock();
      this.audio?.playSFX("ui");
      this.manager.transitionTo("BAB_2", {
        duration: 180,
        context: this.buildTransitionContext()
      });
    }

    performAction(action) {
      if (this.phase !== "fight" || this.player.hp <= 0) return;
      this.audio?.unlock();
      if (action === "jump") {
        if (this.player.grounded && this.player.stun <= 0) {
          this.player.vy = -575;
          this.player.grounded = false;
          this.player.jumpCount = 1;
          this.audio?.playSFX("jump");
          this.spawnBurst(this.player.x, this.player.y - 8, 7, "#d8f6ff", 95);
        }
        return;
      }
      if (action === "block") {
        this.player.blocking = true;
        return;
      }
      const specs = {
        jab: { damage: 12, startup: 0.075, active: 0.12, recovery: 0.19, range: 104, knockback: 72, hitstun: 0.22, meter: 14 },
        kick: { damage: 22, startup: 0.18, active: 0.16, recovery: 0.37, range: 132, knockback: 160, hitstun: 0.38, meter: 22 },
        special: { damage: 44, startup: 0.31, active: 0.28, recovery: 0.57, range: 236, knockback: 265, hitstun: 0.68, meter: 0 }
      };
      const spec = specs[action];
      if (!spec || this.player.attack || this.player.attackCooldown > 0 || this.player.stun > 0) return;
      if (action === "special" && this.specialMeter < 100) {
        this.gameFeel.popup("METER BELUM PENUH", this.player.x, this.player.y - 116, { color: "#ffd86b", life: 0.8 });
        this.audio?.playSFX("block");
        return;
      }
      if (action === "special") {
        this.specialMeter = 0;
        this.audio?.playSFX("special");
      } else if (action === "jab") this.audio?.playSFX("jab");
      else this.audio?.playSFX("kick");

      this.player.blocking = false;
      this.player.attack = {
        type: action,
        elapsed: 0,
        startup: spec.startup,
        active: spec.active,
        recovery: spec.recovery,
        range: spec.range,
        damage: spec.damage,
        knockback: spec.knockback,
        hitstun: spec.hitstun,
        meter: spec.meter,
        hitDone: false,
        facing: this.player.facing
      };
      this.player.attackCooldown = spec.startup + spec.active + spec.recovery;
      this.lastAction = action.toUpperCase();
      if (action === "special") {
        this.camera.shake = 9;
        this.gameFeel.cameraShake(5, 0.16);
        this.spawnBurst(this.player.x + this.player.facing * 42, this.player.y - 68, 18, "#8ef6ff", 170);
      }
    }

    handleInput(input) {
      if (this.phase === "fight" && this.player.hp <= 0) {
        if (input.consume("Enter", "Space")) this.retry();
        return;
      }
      if (this.phase !== "fight") return;
      if (input.isDown("ArrowLeft","ArrowRight","KeyA","KeyD","Space","ArrowUp","KeyW","KeyJ","KeyZ","KeyK","KeyX","KeyL","KeyC","ArrowDown","KeyS","ShiftLeft","ShiftRight")) {
        this.audio?.unlock();
      }
      const axis = input.getAxis ? input.getAxis() : { x: 0, y: 0 };
      const left = input.isDown("ArrowLeft", "KeyA") || axis.x < -0.25 || this.touchButtons.has("left");
      const right = input.isDown("ArrowRight", "KeyD") || axis.x > 0.25 || this.touchButtons.has("right");
      const heldMove = (right ? 1 : 0) - (left ? 1 : 0);
      this.moveAxis = heldMove || this.touchMoveTap;
      this.touchMoveTap = 0;
      this.player.blocking = input.isDown("ArrowDown", "KeyS", "ShiftLeft", "ShiftRight") || this.touchBlock;
      if (input.consume("Space", "ArrowUp", "KeyW")) this.performAction("jump");
      if (input.consume("KeyJ", "KeyZ")) this.performAction("jab");
      if (input.consume("KeyK", "KeyX")) this.performAction("kick");
      if (input.consume("KeyL", "KeyC")) this.performAction("special");
      if (this.player.blocking) this.audio?.unlock();
    }

    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      this.elapsed += dt;
      const simDt = this.gameFeel.step(dt);
      this.advanceClouds(dt);
      this.updateParticles(dt);
      if (this.phase === "fight" && simDt > 0) {
        this.simTime += simDt;
        this.updateFight(simDt);
      } else if (this.phase === "cutscene") {
        this.updateCinematic(dt);
      }
      this.retryPanel?.classList.toggle("visible", this.phase === "fight" && this.player.hp <= 0);
      this.model.mount_mode = "NONE";
    }

    advanceClouds(dt) {
      for (const cloud of this.clouds) {
        cloud.x += cloud.speed * dt * (cloud.layer + 1) * 0.22;
        if (cloud.x > 1160) cloud.x = -180;
        if (cloud.x < -190) cloud.x = 1160;
      }
      for (const streak of this.wind) {
        streak.x -= streak.speed * dt;
        if (streak.x < -100) {
          streak.x = this.width + 90;
          streak.y = 24 + Math.random() * 340;
        }
      }
    }

    updateFight(dt) {
      if (this.player.hp <= 0 || this.fikrul.hp <= 0) return;
      const p = this.player;
      const f = this.fikrul;
      if (this.comboTimer > 0) this.comboTimer = Math.max(0, this.comboTimer - dt);
      else this.combo = 0;
      p.attackCooldown = Math.max(0, p.attackCooldown - dt);
      p.hurtFlash = Math.max(0, p.hurtFlash - dt);
      f.hurtFlash = Math.max(0, f.hurtFlash - dt);
      p.stun = Math.max(0, p.stun - dt);
      f.stun = Math.max(0, f.stun - dt);

      if (p.attack) {
        p.attack.elapsed += dt;
        const activeAt = p.attack.startup;
        const activeUntil = activeAt + p.attack.active;
        if (!p.attack.hitDone && p.attack.elapsed >= activeAt && p.attack.elapsed <= activeUntil) {
          this.tryPlayerHit();
        }
        if (this.phase !== "fight") return;
        if (p.attack.elapsed >= activeUntil + p.attack.recovery) p.attack = null;
      }

      if (p.stun <= 0 && !p.attack) {
        const targetV = this.moveAxis * 305;
        p.vx += (targetV - p.vx) * Math.min(1, dt * (this.moveAxis ? 13 : 9));
      } else if (p.attack) {
        p.vx *= Math.max(0, 1 - dt * 5);
      }
      p.x += p.vx * dt;
      p.x = clamp(p.x, 100, 860);
      if (Math.abs(p.vx) > 12) p.facing = p.vx > 0 ? 1 : -1;
      else p.facing = f.x >= p.x ? 1 : -1;
      p.vy += 1480 * dt;
      p.y += p.vy * dt;
      if (p.y >= this.groundY) {
        p.y = this.groundY;
        p.vy = 0;
        p.grounded = true;
        p.jumpCount = 0;
      }

      this.updateFikrulAI(dt);
      if (f.hp <= 0 && this.phase === "fight") this.startDefeatCutscene();
    }

    updateFikrulAI(dt) {
      const f = this.fikrul;
      const p = this.player;
      f.phaseTime -= dt;
      f.hurtFlash = Math.max(0, f.hurtFlash - dt);
      f.stun = Math.max(0, f.stun - dt);
      const dx = p.x - f.x;
      const abs = Math.abs(dx);
      f.facing = dx >= 0 ? 1 : -1;
      if (f.stun > 0) {
        f.vx *= Math.max(0, 1 - dt * 4.5);
        f.x += f.vx * dt;
        return;
      }

      if (f.phase === "approach") {
        const desired = 176;
        let move = 0;
        if (abs > desired + 24) move = Math.sign(dx) * 112;
        else if (abs < desired - 44) move = -Math.sign(dx) * 70;
        f.vx += (move - f.vx) * Math.min(1, dt * 3.2);
        f.x += f.vx * dt;
        f.x = clamp(f.x, 120, 860);
        if (f.phaseTime <= 0) {
          f.phaseTime = 0.78 + Math.random() * 0.42;
          const roll = Math.random();
          if (roll < 0.23) {
            f.phase = "block";
            f.blocking = true;
            f.phaseTime = 0.52 + Math.random() * 0.25;
          } else {
            f.phase = "telegraph";
            f.blocking = false;
            f.attackKind = roll > 0.78 ? "sweep" : "flying-kick";
            f.phaseTime = f.attackKind === "sweep" ? 0.86 : 0.72;
            f.hitDone = false;
            this.gameFeel.popup(f.attackKind === "sweep" ? "ANCANGAN SAPUAN!" : "ANCANGAN TENDANGAN!", f.x, f.y - 144, { color: "#ffe68b", life: 0.64 });
          }
        }
      } else if (f.phase === "block") {
        f.blocking = true;
        f.vx *= Math.max(0, 1 - dt * 7);
        if (f.phaseTime <= 0) {
          f.blocking = false;
          f.phase = "approach";
          f.phaseTime = 0.32;
        }
      } else if (f.phase === "telegraph") {
        f.blocking = false;
        f.vx *= Math.max(0, 1 - dt * 4);
        if (f.phaseTime <= 0) {
          f.phase = "attack";
          f.phaseTime = f.attackKind === "sweep" ? 0.26 : 0.34;
          this.resolveFikrulAttack();
        }
      } else if (f.phase === "attack") {
        if (f.attackKind === "flying-kick") {
          f.vx = -f.facing * 0 + f.facing * 155;
          f.y = this.groundY - Math.sin((1 - f.phaseTime / 0.34) * Math.PI) * 70;
        }
        f.x = clamp(f.x + f.vx * dt, 110, 870);
        if (f.phaseTime <= 0) {
          f.y = this.groundY;
          f.vx = 0;
          f.phase = "recover";
          f.phaseTime = 0.55;
        }
      } else if (f.phase === "recover") {
        f.vx *= Math.max(0, 1 - dt * 9);
        if (f.phaseTime <= 0) {
          f.phase = "approach";
          f.phaseTime = 0.55 + Math.random() * 0.45;
          f.aiCooldown = 0;
        }
      }
    }

    resolveFikrulAttack() {
      const f = this.fikrul;
      const p = this.player;
      const dx = Math.abs(p.x - f.x);
      const dy = Math.abs((p.y - this.groundY) - (f.y - this.groundY));
      const range = f.attackKind === "sweep" ? 185 : 160;
      const heightOk = f.attackKind === "sweep" ? p.grounded : (p.grounded || p.y < this.groundY - 36);
      if (dx > range || !heightOk || dy > 110) return;
      if (this.gameFeel.isInvulnerable()) return;
      const blocked = p.blocking && p.facing === -f.facing;
      const damage = blocked ? (f.attackKind === "sweep" ? 2 : 3) : (f.attackKind === "sweep" ? 17 : 14);
      p.hp = Math.max(0, p.hp - damage);
      if (!blocked) this.gameFeel.grantIFrames(0.42);
      p.hurtFlash = blocked ? 0.04 : 0.16;
      p.stun = blocked ? 0.06 : 0.33;
      p.vx = f.facing * (blocked ? 85 : 250);
      if (blocked) {
        this.gameFeel.popup("BLOCK!", p.x, p.y - 108, { color: "#9af5ff" });
        this.gameFeel.triggerHitstop(0.035);
        this.audio?.playSFX("block");
        this.specialMeter = Math.min(100, this.specialMeter + 9);
      } else {
        this.gameFeel.popup(f.attackKind === "sweep" ? "SAPUAN!" : "FLYING KICK!", p.x, p.y - 115, { color: "#ff9a84" });
        this.gameFeel.triggerHitstop(0.065);
        this.gameFeel.cameraShake(7, 0.2);
        this.gameFeel.hitFlash(0.09);
        this.spawnBurst(p.x, p.y - 62, 12, "#ffc77d", 140);
        this.audio?.playSFX("hit");
      }
    }

    tryPlayerHit() {
      const attack = this.player.attack;
      if (!attack || attack.hitDone) return;
      const dx = (this.fikrul.x - this.player.x) * attack.facing;
      const dy = Math.abs(this.fikrul.y - this.player.y);
      if (dx < 12 || dx > attack.range || dy > 128) return;
      attack.hitDone = true;
      const blocked = this.fikrul.blocking;
      const damage = blocked ? Math.max(2, Math.round(attack.damage * 0.19)) : attack.damage;
      this.fikrul.hp = Math.max(0, this.fikrul.hp - damage);
      this.fikrul.hurtFlash = 0.18;
      this.fikrul.stun = blocked ? 0.08 : attack.hitstun;
      this.fikrul.vx = attack.facing * (blocked ? 38 : attack.knockback);
      this.player.vx -= attack.facing * 20;
      if (!blocked) this.specialMeter = Math.min(100, this.specialMeter + attack.meter);
      else this.specialMeter = Math.min(100, this.specialMeter + Math.ceil(attack.meter * 0.6));
      if (this.comboTimer > 0) this.combo++;
      else this.combo = 1;
      this.comboTimer = 1.25;
      this.totalHits++;
      const label = blocked ? "BLOCKED!" : (attack.type === "special" ? "JUDAN BURST!" : attack.type === "kick" ? "HEAVY KICK!" : "JAB!");
      this.gameFeel.popup(label, this.fikrul.x, this.fikrul.y - 125, { color: blocked ? "#8eeeff" : "#ffe08a", life: 0.72 });
      if (this.combo >= 2) this.gameFeel.announce("combo", this.fikrul.x, this.fikrul.y - 157, { color: "#fff3af", life: 0.85 });
      this.gameFeel.triggerHitstop(attack.type === "special" ? 0.105 : attack.type === "kick" ? 0.075 : 0.045);
      this.gameFeel.cameraShake(attack.type === "special" ? 10 : attack.type === "kick" ? 6 : 3.4, 0.18);
      this.gameFeel.hitFlash(0.075);
      this.spawnBurst(this.fikrul.x - attack.facing * 22, this.fikrul.y - 72, attack.type === "special" ? 28 : 12, attack.type === "special" ? "#76f4ff" : "#ffd68b", attack.type === "special" ? 230 : 120);
      this.audio?.playSFX(blocked ? "block" : attack.type === "jab" ? "jab" : attack.type === "special" ? "special" : "kick");
      if (attack.type === "special") {
        this.gameFeel.cameraShake(12, 0.36);
        this.spawnShockwave(this.player.x + attack.facing * 65, this.player.y - 62, "#a4f7ff", 300);
      }
      if (this.fikrul.hp <= 0) {
        this.player.attack = null;
        this.player.vx = 0;
        this.startDefeatCutscene();
      }
    }

    startDefeatCutscene() {
      if (this.phase !== "fight") return;
      this.phase = "cutscene";
      this.cinematicElapsed = 0;
      this.cinematicBeat = "impact";
      this.player.attack = null;
      this.player.blocking = false;
      this.fikrul.blocking = false;
      this.fikrul.phase = "defeated";
      this.fikrul.vx = 0;
      this.gameFeel.triggerHitstop(0.14);
      this.gameFeel.cameraShake(13, 0.55);
      this.gameFeel.hitFlash(0.16);
      this.spawnShockwave((this.player.x + this.fikrul.x) * 0.5, this.groundY - 60, "#fff1a6", 360);
      this.audio?.playSFX("shockwave");
      this.cutscene.play([
        { at: 0, duration: 0.2, slowMo: 0.28, subtitle: "SERANGAN PAMUNGKAS MENGGUNCANG RING AWAN!", subtitleDuration: 0.9, run: () => this.onCinematicBeat("impact") },
        { at: 0.34, duration: 0.12, slowMo: 1, camera: { x: -4, y: -1, z: 0, zoom: 1.03 } },
        { at: 0.62, duration: 0.2, camera: { x: -8, y: -2, z: 0, zoom: 1.06 }, subtitle: "FIKRUL TERHEMPAS KE UJUNG JALAN LANGIT...", subtitleDuration: 1.0, run: () => this.onCinematicBeat("knockback") },
        { at: 1.62, duration: 0.2, camera: { x: 9, y: -12, z: 0, zoom: 1.11 }, subtitle: "AURA JUDAN KEMBALI MENYALA!", subtitleDuration: 1.1, run: () => this.onCinematicBeat("rage") },
        { at: 2.55, duration: 0.2, camera: { x: 0, y: -16, z: 0, zoom: 1.15 }, subtitle: "SATU HANTAMAN MEMBELAH JALAN LANGIT!", subtitleDuration: 1.25, run: () => this.onCinematicBeat("slam") },
        { at: 3.55, duration: 0.2, camera: { x: 0, y: -8, z: 0, zoom: 1.08 }, subtitle: "AIR BAH MENGALIR DERAS MENUJU CIMINDI DI BAWAH...", subtitleDuration: 1.35, run: () => this.onCinematicBeat("flood") },
        { at: 4.72, duration: 0.2, camera: { x: 8, y: -4, z: 0, zoom: 1.04 }, subtitle: "Rasakanlah, kamu tidak akan bisa mengejarku!", subtitleDuration: 1.8, run: () => this.onCinematicBeat("retreat") },
        { at: 5.92, duration: 0.2, camera: { x: 0, y: -3, z: 0, zoom: 1.02 }, subtitle: "LANTAI AWAN RUNTUH — CIMINDI MENANTI DI BAWAH!", subtitleDuration: 0.95, run: () => this.onCinematicBeat("collapse") },
        { at: 6.72, duration: 0.25, camera: { x: 0, y: 0, z: 0, zoom: 1.0 }, run: () => this.onCinematicBeat("black") }
      ]);
    }

    onCinematicBeat(beat) {
      this.cinematicBeat = beat;
      if (beat === "impact") {
        this.cloudShockwave = { x: (this.player.x + this.fikrul.x) * 0.5, y: this.groundY - 60, radius: 20, life: 0.92, max: 0.92 };
        this.gameFeel.cameraShake(13, 0.55);
        this.gameFeel.hitFlash(0.16);
        this.spawnShockwave((this.player.x + this.fikrul.x) * 0.5, this.groundY - 60, "#fff4b0", 520);
      } else if (beat === "knockback") {
        this.fikrul.vx = 580;
        this.fikrul.y = this.groundY - 125;
        this.spawnBurst(this.fikrul.x, this.fikrul.y - 30, 26, "#fff0a6", 200);
      } else if (beat === "rage") {
        this.fikrul.x = 780;
        this.fikrul.y = this.groundY - 8;
        this.fikrul.rage = true;
        this.fikrul.vx = 0;
        this.spawnBurst(this.fikrul.x, this.fikrul.y - 88, 25, "#ff9b6f", 230);
        this.gameFeel.cameraShake(6, 0.3);
      } else if (beat === "slam") {
        this.skyCrack = 0.18;
        this.gameFeel.cameraShake(16, 0.62);
        this.gameFeel.hitFlash(0.12);
        this.spawnShockwave(520, this.groundY - 9, "#a8efff", 460);
        this.spawnBurst(520, this.groundY - 16, 46, "#d5f8ff", 280);
        this.audio?.playSFX("lightning");
        this.audio?.playSFX("collapse");
      } else if (beat === "flood") {
        this.flood = 0.05;
        this.audio?.playSFX("erupt");
        this.spawnBurst(490, 468, 32, "#69dcff", 210);
      } else if (beat === "retreat") {
        this.fikrul.vx = 190;
        this.fikrul.y = this.groundY - 85;
        this.spawnBurst(this.fikrul.x, this.fikrul.y - 70, 18, "#fa986d", 150);
      } else if (beat === "collapse") {
        this.platformCollapse = 0.04;
        this.gameFeel.cameraShake(12, 0.9);
        this.audio?.playSFX("collapse");
      } else if (beat === "black") {
        this.platformCollapse = 1;
      }
    }

    updateCinematic(dt) {
      this.cutscene.update(dt);
      this.camera.x = this.cutscene.cameraState.x;
      this.camera.y = this.cutscene.cameraState.y;
      this.camera.zoom = this.cutscene.cameraState.zoom;
      const t = this.cutscene.time;
      this.cinematicElapsed = t;
      if (this.cloudShockwave) {
        this.cloudShockwave.life = Math.max(0, this.cloudShockwave.life - dt);
        this.cloudShockwave.radius += 720 * dt;
        if (this.cloudShockwave.life <= 0) this.cloudShockwave = null;
      }
      if (t >= 0.62 && t < 1.62) {
        this.fikrul.x = lerp(700, 820, easeOut((t - 0.62) / 1.0));
        this.fikrul.y = this.groundY - Math.sin(clamp((t - 0.62) / 1.0, 0, 1) * Math.PI) * 158;
      } else if (t >= 1.62 && t < 2.55) {
        this.fikrul.x = 790;
        this.fikrul.y = this.groundY - 18 - Math.sin(t * 12) * 4;
      } else if (t >= 2.55 && t < 4.72) {
        this.fikrul.x = 785;
        this.fikrul.y = this.groundY - 8 - Math.sin(t * 7) * 4;
        this.skyCrack = Math.max(this.skyCrack, clamp((t - 2.55) / 1.2, 0, 1));
        this.flood = Math.max(this.flood, clamp((t - 3.5) / 1.15, 0, 1));
      } else if (t >= 4.72 && t < 5.92) {
        this.fikrul.x = lerp(785, 1040, easeOut((t - 4.72) / 1.2));
        this.fikrul.y = this.groundY - 105 - Math.sin(t * 8) * 8;
      } else if (t >= 5.92) {
        this.platformCollapse = clamp((t - 5.92) / 0.95, 0, 1);
        this.fikrul.x = 1040 + (t - 5.92) * 70;
      }
      if (t < 0.75 || (t >= 2.45 && t < 3.25) || (t >= 5.9 && t < 6.8)) {
        this.camera.shake = Math.max(this.camera.shake, 7);
      } else this.camera.shake = Math.max(0, this.camera.shake - dt * 17);
      this.lightningCooldown = Math.max(0, this.lightningCooldown - dt);
      if (t > 2.5 && t < 4.9 && this.lightningCooldown <= 0) {
        this.spawnLightning();
        this.lightningCooldown = 0.34 + Math.random() * 0.28;
      }
      if (t > 3.2 && t < 5.8 && Math.random() < 0.54) this.spawnWaterSpray();
      if (t > 5.9) {
        this.gameFeel.cameraShake(9, 0.16);
        this.spawnBurst(480 + Math.random() * 160, this.groundY + 12, 3, "#a9efff", 95);
      }
    }

    finishChapter() {
      if (this.transitionStarted) return;
      this.transitionStarted = true;
      this.platformCollapse = 1;
      this.audio?.playSFX("collapse");
      this.audio?.stopTrack(0.22);
      const transitionContext = this.buildTransitionContext();
      transitionContext.previousChapter = "BAB_2";
      transitionContext.fikrulDefeated = true;
      transitionContext.skyRoadSplit = true;
      this.manager.transitionTo("BAB_3", {
        duration: 380,
        context: transitionContext
      });
    }

    spawnBurst(x, y, count, color, spread = 100) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const speed = 22 + Math.random() * spread;
        this.particles.push({
          x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 18,
          size: 1.4 + Math.random() * 4.4, life: 0.28 + Math.random() * 0.55,
          max: 0.84, color, kind: "spark"
        });
      }
    }

    spawnShockwave(x, y, color, maxRadius) {
      this.particles.push({ x, y, radius: 8, maxRadius, life: 0.62, max: 0.62, color, kind: "shockwave" });
    }

    spawnLightning() {
      const x = 130 + Math.random() * 700;
      this.particles.push({ x, y: 30, life: 0.28, max: 0.28, color: "#e9fbff", kind: "lightning", points: Array.from({ length: 7 }, (_, i) => ({ x: (Math.random() - 0.5) * 34, y: i * 43 })) });
      this.audio?.playSFX("lightning");
    }

    spawnWaterSpray() {
      this.spawnBurst(430 + Math.random() * 130, 484, 4, "#7ce2ff", 100);
    }

    updateParticles(dt) {
      this.particles = this.particles.filter(p => {
        p.life -= dt;
        if (p.kind === "spark") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 210 * dt;
          p.vx *= Math.max(0, 1 - dt * 1.8);
        } else if (p.kind === "shockwave") p.radius = lerp(p.radius, p.maxRadius, dt * 4.8);
        return p.life > 0;
      });
    }

    render(ctx) {
      if (!ctx) return;
      const w = ctx.canvas?.width || this.width;
      const h = ctx.canvas?.height || this.height;
      ctx.save();
      if (this.phase === "cutscene") {
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(this.camera.zoom, this.camera.zoom);
        ctx.translate(-w * 0.5 + this.camera.x, -h * 0.5 + this.camera.y);
      }
      const shake = this.gameFeel.shakeOffset();
      const cameraShake = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake : 0;
      ctx.translate(shake.x + cameraShake, shake.y + cameraShake * 0.55);
      this.drawSky(ctx, w, h);
      this.drawCloudParallax(ctx, w, h);
      this.drawArena(ctx, w, h);
      this.drawWind(ctx, w, h);
      if (this.phase === "fight") {
        this.drawFighter(ctx, this.aan, "aan", 1, 0.7);
        this.drawFighter(ctx, this.player, "arsyad", this.player.facing, 1);
        this.drawFighter(ctx, this.fikrul, "fikrul", this.fikrul.facing, 1);
      } else {
        this.drawFighter(ctx, this.aan, "aan", 1, 0.78);
        this.drawFighter(ctx, this.player, "arsyad", 1, 1);
        this.drawFighter(ctx, this.fikrul, "fikrul", -1, this.fikrul.x < 960 ? 1 : 0.82);
        this.drawCinematicFx(ctx, w, h);
      }
      this.drawParticles(ctx);
      if (this.phase === "fight") this.drawHUD(ctx, w, h);
      if (this.phase === "cutscene" && this.platformCollapse > 0.8) {
        ctx.fillStyle = "rgba(0,0,0," + clamp((this.cinematicElapsed - 6.55) / 0.35, 0, 0.85) + ")";
        ctx.fillRect(0, 0, w, h);
      }
      this.gameFeel.render2D(ctx);
      ctx.restore();
      this.lastFrameQueue = [
        { actorId: this.player.id, kind: "player" },
        { actorId: this.aan.actorId, kind: "aan_jawa" },
        { actorId: this.fikrul.id, kind: "fikrul" }
      ];
      this.sceneAudit = this.guard.audit(this.model, [
        [this.player.x, { kind: "player" }],
        [this.aan.x, this.aan],
        [this.fikrul.x, { kind: "fikrul" }]
      ]);
    }

    drawSky(ctx, w, h) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#153d79");
      grad.addColorStop(0.46, "#4d96d5");
      grad.addColorStop(1, "#f0d7ac");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const sun = ctx.createRadialGradient(748, 88, 14, 748, 88, 230);
      sun.addColorStop(0, "rgba(255,250,218,.82)");
      sun.addColorStop(0.32, "rgba(255,236,176,.25)");
      sun.addColorStop(1, "rgba(255,236,176,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(500, -80, 460, 390);
      ctx.fillStyle = "rgba(255,255,255,.13)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 85 + i * 36);
        ctx.quadraticCurveTo(300, 42 + i * 47, 620, 100 + i * 31);
        ctx.quadraticCurveTo(790, 125 + i * 12, w, 62 + i * 52);
        ctx.lineTo(w, 0); ctx.lineTo(0, 0); ctx.fill();
      }
    }

    drawCloudShape(ctx, x, y, scale, alpha = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#eaf7ff";
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 25, 0, 0, TAU);
      ctx.ellipse(-38, -9, 35, 27, 0, 0, TAU);
      ctx.ellipse(3, -24, 43, 34, 0, 0, TAU);
      ctx.ellipse(42, -10, 36, 25, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.46)";
      ctx.beginPath();
      ctx.ellipse(-2, -22, 31, 18, 0, 0, TAU);
      ctx.ellipse(34, -13, 20, 10, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(105,158,194,.15)";
      ctx.beginPath();
      ctx.ellipse(0, 12, 55, 11, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    drawCloudParallax(ctx, w, h) {
      for (const cloud of this.clouds) {
        let scatterX = 0, scatterY = 0, scatterScale = 1;
        if (this.cloudShockwave) {
          const dx = cloud.x - this.cloudShockwave.x;
          const dy = cloud.y - this.cloudShockwave.y;
          const distance = Math.max(1, Math.hypot(dx, dy));
          const wave = 1 - Math.abs(distance - this.cloudShockwave.radius) / 120;
          const influence = clamp(wave, 0, 1) * (this.cloudShockwave.life / this.cloudShockwave.max);
          scatterX = dx / distance * influence * 58;
          scatterY = dy / distance * influence * 30;
          scatterScale = 1 + influence * 0.18;
        }
        this.drawCloudShape(ctx, cloud.x + scatterX, cloud.y + scatterY, cloud.scale * scatterScale, 0.18 + cloud.layer * 0.12);
      }
      const horizon = ctx.createLinearGradient(0, 300, 0, 490);
      horizon.addColorStop(0, "rgba(255,255,255,0)");
      horizon.addColorStop(1, "rgba(255,255,255,.58)");
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 285, w, 205);
    }

    drawArena(ctx, w, h) {
      const collapse = this.phase === "cutscene" ? this.platformCollapse : 0;
      const split = this.phase === "cutscene" ? this.skyCrack : 0;
      const gap = collapse * 210;
      const centerGap = 5 + split * 58 + collapse * 108;
      const leftEdge = 54 - gap * 0.65;
      const rightEdge = w - 54 + gap * 0.65;
      const platformY = this.groundY + 28;
      this.drawCloudShape(ctx, w * 0.5, platformY + 48, 5.9, 0.94);
      ctx.save();
      ctx.fillStyle = "#e9f7ff";
      ctx.strokeStyle = "rgba(87,154,202,.65)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(leftEdge, platformY);
      ctx.lineTo(w * 0.5 - centerGap, platformY - 12);
      ctx.lineTo(w * 0.5 - centerGap, platformY + 34);
      ctx.lineTo(leftEdge + 24, platformY + 47);
      ctx.lineTo(leftEdge, platformY + 18);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w - leftEdge, platformY);
      ctx.lineTo(w * 0.5 + centerGap, platformY - 12);
      ctx.lineTo(w * 0.5 + centerGap, platformY + 34);
      ctx.lineTo(rightEdge - 24, platformY + 47);
      ctx.lineTo(rightEdge, platformY + 18);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = "rgba(93,165,208,.55)";
      ctx.fillRect(leftEdge + 18, platformY + 13, w * 0.5 - leftEdge - centerGap - 20, 8);
      ctx.fillRect(w * 0.5 + centerGap + 2, platformY + 13, w * 0.5 - leftEdge - centerGap - 20, 8);
      ctx.restore();

      // Floating dojo ring.
      ctx.save();
      ctx.shadowColor = "rgba(18,57,96,.24)";
      ctx.shadowBlur = 22;
      ctx.fillStyle = "#f8fcff";
      ctx.beginPath();
      ctx.ellipse(w * 0.5, this.groundY + 18, 414, 62, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      const ring = ctx.createLinearGradient(0, this.groundY - 8, 0, this.groundY + 47);
      ring.addColorStop(0, "#e7f6ff");
      ring.addColorStop(1, "#9bc8e7");
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, this.groundY + 11, 394, 46, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(49,113,166,.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, this.groundY + 11, 350, 34, 0, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 9; i++) {
        this.drawCloudShape(ctx, 90 + i * 98, this.groundY + 43 + Math.sin(this.elapsed * 1.2 + i) * 5, 0.82 + (i % 3) * 0.1, 0.9);
      }
      if (split > 0 || collapse > 0) {
        const fissureWidth = centerGap * 1.65;
        ctx.fillStyle = "rgba(17,43,75," + (0.62 + split * 0.28) + ")";
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - fissureWidth * 0.5, this.groundY - 26);
        ctx.lineTo(w * 0.5 + fissureWidth * 0.5, this.groundY - 26);
        ctx.lineTo(w * 0.5 + fissureWidth * 0.72, this.groundY + 58);
        ctx.lineTo(w * 0.5 - fissureWidth * 0.72, this.groundY + 58);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(207,248,255," + (0.25 + split * 0.65) + ")";
        ctx.lineWidth = 2 + split * 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, this.groundY - 24);
        ctx.lineTo(w * 0.5 - 13, this.groundY - 5);
        ctx.lineTo(w * 0.5 + 10, this.groundY + 12);
        ctx.lineTo(w * 0.5 - 7, this.groundY + 30);
        ctx.lineTo(w * 0.5 + 4, this.groundY + 48);
        ctx.stroke();
      }

      if (this.phase === "cutscene" && split > 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(33,72,120," + (0.2 + split * 0.65) + ")";
        ctx.lineWidth = 2 + split * 5;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, this.groundY - 12);
        ctx.lineTo(w * 0.5 - 34, this.groundY + 2);
        ctx.lineTo(w * 0.5 + 18, this.groundY + 12);
        ctx.lineTo(w * 0.5 - 16, this.groundY + 24);
        ctx.lineTo(w * 0.5 + 8, this.groundY + 43);
        ctx.stroke();
        ctx.strokeStyle = "rgba(222,250,255," + (split * 0.8) + ")";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      if (this.flood > 0) {
        const waterY = this.groundY + 72;
        ctx.save();
        ctx.globalAlpha = this.flood * 0.85;
        const water = ctx.createLinearGradient(0, waterY, 0, h);
        water.addColorStop(0, "rgba(100,224,255,.92)");
        water.addColorStop(1, "rgba(24,104,194,.15)");
        ctx.fillStyle = water;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - 26, waterY);
        ctx.bezierCurveTo(w * 0.5 - 150, waterY + 38, w * 0.5 - 165, h - 48, w * 0.5 - 265, h);
        ctx.lineTo(w * 0.5 + 250, h);
        ctx.bezierCurveTo(w * 0.5 + 160, h - 50, w * 0.5 + 145, waterY + 42, w * 0.5 + 26, waterY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(224,250,255,.85)";
        ctx.lineWidth = 3;
        for (let i = 0; i < 9; i++) {
          const x = w * 0.5 - 205 + i * 51 + Math.sin(this.elapsed * 4 + i) * 12;
          ctx.beginPath();
          ctx.moveTo(x, waterY + 18);
          ctx.bezierCurveTo(x - 14, waterY + 80, x + 18, waterY + 105, x + Math.sin(this.elapsed * 5 + i) * 13, h);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawWind(ctx, w) {
      ctx.save();
      for (const streak of this.wind) {
        ctx.strokeStyle = "rgba(238,250,255," + streak.alpha + ")";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(streak.x, streak.y);
        ctx.lineTo(streak.x + streak.length, streak.y - 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawFighter(ctx, actor, type, facing, alpha = 1) {
      if (!actor) return;
      const x = actor.x;
      const foot = actor.y;
      const air = Math.max(0, this.groundY - foot);
      const bodyY = foot - 62;
      const idle = Math.sin(this.elapsed * 7 + x * 0.02) * 2.0;
      const isPlayer = type === "arsyad";
      const isBoss = type === "fikrul";
      const isAan = type === "aan";
      const blocking = !!actor.blocking || (isBoss && actor.phase === "block");
      const attack = actor.attack;
      const telegraph = isBoss && actor.phase === "telegraph";
      const rage = isBoss && actor.rage;
      const hurt = actor.hurtFlash > 0;
      const body = isPlayer ? "#252e3e" : isAan ? "#276b7c" : "#16724f";
      const trim = isPlayer ? "#e3b84b" : isAan ? "#9b643d" : "#b5f6e0";
      const skin = "#e9b991";
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, bodyY);
      ctx.scale(facing || 1, 1);
      const bob = idle + (blocking ? -4 : 0) + (telegraph ? -7 : 0) + (rage ? Math.sin(this.elapsed * 18) * 4 : 0);
      ctx.fillStyle = "rgba(19,52,78,.22)";
      ctx.beginPath();
      ctx.ellipse(0, 66 + air, 33 + air * 0.04, 8, 0, 0, TAU);
      ctx.fill();

      // Legs.
      ctx.strokeStyle = body;
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-8, 42 + bob);
      ctx.lineTo(-13 + (attack?.type === "kick" ? -10 : 0), 62 + bob + air * 0.02);
      ctx.moveTo(8, 42 + bob);
      ctx.lineTo(13 + (attack?.type === "kick" ? 23 : 0), 61 + bob);
      ctx.stroke();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-17, 63 + bob);
      ctx.lineTo(-3, 63 + bob);
      ctx.moveTo(7, 63 + bob);
      ctx.lineTo(22 + (attack?.type === "kick" ? 15 : 0), 63 + bob);
      ctx.stroke();

      // Gi / torso.
      ctx.fillStyle = hurt ? "#fff" : body;
      ctx.beginPath();
      ctx.moveTo(-17, 5 + bob);
      ctx.lineTo(17, 5 + bob);
      ctx.lineTo(23, 43 + bob);
      ctx.lineTo(-22, 43 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 8 + bob);
      ctx.lineTo(-5, 31 + bob);
      ctx.lineTo(11, 33 + bob);
      ctx.stroke();
      ctx.fillStyle = trim;
      ctx.fillRect(-21, 32 + bob, 43, 6);
      ctx.fillRect(-7, 36 + bob, 9, 16);

      // Arms and attack pose.
      ctx.strokeStyle = hurt ? "#fff" : skin;
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      const attackActive = attack && attack.elapsed >= attack.startup && attack.elapsed <= attack.startup + attack.active;
      const armX = blocking ? 14 : attackActive ? (attack.type === "special" ? 40 : 32) : telegraph ? 24 : 14;
      const armY = blocking ? 7 : attackActive ? 17 : telegraph ? -1 : 22;
      ctx.beginPath();
      ctx.moveTo(14, 13 + bob);
      ctx.lineTo(armX + (attackActive ? 13 : 0), armY + bob);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-13, 14 + bob);
      ctx.lineTo(blocking ? 3 : -24, blocking ? -2 + bob : 27 + bob);
      ctx.stroke();
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(armX + (attackActive ? 13 : 0), armY + bob, 7, 0, TAU); ctx.fill();

      // Head and headband/ikat.
      ctx.fillStyle = hurt ? "#fff" : skin;
      ctx.beginPath(); ctx.arc(0, -10 + bob, 16, 0, TAU); ctx.fill();
      ctx.fillStyle = isPlayer ? "#2367cb" : isAan ? "#8b603b" : "#0d493b";
      ctx.beginPath();
      ctx.moveTo(-16, -13 + bob);
      ctx.quadraticCurveTo(0, -29 + bob, 16, -12 + bob);
      ctx.lineTo(14, -3 + bob);
      ctx.quadraticCurveTo(0, -14 + bob, -14, -2 + bob);
      ctx.closePath(); ctx.fill();
      if (isPlayer) {
        ctx.strokeStyle = "#e9d57a"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-13, -8 + bob); ctx.lineTo(13, -8 + bob); ctx.stroke();
        ctx.strokeStyle = "#2367cb"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(14, -8 + bob); ctx.lineTo(26, -2 + bob); ctx.stroke();
      } else if (isBoss) {
        ctx.fillStyle = "#fff0cc";
        ctx.fillRect(-8, -27 + bob, 16, 4);
      } else if (isAan) {
        ctx.strokeStyle = "#d7a65b"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, -14 + bob, 14, Math.PI, TAU); ctx.stroke();
      }
      ctx.fillStyle = "#1d2735";
      ctx.beginPath(); ctx.arc(5, -10 + bob, 2.1, 0, TAU); ctx.fill();
      if (isBoss && rage) {
        ctx.shadowColor = "#ff6b49";
        ctx.shadowBlur = 24;
        ctx.strokeStyle = "rgba(255,121,84,.75)";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(0, 17 + bob, 34, 58, 0, 0, TAU); ctx.stroke();
      }
      if (telegraph) {
        ctx.shadowColor = "#fff38b";
        ctx.shadowBlur = 20;
        ctx.strokeStyle = "rgba(255,233,119,.9)";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 14 + bob, 42 + Math.sin(this.elapsed * 30) * 4, -0.85, 0.85); ctx.stroke();
      }
      if (blocking) {
        ctx.strokeStyle = "rgba(112,239,255,.9)";
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(10, 14 + bob, 39, -1.1, 1.1); ctx.stroke();
      }
      if (attackActive) {
        ctx.strokeStyle = attack.type === "special" ? "#89f6ff" : "#fff2a8";
        ctx.lineWidth = attack.type === "special" ? 6 : 3;
        ctx.globalAlpha = alpha * 0.75;
        ctx.beginPath();
        ctx.arc(38, 17, attack.type === "special" ? 50 : 30, -0.7, 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawHUD(ctx, w, h) {
      this.drawHealthBar(ctx, 44, 29, 348, 22, this.player.hp, this.player.maxHp, "#ff5e6d", "ARSYAD");
      this.drawHealthBar(ctx, w - 392, 29, 348, 22, this.fikrul.hp, this.fikrul.maxHp, "#37d89a", "FIKRUL · JUDAN TANAH TASIK");
      ctx.fillStyle = "rgba(7,17,34,.72)";
      this.roundRect(ctx, w * 0.5 - 76, 22, 152, 42, 8); ctx.fill();
      ctx.strokeStyle = "rgba(255,228,160,.78)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = "#ffe8a0"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("AWAN DOJO", w * 0.5, 39);
      ctx.fillStyle = "#d8efff"; ctx.font = "700 10px sans-serif";
      ctx.fillText("DUEL 01", w * 0.5, 53);

      ctx.fillStyle = "rgba(8,21,39,.82)";
      this.roundRect(ctx, 44, 66, 250, 16, 5); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1; ctx.stroke();
      const meterWidth = 244 * this.specialMeter / 100;
      const meter = ctx.createLinearGradient(46, 66, 290, 66);
      meter.addColorStop(0, "#38d7ff"); meter.addColorStop(1, "#ffe27b");
      ctx.fillStyle = meter;
      this.roundRect(ctx, 47, 69, meterWidth, 10, 4); ctx.fill();
      ctx.textAlign = "left"; ctx.fillStyle = "#eaf9ff";
      ctx.font = "800 10px sans-serif";
      ctx.fillText("JURUS SPESIAL  " + Math.floor(this.specialMeter) + "%", 44, 99);
      if (this.specialMeter >= 100) {
        ctx.textAlign = "right"; ctx.fillStyle = "#fff1a6";
        ctx.fillText("L + C / ✦ SIAP!", 294, 99);
      }

      if (this.combo >= 2 && this.comboTimer > 0) {
        ctx.textAlign = "center"; ctx.font = "900 26px sans-serif";
        ctx.fillStyle = "#fff2a0"; ctx.shadowColor = "#fb9a42"; ctx.shadowBlur = 14;
        ctx.fillText(this.combo + " HIT COMBO!", w * 0.5, 124);
        ctx.shadowBlur = 0;
      }
      ctx.textAlign = "center"; ctx.font = "700 11px sans-serif";
      ctx.fillStyle = "rgba(15,43,70,.82)";
      ctx.fillText("TAHAN POSISI FIKRUL · BACA ANCAMAN · BALAS SAAT IA TERBUKA", w * 0.5, h - 20);
    }

    drawHealthBar(ctx, x, y, width, height, hp, maxHp, color, label) {
      ctx.save();
      ctx.fillStyle = "rgba(8,16,28,.88)";
      this.roundRect(ctx, x, y, width, height, 4); ctx.fill();
      ctx.strokeStyle = "#fff2c8"; ctx.lineWidth = 2; ctx.stroke();
      const ratio = clamp(hp / maxHp, 0, 1);
      ctx.fillStyle = "#25384a";
      this.roundRect(ctx, x + 4, y + 4, width - 8, height - 8, 2); ctx.fill();
      const grad = ctx.createLinearGradient(x, y, x + width, y);
      grad.addColorStop(0, color); grad.addColorStop(1, "#fff0a8");
      ctx.fillStyle = grad;
      this.roundRect(ctx, x + 4, y + 4, Math.max(0, (width - 8) * ratio), height - 8, 2); ctx.fill();
      ctx.fillStyle = "#07172a";
      ctx.font = "900 11px sans-serif"; ctx.textAlign = "left";
      ctx.fillText(label, x + 9, y - 7);
      ctx.textAlign = "right"; ctx.fillText(Math.ceil(hp) + " / " + maxHp, x + width - 4, y - 7);
      ctx.restore();
    }

    drawCinematicFx(ctx, w, h) {
      const t = this.cinematicElapsed;
      if (t < 0.78) {
        const radius = 40 + easeOut(t / 0.78) * 460;
        ctx.save();
        ctx.strokeStyle = "rgba(255,246,185," + (1 - t / 0.78) + ")";
        ctx.lineWidth = 5 * (1 - t / 0.78) + 1;
        ctx.beginPath(); ctx.ellipse((this.player.x + this.fikrul.x) * 0.5, this.groundY - 55, radius, radius * 0.24, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      if (t > 2.45 && t < 5.2) {
        const flash = Math.random() < 0.08 ? 0.25 : 0;
        if (flash) { ctx.fillStyle = "rgba(220,249,255," + flash + ")"; ctx.fillRect(0, 0, w, h); }
        ctx.strokeStyle = "rgba(210,247,255,.9)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(570, 35);
        ctx.lineTo(548, 106);
        ctx.lineTo(583, 144);
        ctx.lineTo(542, 212);
        ctx.stroke();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = "rgba(112,214,255,.9)";
        ctx.stroke();
      }
      if (this.platformCollapse > 0) {
        ctx.fillStyle = "rgba(7,15,34," + clamp(this.platformCollapse * 0.74, 0, 0.74) + ")";
        ctx.fillRect(0, this.groundY + 58, w, h - this.groundY - 58);
        for (let i = 0; i < 12; i++) {
          const x = (i * 89 + Math.sin(t * 3 + i) * 9) % w;
          const y = this.groundY + 35 + this.platformCollapse * (40 + (i % 4) * 28);
          ctx.fillStyle = "rgba(234,248,255," + (0.65 - this.platformCollapse * 0.35) + ")";
          ctx.beginPath(); ctx.ellipse(x, y, 13 + (i % 3) * 7, 5, 0, 0, TAU); ctx.fill();
        }
      }
    }

    drawParticles(ctx) {
      ctx.save();
      for (const p of this.particles) {
        const alpha = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = alpha;
        if (p.kind === "shockwave") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 5 * alpha + 1;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, p.radius, p.radius * 0.24, 0, 0, TAU); ctx.stroke();
        } else if (p.kind === "lightning") {
          ctx.strokeStyle = p.color; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(p.x, p.y);
          for (const point of p.points) ctx.lineTo(p.x + point.x, point.y + 30);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    roundRect(ctx, x, y, width, height, radius) {
      const r = Math.min(radius, Math.abs(width) * 0.5, Math.abs(height) * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    dispose() {
      const auditSnapshot = this.sceneAudit ? { ...this.sceneAudit } : this.guard.audit(this.model, []);
      if (window.ArsyadAanJawaAudit === this.auditFn) window.ArsyadAanJawaAudit = () => auditSnapshot;
      if (window.ArsyadBab2Audit === this.auditFn) window.ArsyadBab2Audit = null;
      this.touchButtons.clear();
      this.touchMoveTap = 0;
      this.touchBlock = false;
      this.cutscene?.dispose();
      if (this.audioStarted) this.audio?.stopTrack(0.16);
      window.ArsyadBab2Audit = null;
      super.dispose();
    }
  }

  window.Stage0 = window.Stage0 || {};
  window.Stage0.Bab2Scene = Bab2Scene;
})();