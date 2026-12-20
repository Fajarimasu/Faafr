/* BAB_4 — Anime Ciburial first-person exploration and Revi action duel.
   Lightweight ray-cast 3D renderer, collision-safe walkable world, touch look + joystick. */
(() => {
  "use strict";
  const NS = window.Stage0 = window.Stage0 || {};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  const FOV = 1.08;
  const MAP = [
    "111111111111111111",
    "100000000000000001",
    "100222000000222001",
    "100222000000222001",
    "100000000000000001",
    "100011100011100001",
    "100011100011100001",
    "100000000000000001",
    "100022000000220001",
    "100022000000220001",
    "100000000000000001",
    "100011000001100001",
    "100011000001100001",
    "100000000000000001",
    "100000000000000001",
    "100222000000222001",
    "100000000000000001",
    "111111111111111111"
  ];
  const MAP_H = MAP.length, MAP_W = MAP[0].length;
  const WALL_PALETTE = {
    "1": ["#4a765d", "#365b4c", "#274638"],
    "2": ["#ba83b5", "#986a9c", "#76517e"],
    "3": ["#d7ad80", "#ba8b61", "#87634e"]
  };

  class Bab4Scene extends NS.BaseScene {
    constructor(context = {}) {
      super(context);
      this.manager = context.manager || null;
      this.width = 960; this.height = 560;
      this.phase = "explore";
      this.elapsed = 0;
      this.worldTime = 0;
      this.player = this.resolvePlayer(context);
      this.aan = this.resolveAan(context);
      this.guardAudit = new NS.AanJawaSingleton();
      this.model = {
        hasJoinedAanJawa: true, aan_ally: true,
        aanJawaInstance: this.aan, entities: [], mount_mode: "NONE", aanJawaMesh: null
      };
      this.player.hp = 100;
      this.player.maxHp = 100;
      this.player.id = "arsyad-player";
      this.player.kind = "player";
      this.camera = { x: 9.5, z: 15.2, yaw: 0, pitch: 0, height: 0.62, fov: FOV };
      this.velocity = { x: 0, z: 0 };
      this.moveSpeed = 3.15;
      this.lookSensitivity = 0.0027;
      this.mobileAxis = { x: 0, y: 0 };
      this.moveAxes = { strafe: 0, walk: 0, turn: 0 };
      this.touchGuard = false;
      this.guardHeld = false;
      this.wasGuardHeld = false;
      this.mouseLook = false;
      this.mousePointerId = null;
      this.joystickPointerId = null;
      this.joystickCenter = { x: 0, y: 0 };
      this.lookPointerId = null;
      this.lastLookX = 0;
      this.lastLookY = 0;
      this.joystickElement = null;
      this.joystickThumb = null;
      this.mobileControls = null;
      this.worldPetals = [];
      this.floatingDust = [];
      this.rayDepth = new Float32Array(960);
      this.rayHits = [];
      this.focalLength = 740;
      this.horizon = 252;
      this.boss = {
        x: 9.5, z: 5.55, hp: 150, maxHp: 150,
        phase: "idle", telegraph: 0, cooldown: 1.15, stagger: 0,
        attackStyle: "slash", facing: Math.PI, aura: true,
        seated: false, defeated: false
      };
      this.playerHp = 100;
      this.combo = 0; this.comboTimer = 0;
      this.attackCooldown = 0; this.attackAnim = 0; this.attackSwing = 0;
      this.dodgeTimer = 0; this.dodgeCooldown = 0; this.dodgeDir = { x: 0, z: 0 };
      this.parryFlash = 0; this.slashFlash = 0; this.slashStyle = "cross-slash"; this.hitFlash = 0; this.shake = 0; this.hitstop = 0;
      this.damageFlash = 0; this.lastBossDistance = 99;
      this.transitionStarted = false;
      this.cutscene = null;
      this.audio = window.ArsyadAudio || null;
      this.audioStarted = false;
      this.gameFeel = window.ArsyadGameFeel || new NS.GameFeel();
      this.gate = { x: 9.5, z: 2.55, glow: 0 };
      this.fx = { aura: 1, white: 0, speed: 0, cracks: 0, gate: 0, suction: 0, black: 0 };
      this.bossAnnounced = false;
      this.playerDefeated = false;
      this.sceneAudit = null;
      this.auditFn = null;
      this.lastFrameQueue = [];
      this.createWorldParticles();
    }

    resolvePlayer(context) {
      const handoff = context.chapterHandoff || {};
      return handoff.player || handoff.party?.find(actor => actor?.kind === "player") ||
        { id: "arsyad-player", kind: "player", x: 0, y: 0, z: 0 };
    }

    resolveAan(context) {
      const handoff = context.chapterHandoff || {};
      return context.aanJawaInstance || handoff.companion ||
        handoff.party?.find(actor => actor?.kind === "aan_jawa") ||
        { id: "aan-jawa-companion", actorId: "aan-jawa-companion", kind: "aan_jawa", ally: true };
    }

    init() {
      this.createControls();
      this.createCutscene();
      this.gameFeel.clear();
      this.audio?.setUnderwater?.(false, 0.08);
      this.audio?.playTrack("bgm_ciburial_explore");
      this.audioStarted = true;
      window.ArsyadControlManager?.registerGenre?.("ciburial-first-person", ["move", "look", "punch", "guard", "dodge"]);
      this.syncHandoff();
      this.bindLookControls();
      this.placeMobileControls();
      this.scope.listen(window, "resize", () => this.placeMobileControls());
      this.auditFn = () => this.sceneAudit || this.guardAudit.audit(this.model, []);
      window.ArsyadAanJawaAudit = this.auditFn;
      window.ArsyadBab4Audit = this.auditFn;
      this.scope.listen(document, "pointerlockchange", () => {
        this.mouseLook = document.pointerLockElement === this.canvas;
      });
    }

    syncHandoff() {
      this.model.aanJawaInstance = this.aan;
      this.model.hasJoinedAanJawa = true;
      this.guardAudit.ensure(this.model, { x: this.aan.x || 0, y: 0, z: this.aan.z || 0 });
      this.chapterHandoff = {
        from: "BAB_3", to: "BAB_4",
        player: this.player, companion: this.aan,
        party: [this.player, this.aan],
        nazwaDefeated: true, reachedCiburial: true
      };
      this.sceneAudit = this.guardAudit.audit(this.model, [
        [this.camera.x, { kind: "player" }],
        [this.camera.x - 0.5, this.aan]
      ]);
    }

    createWorldParticles() {
      this.worldPetals = [];
      for (let i = 0; i < 64; i++) {
        this.worldPetals.push({
          x: rand(3.2, 15), z: rand(2.2, 16.5), y: rand(0.5, 2.9),
          phase: rand(0, TAU), speed: rand(0.12, 0.42), size: rand(0.035, 0.09)
        });
      }
      for (let i = 0; i < 28; i++) {
        this.floatingDust.push({
          x: rand(2.4, 16), z: rand(2, 16), y: rand(0.4, 2.4),
          phase: rand(0, TAU), speed: rand(0.1, 0.3)
        });
      }
    }

    createControls() {
      const root = document.createElement("div");
      root.className = "bab4-ui";
      root.setAttribute("aria-label", "Kontrol first-person Ciburial");
      const hint = document.createElement("div");
      hint.className = "bab4-hint";
      hint.textContent = "WASD bergerak · Mouse / ← → melihat · J / klik pukul · G tangkis · Q/E samping · R mundur";
      root.appendChild(hint);

      const joystick = document.createElement("div");
      joystick.className = "bab4-joystick";
      joystick.setAttribute("aria-label", "Joystick gerak");
      const thumb = document.createElement("div");
      thumb.className = "bab4-joystick-thumb";
      joystick.appendChild(thumb);
      root.appendChild(joystick);
      this.scope.listen(joystick, "pointerdown", event => {
        event.preventDefault();
        this.audio?.unlock?.();
        this.joystickPointerId = event.pointerId;
        const rect = joystick.getBoundingClientRect();
        this.joystickCenter.x = rect.left + rect.width / 2;
        this.joystickCenter.y = rect.top + rect.height / 2;
        joystick.setPointerCapture?.(event.pointerId);
        this.updateJoystick(event.clientX, event.clientY);
      });
      this.scope.listen(joystick, "pointermove", event => {
        if (this.joystickPointerId === event.pointerId) this.updateJoystick(event.clientX, event.clientY);
      });
      const releaseStick = event => {
        if (this.joystickPointerId !== null && (event.pointerId === undefined || event.pointerId === this.joystickPointerId)) {
          this.joystickPointerId = null;
          this.mobileAxis.x = 0; this.mobileAxis.y = 0;
          thumb.style.transform = "translate(0px,0px)";
        }
      };
      this.scope.listen(joystick, "pointerup", releaseStick);
      this.scope.listen(joystick, "pointercancel", releaseStick);
      this.scope.listen(joystick, "lostpointercapture", releaseStick);

      const actions = document.createElement("div");
      actions.className = "bab4-action-controls";
      const punch = document.createElement("button");
      punch.type = "button"; punch.className = "bab4-action bab4-punch"; punch.textContent = "👊 PUKUL";
      const guard = document.createElement("button");
      guard.type = "button"; guard.className = "bab4-action bab4-guard"; guard.textContent = "🛡 TANGKIS";
      const dodge = document.createElement("button");
      dodge.type = "button"; dodge.className = "bab4-action bab4-dodge"; dodge.textContent = "↙ DODGE";
      actions.appendChild(punch); actions.appendChild(guard); actions.appendChild(dodge); root.appendChild(actions);
      this.scope.listen(punch, "pointerdown", event => { event.preventDefault(); this.audio?.unlock?.(); this.performPunch(); });
      const guardDown = event => { event.preventDefault(); this.audio?.unlock?.(); this.setGuard(true); };
      const guardUp = () => this.setGuard(false);
      this.scope.listen(guard, "pointerdown", guardDown);
      this.scope.listen(guard, "pointerup", guardUp);
      this.scope.listen(guard, "pointercancel", guardUp);
      this.scope.listen(guard, "lostpointercapture", guardUp);
      this.scope.listen(window, "pointerup", guardUp);
      this.scope.listen(window, "pointercancel", guardUp);
      this.scope.listen(dodge, "pointerdown", event => {
        event.preventDefault();
        this.audio?.unlock?.();
        this.performDodge(0, 1);
      });
      const retry = document.createElement("div");
      retry.className = "bab4-retry-panel";
      retry.innerHTML = "<strong>REVI MENGUASAI ARENA</strong><span>Arsyad dan Aan perlu menyusun serangan lagi.</span>";
      const retryButton = document.createElement("button");
      retryButton.type = "button"; retryButton.className = "bab4-retry-button";
      retryButton.textContent = "ULANGI DUEL";
      retry.appendChild(retryButton); root.appendChild(retry);
      this.scope.listen(retryButton, "click", () => this.restart());
      this.retryPanel = retry;
      this.scope.add(() => root.remove());
      document.getElementById("game-wrapper")?.appendChild(root);
      this.mobileControls = root;
      this.joystickElement = joystick;
      this.joystickThumb = thumb;
      this.canvas = document.getElementById("gameCanvas");
    }

    bindLookControls() {
      const canvas = this.canvas || document.getElementById("gameCanvas");
      if (!canvas) return;
      this.scope.listen(canvas, "pointerdown", event => {
        this.audio?.unlock?.();
        if (event.button === 2) { this.setGuard(true); return; }
        if (event.button === 0 && event.pointerType !== "touch" && this.phase === "fight") this.performPunch();
        if (event.pointerType === "touch") {
          const rect = canvas.getBoundingClientRect();
          if (event.clientX < rect.left + rect.width * 0.42) return;
          this.lookPointerId = event.pointerId;
          this.lastLookX = event.clientX;
          this.lastLookY = event.clientY;
          return;
        }
        if (event.button === 0) {
          this.mousePointerId = event.pointerId;
          this.mouseLook = true;
          canvas.focus?.();
          if (canvas.requestPointerLock && window.matchMedia && window.matchMedia("(pointer:fine)").matches) {
            canvas.requestPointerLock();
          }
        }
      });
      this.scope.listen(canvas, "pointermove", event => {
        if (document.pointerLockElement === canvas && event.pointerType !== "touch") {
          this.rotateCamera(event.movementX || 0, event.movementY || 0);
        } else if (this.lookPointerId === event.pointerId) {
          const dx = event.clientX - this.lastLookX, dy = event.clientY - this.lastLookY;
          this.lastLookX = event.clientX; this.lastLookY = event.clientY;
          this.rotateCamera(dx, dy);
        } else if (this.mouseLook && this.mousePointerId === event.pointerId && event.buttons) {
          this.rotateCamera(event.movementX || 0, event.movementY || 0);
        }
      });
      const releaseLook = event => {
        if (event.button === 2) this.setGuard(false);
        if (this.lookPointerId !== null && (event.pointerId === undefined || event.pointerId === this.lookPointerId)) this.lookPointerId = null;
        if (this.mousePointerId !== null && (event.pointerId === undefined || event.pointerId === this.mousePointerId)) {
          this.mousePointerId = null;
          if (document.pointerLockElement !== canvas) this.mouseLook = false;
        }
      };
      this.scope.listen(canvas, "pointerup", releaseLook);
      this.scope.listen(canvas, "pointercancel", releaseLook);
      this.scope.listen(window, "pointerup", releaseLook);
      this.scope.listen(window, "pointercancel", releaseLook);
      this.scope.listen(canvas, "contextmenu", event => event.preventDefault());
    }

    updateJoystick(clientX, clientY) {
      const dx = clientX - this.joystickCenter.x, dy = clientY - this.joystickCenter.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const radius = 37, scale = Math.min(1, radius / length);
      const px = dx * scale, py = dy * scale;
      this.mobileAxis.x = clamp(px / radius, -1, 1);
      this.mobileAxis.y = clamp(py / radius, -1, 1);
      if (this.joystickThumb) this.joystickThumb.style.transform = "translate(" + px + "px," + py + "px)";
    }

    placeMobileControls() {
      if (!this.mobileControls || !this.canvas?.getBoundingClientRect) return;
      const rect = this.canvas.getBoundingClientRect();
      const bottom = Math.max(8, window.innerHeight - rect.bottom + 12);
      const left = Math.max(8, rect.left + 14);
      const right = Math.max(8, window.innerWidth - rect.right + 14);
      this.joystickElement.style.left = left + "px";
      this.joystickElement.style.bottom = bottom + "px";
      const actions = this.mobileControls.querySelector?.(".bab4-action-controls");
      if (actions) {
        actions.style.right = right + "px";
        actions.style.bottom = bottom + "px";
      }
      const hint = this.mobileControls.querySelector?.(".bab4-hint");
      if (hint) hint.style.top = Math.max(5, rect.top + 7) + "px";
    }

    rotateCamera(dx, dy = 0) {
      if (!Number.isFinite(dx)) return;
      this.camera.yaw += dx * this.lookSensitivity;
      this.camera.yaw = ((this.camera.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
      this.camera.pitch = clamp(this.camera.pitch + dy * 0.00115, -0.2, 0.2);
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

    canOccupy(x, z, radius = 0.22) {
      const points = [
        [x - radius, z - radius], [x + radius, z - radius],
        [x - radius, z + radius], [x + radius, z + radius]
      ];
      for (const point of points) {
        const cx = Math.floor(point[0]), cz = Math.floor(point[1]);
        if (cz < 0 || cz >= MAP_H || cx < 0 || cx >= MAP_W) return false;
        if (MAP[cz][cx] !== "0") return false;
      }
      return true;
    }

    moveWorld(dx, dz, radius = 0.22) {
      const nx = this.camera.x + dx;
      if (this.canOccupy(nx, this.camera.z, radius)) this.camera.x = nx;
      const nz = this.camera.z + dz;
      if (this.canOccupy(this.camera.x, nz, radius)) this.camera.z = nz;
    }

    isWalkKey(input, ...codes) {
      return input.isDown(...codes);
    }

    handleInput(input) {
      if (this.phase === "gameover") {
        if (input.consume("Enter", "Space")) this.restart();
        return;
      }
      if (this.phase === "cutscene" || this.phase === "defeated") return;
      const left = this.isWalkKey(input, "KeyA");
      const right = this.isWalkKey(input, "KeyD");
      const forward = this.isWalkKey(input, "KeyW", "ArrowUp");
      const back = this.isWalkKey(input, "KeyS", "ArrowDown");
      const strafe = (right ? 1 : 0) - (left ? 1 : 0) + this.mobileAxis.x;
      const walk = (forward ? 1 : 0) - (back ? 1 : 0) - this.mobileAxis.y;
      if (left || right || forward || back || Math.abs(this.mobileAxis.x) > 0.02 || Math.abs(this.mobileAxis.y) > 0.02) this.audio?.unlock?.();
      const yawLeft = this.isWalkKey(input, "ArrowLeft");
      const yawRight = this.isWalkKey(input, "ArrowRight");
      this.moveAxes = { strafe, walk, turn: (yawRight ? 1 : 0) - (yawLeft ? 1 : 0) };
      if (input.consume("KeyQ")) this.performDodge(-1, 0);
      if (input.consume("KeyE")) this.performDodge(1, 0);
      if (input.consume("KeyR")) this.performDodge(0, 1);
      if (input.consume("KeyJ", "KeyK", "KeyX", "Enter")) this.performPunch();
      if (input.consume("Space")) this.performPunch();
      const guardNow = this.isWalkKey(input, "KeyG", "ShiftLeft", "ShiftRight") || this.touchGuard;
      if (guardNow && !this.wasGuardHeld) this.onGuardPressed();
      this.guardHeld = guardNow;
      this.wasGuardHeld = guardNow;

    }

    onGuardPressed() {
      if (this.phase !== "fight") return;
      if (this.boss.phase === "telegraph" && this.boss.telegraph <= 0.34 && this.boss.telegraph >= 0.025) {
        this.parryFlash = 0.28;
        this.boss.hp = Math.max(0, this.boss.hp - 24);
        this.boss.phase = "stagger";
        this.boss.stagger = 0.72;
        this.boss.cooldown = 1.05;
        this.gameFeel.triggerHitstop(0.12);
        this.gameFeel.cameraShake(7, 0.2);
        this.gameFeel.burst(480, 246, 22, "#ffc6fb", 185);
        this.gameFeel.popup("PERFECT PARRY!", 480, 175, { color: "#ffe1ff", life: 0.9 });
        this.audio?.playSFX("revi_parry");
        if (this.boss.hp <= 0) this.beginDefeatCutscene();
      } else {
        this.audio?.playSFX("guard");
      }
    }

    setGuard(active) {
      const next = !!active;
      if (next && !this.touchGuard && !this.wasGuardHeld) this.onGuardPressed();
      this.touchGuard = next;
      this.guardHeld = next;
      this.wasGuardHeld = next;
    }

    performDodge(direction, back = 0) {
      if (this.phase !== "fight" || this.dodgeCooldown > 0) return;
      const fx = Math.sin(this.camera.yaw), fz = -Math.cos(this.camera.yaw);
      const rx = Math.cos(this.camera.yaw), rz = Math.sin(this.camera.yaw);
      const vx = rx * direction - fx * back, vz = rz * direction - fz * back;
      this.dodgeDir = { x: vx, z: vz };
      this.dodgeTimer = 0.28;
      this.dodgeCooldown = 0.95;
      this.gameFeel.cameraShake(2.2, 0.09);
      this.gameFeel.popup("DODGE!", 480, 330, { color: "#bdf8ff", life: 0.42 });
      this.audio?.playSFX("revi_dodge");
    }

    performPunch() {
      if (this.phase !== "fight" || this.attackCooldown > 0) return;
      this.attackCooldown = 0.29;
      this.attackAnim = 0.23;
      this.attackSwing = (this.combo % 2 === 0) ? -1 : 1;
      const distance = this.distanceTo(this.boss.x, this.boss.z);
      const angleToBoss = Math.atan2(this.boss.x - this.camera.x, -(this.boss.z - this.camera.z));
      const angleDiff = Math.atan2(Math.sin(angleToBoss - this.camera.yaw), Math.cos(angleToBoss - this.camera.yaw));
      if (distance <= 3.0 && Math.abs(angleDiff) <= 0.55 && this.boss.phase !== "stagger" && this.boss.phase !== "defeated") {
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
        this.comboTimer = 1.0;
        const damage = this.combo >= 3 ? 22 : 16;
        this.boss.hp = Math.max(0, this.boss.hp - damage);
        this.boss.phase = "stagger";
        this.boss.stagger = 0.26;
        this.boss.cooldown = Math.max(this.boss.cooldown, 0.58);
        this.gameFeel.triggerHitstop(0.075);
        this.gameFeel.cameraShake(5.4, 0.15);
        this.gameFeel.hitFlash(0.055);
        this.gameFeel.burst(480 + this.attackSwing * 38, 280, 16, "#ffd0ff", 170);
        this.gameFeel.popup(this.combo >= 3 ? "ANIME COMBO x" + this.combo : "HIT REVI! -" + damage,
          480, 204, { color: "#ffd5ff", life: 0.7 });
        this.audio?.playSFX("fist_hit");
        if (this.boss.hp <= 0) this.beginDefeatCutscene();
      } else {
        this.gameFeel.popup(distance > 3 ? "TERLALU JAUH!" : "ARAHKAN KE REVI!", 480, 352,
          { color: "#ffe4b6", life: 0.45 });
        this.audio?.playSFX("punch_whoosh");
      }
    }

    distanceTo(x, z) {
      return Math.hypot(x - this.camera.x, z - this.camera.z);
    }

    startBossFight() {
      if (this.phase !== "explore") return;
      this.phase = "fight";
      this.audio?.playTrack("bgm_revi_duel");
      this.boss.phase = "approach";
      this.boss.cooldown = 0.65;
      this.bossAnnounced = true;
      this.gameFeel.popup("BOSS ENCOUNTER · REVI", 480, 165, { color: "#ffcef5", life: 1.4 });
      this.audio?.playSFX("revi_entrance");
    }

    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(0.05, dt);
      this.elapsed += dt;
      this.worldTime += dt;
      const simDt = this.gameFeel.step(dt);
      this.updateWorld(dt);
      if (simDt > 0 && this.phase !== "cutscene" && this.phase !== "gameover") this.updateMovement(simDt);
      if (this.phase === "fight" && simDt > 0) this.updateBoss(simDt);
      if (this.phase === "cutscene") this.cutscene?.update(dt);
      if (this.phase === "gameover") this.damageFlash = Math.max(0, this.damageFlash - dt);
      this.retryPanel?.classList.toggle("visible", this.phase === "gameover");
      // Combat timers and dodge displacement follow simulated time so a
      // hitstop actually freezes the complete combat state for its duration.
      this.attackCooldown = Math.max(0, this.attackCooldown - simDt);
      this.attackAnim = Math.max(0, this.attackAnim - simDt);
      this.dodgeTimer = Math.max(0, this.dodgeTimer - simDt);
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - simDt);
      this.parryFlash = Math.max(0, this.parryFlash - simDt);
      this.slashFlash = Math.max(0, this.slashFlash - simDt);
      this.hitFlash = Math.max(0, this.hitFlash - simDt);
      this.shake = Math.max(0, this.shake - simDt);
      this.comboTimer = Math.max(0, this.comboTimer - simDt);
      this.fx.white = Math.max(0, this.fx.white - dt * 1.7);
      this.fx.speed = Math.max(0, this.fx.speed - dt * 1.4);
      this.fx.gate = Math.max(0, this.fx.gate - dt * 0.18);
      if (this.phase === "explore" && this.distanceTo(this.gate.x, this.gate.z) < 7.2) this.startBossFight();
      if (simDt > 0 && this.dodgeTimer > 0) this.moveWorld(this.dodgeDir.x * 5.6 * simDt, this.dodgeDir.z * 5.6 * simDt);
      if (this.phase === "fight" && this.playerHp <= 0) this.phase = "gameover";
    }

    updateMovement(dt) {
      this.camera.yaw += this.moveAxes.turn * 1.8 * dt;
      this.camera.yaw = ((this.camera.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
      const strafe = this.moveAxes.strafe, walk = this.moveAxes.walk;
      if (Math.abs(strafe) > 0.02 || Math.abs(walk) > 0.02) {
        const magnitude = Math.max(1, Math.hypot(strafe, walk));
        const sx = strafe / magnitude, sy = walk / magnitude;
        const fx = Math.sin(this.camera.yaw), fz = -Math.cos(this.camera.yaw);
        const rx = Math.cos(this.camera.yaw), rz = Math.sin(this.camera.yaw);
        this.moveWorld((fx * sy + rx * sx) * this.moveSpeed * dt,
          (fz * sy + rz * sx) * this.moveSpeed * dt);
      }
      if (this.phase === "explore" && this.distanceTo(this.gate.x, this.gate.z) < 7.2) this.startBossFight();
    }

    updateWorld(dt) {
      this.gate.glow = 0.62 + Math.sin(this.worldTime * 1.7) * 0.18;
      for (const petal of this.worldPetals) {
        petal.phase += dt * petal.speed;
        petal.y += Math.sin(petal.phase * 1.8) * dt * 0.16;
        petal.x += Math.sin(petal.phase) * dt * 0.1;
        if (petal.y > 3.2) petal.y = 0.4;
        if (petal.x < 2.1 || petal.x > 15.8) petal.x = rand(3, 15);
      }
      for (const dust of this.floatingDust) dust.phase += dt * dust.speed;
    }

    updateBoss(dt) {
      const distance = this.distanceTo(this.boss.x, this.boss.z);
      this.lastBossDistance = distance;
      this.boss.facing = Math.atan2(this.camera.x - this.boss.x, -(this.camera.z - this.boss.z));
      if (this.boss.phase === "stagger") {
        this.boss.stagger -= dt;
        if (this.boss.stagger <= 0) this.boss.phase = "approach";
      }
      if (this.boss.phase === "approach" || this.boss.phase === "idle") {
        this.boss.cooldown -= dt;
        if (distance > 2.35) {
          const dx = (this.camera.x - this.boss.x) / Math.max(0.001, distance);
          const dz = (this.camera.z - this.boss.z) / Math.max(0.001, distance);
          const step = Math.min(distance - 2.2, 0.62 * dt);
          const nx = this.boss.x + dx * step, nz = this.boss.z + dz * step;
          if (this.canOccupy(nx, nz, 0.24)) { this.boss.x = nx; this.boss.z = nz; }
        }
        if (this.boss.cooldown <= 0 && distance <= 3.8) {
          this.boss.phase = "telegraph";
          this.boss.telegraph = 0.86;
          this.boss.attackStyle = Math.random() < 0.5 ? "cross-slash" : "vertical-slash";
          this.audio?.playSFX("sword_telegraph");
        }
      } else if (this.boss.phase === "telegraph") {
        this.boss.telegraph -= dt;
        if (this.boss.telegraph <= 0) {
          this.slashFlash = 0.28;
          this.slashStyle = this.boss.attackStyle;
          if (this.dodgeTimer > 0 || this.distanceTo(this.boss.x, this.boss.z) > 3.6) {
            this.gameFeel.popup("DODGE BERHASIL!", 480, 300, { color: "#b8f6ff" });
            this.audio?.playSFX("revi_dodge");
          } else if (this.guardHeld) {
            this.playerHp = Math.max(0, this.playerHp - 7);
            this.player.hp = this.playerHp;
            this.damageFlash = 0.18;
            this.gameFeel.popup("TANGKIS!", 480, 305, { color: "#d4f9ff" });
            this.audio?.playSFX("guard");
          } else {
            this.playerHp = Math.max(0, this.playerHp - 19);
            this.player.hp = this.playerHp;
            this.damageFlash = 0.24;
            this.gameFeel.cameraShake(8, 0.21);
            this.gameFeel.hitFlash(0.12);
            this.gameFeel.burst(480, 340, 13, "#ffb8e9", 120);
            this.gameFeel.popup("TERKENA TEBASAN!", 480, 310, { color: "#ffb4cf" });
            this.audio?.playSFX("revi_slash");
          }
          this.boss.phase = "approach";
          this.boss.cooldown = 1.35;
        }
      }
      if (this.playerHp <= 0) this.phase = "gameover";
    }

    castRay(angle) {
      const rayX = Math.sin(angle), rayZ = -Math.cos(angle);
      let mapX = Math.floor(this.camera.x), mapZ = Math.floor(this.camera.z);
      const deltaX = Math.abs(1 / (Math.abs(rayX) < 0.00001 ? 0.00001 : rayX));
      const deltaZ = Math.abs(1 / (Math.abs(rayZ) < 0.00001 ? 0.00001 : rayZ));
      const stepX = rayX < 0 ? -1 : 1, stepZ = rayZ < 0 ? -1 : 1;
      let sideX = rayX < 0 ? (this.camera.x - mapX) * deltaX : (mapX + 1 - this.camera.x) * deltaX;
      let sideZ = rayZ < 0 ? (this.camera.z - mapZ) * deltaZ : (mapZ + 1 - this.camera.z) * deltaZ;
      let side = 0, hit = "1", distance = 32;
      for (let i = 0; i < 48; i++) {
        if (sideX < sideZ) { sideX += deltaX; mapX += stepX; side = 0; }
        else { sideZ += deltaZ; mapZ += stepZ; side = 1; }
        if (mapX < 0 || mapX >= MAP_W || mapZ < 0 || mapZ >= MAP_H) { distance = 0.05; break; }
        const cell = MAP[mapZ][mapX];
        if (cell !== "0") {
          hit = cell;
          distance = side === 0 ? sideX - deltaX : sideZ - deltaZ;
          break;
        }
      }
      const corrected = Math.max(0.045, distance * Math.cos(angle - this.camera.yaw));
      let wallX = side === 0 ? this.camera.z + distance * rayZ : this.camera.x + distance * rayX;
      wallX -= Math.floor(wallX);
      return { distance: corrected, rawDistance: distance, side, hit, wallX };
    }

    projectWorld(x, z, objectHeight = 0) {
      const dx = x - this.camera.x, dz = z - this.camera.z;
      const fx = Math.sin(this.camera.yaw), fz = -Math.cos(this.camera.yaw);
      const rx = Math.cos(this.camera.yaw), rz = Math.sin(this.camera.yaw);
      const depth = dx * fx + dz * fz;
      const lateral = dx * rx + dz * rz;
      if (depth <= 0.08) return null;
      const sx = this.width * 0.5 + (lateral * this.focalLength) / depth;
      const sy = this.horizon - ((objectHeight - this.camera.height) * this.focalLength) / depth;
      return { x: sx, y: sy, depth, scale: this.focalLength / depth };
    }

    withDepthClip(ctx, depth, left, right, draw) {
      const start = Math.max(0, Math.floor(left / 2) * 2);
      const end = Math.min(this.width, Math.ceil(right / 2) * 2);
      if (end <= start) return;
      ctx.save();
      ctx.beginPath();
      let visible = false;
      for (let x = start; x < end; x += 2) {
        const column = clamp(Math.floor((x / this.width) * this.rayDepth.length), 0, this.rayDepth.length - 1);
        const wallDepth = this.rayDepth[column] || 32;
        if (depth <= wallDepth + 0.035) {
          ctx.rect(x, 0, 2, this.height);
          visible = true;
        }
      }
      if (visible) {
        ctx.clip();
        draw();
      }
      ctx.restore();
    }

    render(ctx) {
      if (!ctx) return;
      const w = ctx.canvas?.width || this.width, h = ctx.canvas?.height || this.height;
      this.width = w; this.height = h; this.focalLength = w * 0.79;
      this.horizon = h * (0.43 + this.camera.pitch);
      ctx.save();
      const shake = this.gameFeel.shakeOffset();
      const localShake = this.shake > 0 ? Math.sin(this.elapsed * 58) * this.shake * 8 : 0;
      ctx.translate(shake.x + localShake, shake.y + localShake * 0.4);
      if (this.phase === "cutscene") this.renderCutscene(ctx, w, h);
      else this.renderWorld(ctx, w, h);
      this.gameFeel.render2D(ctx);
      ctx.restore();
      this.lastFrameQueue = [
        { actorId: this.player.id, kind: "player", mode: "FIRST_PERSON" },
        { actorId: this.aan.actorId || this.aan.id, kind: "aan_jawa" }
      ];
      this.sceneAudit = this.guardAudit.audit(this.model, [
        [this.camera.x, { kind: "player" }], [this.camera.x - 0.5, this.aan]
      ]);
    }

    renderSkyAndFloor(ctx, w, h) {
      const sky = ctx.createLinearGradient(0, 0, 0, this.horizon + 40);
      sky.addColorStop(0, "#8dd8ff");
      sky.addColorStop(0.58, "#b9e7ff");
      sky.addColorStop(1, "#ffe1d6");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, this.horizon + 20);
      const ground = ctx.createLinearGradient(0, this.horizon, 0, h);
      ground.addColorStop(0, "#7eaf74");
      ground.addColorStop(0.42, "#47785a");
      ground.addColorStop(1, "#1d3c38");
      ctx.fillStyle = ground; ctx.fillRect(0, this.horizon, w, h - this.horizon);

      // Distant layered hills and stylized drifting clouds.
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = ["#9ac9a2", "#6aa68b", "#4d886e"][layer];
        ctx.beginPath(); ctx.moveTo(0, this.horizon + 12 + layer * 10);
        for (let x = 0; x <= w + 25; x += 25) {
          const y = this.horizon - 35 - layer * 12 +
            Math.sin(x * 0.012 + layer * 2.3) * (18 + layer * 6) +
            Math.sin(x * 0.031 + layer) * 8;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, this.horizon + 30); ctx.lineTo(0, this.horizon + 30); ctx.closePath(); ctx.fill();
      }
      for (let i = 0; i < 9; i++) {
        const x = (i * 137 + this.worldTime * (6 + i % 3) * 2) % (w + 160) - 80;
        const y = 38 + (i % 4) * 32;
        ctx.fillStyle = "rgba(255,255,255,.62)";
        ctx.beginPath(); ctx.ellipse(x, y, 42, 12, 0, 0, TAU);
        ctx.ellipse(x + 24, y - 5, 29, 16, 0, 0, TAU); ctx.fill();
      }
      // Perspective floor seams converge toward the view horizon.
      ctx.strokeStyle = "rgba(238,255,225,.11)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 12; i++) {
        const y = this.horizon + Math.pow(i / 12, 1.75) * (h - this.horizon);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      for (let i = -7; i <= 7; i++) {
        ctx.beginPath(); ctx.moveTo(w * 0.5, this.horizon);
        ctx.lineTo(w * 0.5 + i * (w / 7), h); ctx.stroke();
      }
    }

    renderWorld(ctx, w, h) {
      this.renderSkyAndFloor(ctx, w, h);
      this.castWalls(ctx, w, h);
      this.drawGateway(ctx, w, h, false);
      this.drawPetals(ctx, w, h);
      this.drawGateTrail(ctx, w, h);
      this.drawRevi(ctx, w, h);
      this.drawWorldHud(ctx, w, h);
      this.drawAimReticle(ctx, w, h);
      this.drawAanCompanion(ctx, w, h);
      this.drawFirstPersonHands(ctx, w, h);
      if (this.phase === "fight") this.drawBossTelegraph(ctx, w, h);
      if (this.phase === "gameover") this.drawGameOver(ctx, w, h);
      if (this.damageFlash > 0) {
        ctx.fillStyle = "rgba(255,75,133," + (this.damageFlash * 0.35) + ")";
        ctx.fillRect(0, 0, w, h);
      }
    }

    castWalls(ctx, w, h) {
      const strips = 2;
      for (let x = 0; x < w; x += strips) {
        const normalized = (x / w) - 0.5;
        const ray = this.camera.yaw + normalized * this.camera.fov;
        const hit = this.castRay(ray);
        const column = Math.min(this.rayDepth.length - 1, Math.floor((x / w) * this.rayDepth.length));
        this.rayDepth[column] = hit.distance;
        const wallHeight = Math.min(h * 2, (this.focalLength * 0.92) / hit.distance);
        const top = this.horizon - wallHeight * 0.55;
        const base = this.horizon + wallHeight * 0.45;
        const colors = WALL_PALETTE[hit.hit] || WALL_PALETTE["1"];
        const shade = clamp(1.08 - hit.distance * 0.055 - hit.side * 0.16, 0.18, 1);
        const band = Math.floor(hit.wallX * 7);
        const pulse = (band % 2 === 0) ? 1 : 0.88;
        const tint = shade * pulse;
        ctx.fillStyle = colors[band % 3];
        ctx.globalAlpha = 1;
        ctx.fillRect(x, top, strips + 1, base - top);
        ctx.fillStyle = "rgba(8,25,24," + (1 - tint) * 0.65 + ")";
        ctx.fillRect(x, top, strips + 1, base - top);
        if (hit.hit === "2" && wallHeight > 18) {
          ctx.fillStyle = "rgba(255,207,244," + (0.12 + tint * 0.1) + ")";
          ctx.fillRect(x, top + wallHeight * 0.16, strips + 1, Math.max(2, wallHeight * 0.1));
        }
      }
      ctx.globalAlpha = 1;
      // Atmospheric depth haze at the distant horizon.
      const haze = ctx.createLinearGradient(0, this.horizon - 35, 0, this.horizon + 80);
      haze.addColorStop(0, "rgba(220,248,255,0)");
      haze.addColorStop(0.7, "rgba(228,246,234,.17)");
      haze.addColorStop(1, "rgba(241,231,220,.22)");
      ctx.fillStyle = haze; ctx.fillRect(0, this.horizon - 35, w, 115);
    }

    drawGateway(ctx, w, h, shattered) {
      const p = this.projectWorld(this.gate.x, this.gate.z, 0);
      if (!p) return;
      const half = p.scale * 1.08, tall = p.scale * 2.35;
      if (half < 3 || p.x + half < 0 || p.x - half > w) return;
      this.withDepthClip(ctx, p.depth, p.x - half - 2, p.x + half + 2, () => {
      ctx.save();
      const glow = this.gate.glow + this.fx.gate;
      ctx.globalAlpha = clamp(1.05 - p.depth * 0.032, 0, 1);
      ctx.shadowColor = "#ff9ef2"; ctx.shadowBlur = 22 * glow;
      ctx.fillStyle = "rgba(247,170,239,.3)";
      ctx.fillRect(p.x - half * 0.82, p.y - tall, half * 1.64, tall);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#d9a3d7";
      ctx.fillRect(p.x - half, p.y - tall, half * 0.22, tall);
      ctx.fillRect(p.x + half * 0.78, p.y - tall, half * 0.22, tall);
      ctx.fillRect(p.x - half, p.y - tall, half * 2, tall * 0.14);
      ctx.strokeStyle = "#ffe2ff"; ctx.lineWidth = Math.max(2, p.scale * 0.045);
      ctx.beginPath(); ctx.moveTo(p.x - half * 0.85, p.y);
      ctx.lineTo(p.x - half * 0.85, p.y - tall * 0.85);
      ctx.quadraticCurveTo(p.x, p.y - tall * 1.22, p.x + half * 0.85, p.y - tall * 0.85);
      ctx.lineTo(p.x + half * 0.85, p.y); ctx.stroke();
      const portal = ctx.createLinearGradient(p.x - half, p.y - tall, p.x + half, p.y);
      portal.addColorStop(0, "rgba(255,183,245,.84)");
      portal.addColorStop(0.5, "rgba(142,193,255,.76)");
      portal.addColorStop(1, "rgba(255,240,200,.85)");
      ctx.fillStyle = portal;
      ctx.beginPath();
      ctx.moveTo(p.x - half * 0.68, p.y);
      ctx.lineTo(p.x - half * 0.68, p.y - tall * 0.75);
      ctx.quadraticCurveTo(p.x, p.y - tall * 1.1, p.x + half * 0.68, p.y - tall * 0.75);
      ctx.lineTo(p.x + half * 0.68, p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.65)";
      ctx.font = "900 " + clamp(p.scale * 0.12, 9, 17) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GERBANG DIMENSI", p.x, p.y + 19);
      ctx.restore();
      });
    }

    drawPetals(ctx, w, h) {
      ctx.save();
      for (const petal of this.worldPetals) {
        const p = this.projectWorld(petal.x, petal.z, petal.y);
        if (!p || p.depth > 12 || p.x < -12 || p.x > w + 12) continue;
        const radius = Math.max(1.2, petal.size * p.scale * 0.42);
        this.withDepthClip(ctx, p.depth, p.x - radius * 1.8, p.x + radius * 1.8, () => {
          ctx.globalAlpha = clamp(1 - p.depth / 14, 0.12, 0.85);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(petal.phase + this.elapsed * 1.7);
          ctx.fillStyle = "#ffb6d8";
          ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.6, radius, 0.4, 0, TAU); ctx.fill();
          ctx.restore();
        });
      }
      ctx.globalAlpha = 1; ctx.restore();
    }

    drawGateTrail(ctx, w, h) {
      ctx.save();
      for (const z of [13.8, 12.1, 10.4, 8.7, 7.0, 5.3, 3.6]) {
        const p = this.projectWorld(9.5 + Math.sin(z * 0.31) * 0.24, z, 0.05);
        if (!p || p.depth > 15 || p.x < 0 || p.x > w) continue;
        const radius = clamp(p.scale * 0.034, 2, 15);
        this.withDepthClip(ctx, p.depth, p.x - radius * 2, p.x + radius * 2, () => {
          ctx.globalAlpha = clamp(0.86 - p.depth * 0.045, 0.1, 0.8);
          ctx.fillStyle = "rgba(255,189,226,.72)";
          ctx.beginPath(); ctx.ellipse(p.x, p.y, radius * 1.8, radius * 0.55, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = "#ffe8f6";
          ctx.beginPath(); ctx.arc(p.x, p.y - radius, radius * 0.45, 0, TAU); ctx.fill();
        });
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    drawAimReticle(ctx, w, h) {
      const inRange = this.phase === "fight" && this.lastBossDistance <= 3.0;
      const color = inRange ? "#ffc6ec" : "rgba(242,255,248,.82)";
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.46, 7, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.5 - 15, h * 0.46); ctx.lineTo(w * 0.5 - 4, h * 0.46);
      ctx.moveTo(w * 0.5 + 4, h * 0.46); ctx.lineTo(w * 0.5 + 15, h * 0.46);
      ctx.moveTo(w * 0.5, h * 0.46 - 15); ctx.lineTo(w * 0.5, h * 0.46 - 4);
      ctx.moveTo(w * 0.5, h * 0.46 + 4); ctx.lineTo(w * 0.5, h * 0.46 + 15); ctx.stroke();
      ctx.restore();
    }

    drawRevi(ctx, w, h) {
      if (this.boss.phase === "defeated" && this.phase !== "cutscene") return;
      const p = this.projectWorld(this.boss.x, this.boss.z, 1.65);
      if (!p || p.depth > 15) return;
      const distance = this.distanceTo(this.boss.x, this.boss.z);
      const size = clamp(p.scale * 0.56, 10, h * 1.25);
      const bodyH = size * 1.9;
      const x = p.x, y = p.y;
      this.withDepthClip(ctx, p.depth, x - size * 0.95, x + size * 0.95, () => {
      ctx.save();
      ctx.globalAlpha = clamp(1.1 - p.depth * 0.025, 0, 1);
      ctx.translate(x, y);
      if (this.phase === "cutscene" && this.boss.seated) ctx.rotate(-0.18);
      ctx.fillStyle = "rgba(20,15,36,.28)";
      ctx.beginPath(); ctx.ellipse(0, bodyH * 0.42, size * 0.42, size * 0.12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#e84d9c";
      ctx.beginPath(); ctx.moveTo(-size * 0.36, -bodyH * 0.12);
      ctx.quadraticCurveTo(-size * 0.6, bodyH * 0.2, -size * 0.48, bodyH * 0.45);
      ctx.lineTo(size * 0.45, bodyH * 0.45);
      ctx.quadraticCurveTo(size * 0.62, bodyH * 0.04, size * 0.34, -bodyH * 0.12);
      ctx.closePath(); ctx.fill();
      if (this.boss.seated) {
        ctx.fillStyle = "#f7a0d0";
        ctx.beginPath();
        ctx.ellipse(-size * 0.24, bodyH * 0.28, size * 0.3, size * 0.105, -0.16, 0, TAU);
        ctx.ellipse(size * 0.25, bodyH * 0.28, size * 0.3, size * 0.105, 0.16, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = "#f5b2df"; ctx.lineWidth = Math.max(2, size * 0.045);
        ctx.beginPath(); ctx.moveTo(-size * 0.26, -bodyH * 0.05); ctx.lineTo(-size * 0.46, bodyH * 0.17);
        ctx.moveTo(size * 0.25, -bodyH * 0.04); ctx.lineTo(size * 0.48, bodyH * 0.16); ctx.stroke();
      }
      ctx.fillStyle = "#f2c0b9";
      ctx.beginPath(); ctx.ellipse(0, -bodyH * 0.35, size * 0.22, size * 0.23, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ff8bc9";
      ctx.beginPath(); ctx.moveTo(-size * 0.25, -bodyH * 0.35);
      ctx.quadraticCurveTo(-size * 0.38, -bodyH * 0.7, -size * 0.06, -bodyH * 0.73);
      ctx.quadraticCurveTo(size * 0.35, -bodyH * 0.8, size * 0.26, -bodyH * 0.27);
      ctx.lineTo(size * 0.13, -bodyH * 0.18);
      ctx.lineTo(size * 0.11, -bodyH * 0.53);
      ctx.lineTo(-size * 0.14, -bodyH * 0.27); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#fff0fb"; ctx.lineWidth = Math.max(2, size * 0.06);
      ctx.beginPath(); ctx.moveTo(-size * 0.11, -bodyH * 0.35); ctx.lineTo(-size * 0.04, -bodyH * 0.34);
      ctx.moveTo(size * 0.05, -bodyH * 0.35); ctx.lineTo(size * 0.12, -bodyH * 0.35); ctx.stroke();
      // Her signature pink sword is split into floating shards in the defeat cinematic.
      ctx.save(); ctx.translate(size * 0.32, -bodyH * 0.02);
      ctx.rotate(-0.48 + (this.boss.phase === "telegraph" ? -0.55 : 0));
      ctx.strokeStyle = "#5d335f"; ctx.lineWidth = Math.max(3, size * 0.09);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -size * 0.18); ctx.stroke();
      ctx.shadowColor = "#ff8ed8"; ctx.shadowBlur = 14;
      ctx.strokeStyle = "#fff0ff"; ctx.lineWidth = Math.max(2, size * 0.07);
      ctx.strokeStyle = "#f36bc1"; ctx.lineWidth = Math.max(4, size * 0.12);
      if (this.phase === "cutscene" && !this.boss.aura) {
        ctx.beginPath(); ctx.moveTo(0, -size * 0.2); ctx.lineTo(size * 0.12, -size * 0.55); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(size * 0.17, -size * 0.78); ctx.lineTo(size * 0.18, -size * 1.15); ctx.stroke();
        ctx.fillStyle = "#ffeaff";
        ctx.beginPath(); ctx.moveTo(size * 0.17, -size * 0.68); ctx.lineTo(size * 0.35, -size * 0.86);
        ctx.lineTo(size * 0.21, -size * 0.94); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(0, -size * 0.2); ctx.lineTo(size * 0.18, -size * 1.15); ctx.stroke();
      }
      ctx.restore();
      if (this.boss.aura && this.boss.phase !== "stagger") {
        ctx.strokeStyle = "rgba(255,146,220,.54)"; ctx.lineWidth = Math.max(2, size * 0.035);
        ctx.beginPath(); ctx.ellipse(0, -bodyH * 0.1, size * 0.64, bodyH * 0.53, 0, 0, TAU); ctx.stroke();
      }
      if (this.phase === "cutscene" && this.boss.seated) {
        ctx.fillStyle = "#f8d5ef"; ctx.font = "800 " + clamp(size * 0.15, 9, 15) + "px sans-serif";
        ctx.textAlign = "center"; ctx.fillText("REVI", 0, bodyH * 0.62);
      } else if (distance < 7.5) {
        ctx.fillStyle = "#fff5ff"; ctx.font = "900 " + clamp(size * 0.15, 9, 16) + "px sans-serif";
        ctx.textAlign = "center"; ctx.fillText("REVI", 0, -bodyH * 0.86);
      }
      ctx.restore();
      });
    }

    drawAanCompanion(ctx, w, h) {
      // A single persistent co-op companion is shown as a peripheral first-person ally portrait.
      const x = Math.max(70, w * 0.14), y = h - 82, s = clamp(h / 560, 0.62, 1);
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = "rgba(7,27,39,.45)"; ctx.beginPath(); ctx.ellipse(0, 8, 37, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#9b633c"; ctx.beginPath(); ctx.moveTo(-25, -12);
      ctx.quadraticCurveTo(-24, -61, 0, -66); ctx.quadraticCurveTo(26, -58, 26, -12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#d9a17c"; ctx.beginPath(); ctx.ellipse(0, -70, 16, 19, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#2e2525"; ctx.beginPath(); ctx.ellipse(0, -84, 19, 9, 0, Math.PI, TAU); ctx.fill();
      ctx.fillRect(-17, -86, 34, 6);
      ctx.strokeStyle = "#d6ae6c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-12, -84, 5, Math.PI, TAU); ctx.stroke();
      ctx.fillStyle = "#27232a"; ctx.beginPath(); ctx.arc(-5, -70, 1.8, 0, TAU); ctx.arc(5, -70, 1.8, 0, TAU); ctx.fill();
      const allyPunch = this.attackAnim > 0 ? (1 - this.attackAnim / 0.23) : 0;
      ctx.strokeStyle = "#9b633c"; ctx.lineWidth = 11; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(18, -43); ctx.lineTo(29 + allyPunch * 24, -33 - allyPunch * 12); ctx.stroke();
      ctx.fillStyle = "#d9a17c"; ctx.beginPath();
      ctx.ellipse(31 + allyPunch * 24, -33 - allyPunch * 12, 9, 8, -0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fff2da"; ctx.font = "800 9px sans-serif"; ctx.textAlign = "center"; ctx.fillText("AAN JAWA", 0, 24);
      ctx.restore();
    }

    drawFirstPersonHands(ctx, w, h) {
      const swing = this.attackAnim > 0 ? this.attackAnim / 0.23 : 0;
      const punchSide = this.attackSwing;
      ctx.save();
      if (this.guardHeld) {
        ctx.fillStyle = "#bd815e"; ctx.strokeStyle = "#342b36"; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(w * 0.36, h + 30); ctx.lineTo(w * 0.48, h * 0.72);
        ctx.lineTo(w * 0.57, h * 0.69); ctx.lineTo(w * 0.67, h + 20); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#dba07c"; ctx.beginPath(); ctx.arc(w * 0.49, h * 0.7, 24, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(w * 0.57, h * 0.7, 24, 0, TAU); ctx.fill();
      } else {
        this.drawFist(ctx, w * 0.29 - swing * 40, h * 0.9 - swing * 105, 0.95 + swing * 0.2, "#ca906c");
        this.drawFist(ctx, w * 0.72 + swing * 50, h * 0.92 - (punchSide > 0 ? swing * 118 : swing * 24), 1.03 + swing * 0.17, "#d49a78");
      }
      ctx.restore();
      if (this.dodgeTimer > 0) {
        ctx.fillStyle = "rgba(255,198,242,.12)"; ctx.fillRect(0, 0, w, h);
      }
    }

    drawFist(ctx, x, y, scale, skin) {
      ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
      ctx.fillStyle = "#2f4f70";
      ctx.beginPath(); ctx.moveTo(-38, 72); ctx.lineTo(-26, -5); ctx.lineTo(26, -5);
      ctx.lineTo(42, 72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.roundRect?.(-30, -34, 62, 57, 18);
      if (!ctx.roundRect) { ctx.rect(-30, -34, 62, 57); }
      ctx.fill();
      ctx.strokeStyle = "#98684e"; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(-24 + i * 15, -28); ctx.lineTo(-24 + i * 15, -11); ctx.stroke();
      }
      ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, 12, 21, 12, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    drawBossTelegraph(ctx, w, h) {
      if (this.boss.phase === "telegraph") {
        const imminent = this.boss.telegraph <= 0.34;
        ctx.save();
        ctx.fillStyle = imminent ? "rgba(255,85,190,.12)" : "rgba(255,149,214,.07)";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = imminent ? "#fff2ff" : "#ff91d3";
        ctx.lineWidth = imminent ? 7 : 4;
        ctx.shadowColor = "#ff5fc2"; ctx.shadowBlur = 15;
        ctx.beginPath();
        const cx = w * 0.5, cy = h * 0.46;
        ctx.moveTo(cx - 190, cy - 100); ctx.lineTo(cx + 190, cy + 90);
        ctx.moveTo(cx + 190, cy - 100); ctx.lineTo(cx - 190, cy + 90);
        ctx.stroke(); ctx.shadowBlur = 0;
        ctx.fillStyle = "#fff1fb"; ctx.font = "900 18px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(imminent ? "KILATAN! TANGKIS / DODGE SEKARANG!" : "REVI MENYIAPKAN TEBASAN...", cx, 92);
        ctx.restore();
      } else if (this.slashFlash > 0) {
        const power = clamp(this.slashFlash / 0.28, 0, 1);
        ctx.save();
        ctx.globalAlpha = power;
        ctx.strokeStyle = "#fff4ff"; ctx.lineWidth = 12;
        ctx.shadowColor = "#ff59c5"; ctx.shadowBlur = 24;
        ctx.beginPath();
        if (this.slashStyle === "cross-slash") {
          ctx.moveTo(w * 0.22, h * 0.24); ctx.quadraticCurveTo(w * 0.52, h * 0.44, w * 0.82, h * 0.75);
          ctx.moveTo(w * 0.78, h * 0.24); ctx.quadraticCurveTo(w * 0.48, h * 0.44, w * 0.18, h * 0.75);
        } else {
          ctx.moveTo(w * 0.64, h * 0.13); ctx.quadraticCurveTo(w * 0.48, h * 0.45, w * 0.36, h * 0.86);
        }
        ctx.stroke();
        ctx.strokeStyle = "#ff78d1"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(w * 0.15, h * 0.18); ctx.lineTo(w * 0.86, h * 0.84); ctx.stroke();
        ctx.restore();
      } else if (this.parryFlash > 0) {
        ctx.fillStyle = "rgba(238,249,255," + (this.parryFlash * 0.55) + ")";
        ctx.fillRect(0, 0, w, h);
      }
    }

    drawWorldHud(ctx, w, h) {
      ctx.save();
      ctx.fillStyle = "rgba(8,27,43,.56)";
      roundRect(ctx, 14, 12, 246, 55, 12); ctx.fill();
      ctx.fillStyle = "#f2fff2"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "left";
      ctx.fillText("DUNIA ANIME CIBURIAL", 26, 31);
      ctx.fillStyle = "rgba(240,255,240,.75)"; ctx.font = "700 10px sans-serif";
      ctx.fillText(this.phase === "explore" ? "Ikuti kelopak menuju gerbang dimensi" : "Duel jarak dekat · tangan kosong", 26, 49);

      const distance = this.distanceTo(this.gate.x, this.gate.z);
      if (this.phase === "explore") {
        ctx.textAlign = "center"; ctx.fillStyle = "rgba(9,35,52,.58)";
        roundRect(ctx, w * 0.5 - 102, 14, 204, 34, 11); ctx.fill();
        ctx.fillStyle = "#fff5f7"; ctx.font = "900 11px sans-serif";
        ctx.fillText("GERBANG · " + distance.toFixed(1) + " m", w * 0.5, 36);
      } else {
        ctx.textAlign = "right"; ctx.fillStyle = "rgba(9,24,44,.74)";
        roundRect(ctx, w - 283, 12, 269, 62, 12); ctx.fill();
        ctx.fillStyle = "#ffe1f5"; ctx.font = "900 13px sans-serif";
        ctx.fillText("BOSS · REVI", w - 26, 31);
        drawBar(ctx, w - 267, 42, 227, 11, this.boss.hp / this.boss.maxHp, "#f06eb7");
        ctx.fillStyle = "#fff7ff"; ctx.font = "800 10px sans-serif";
        ctx.fillText("HP " + this.boss.hp + " / " + this.boss.maxHp, w - 26, 66);
        ctx.textAlign = "left"; ctx.fillStyle = "rgba(9,24,44,.72)";
        roundRect(ctx, 14, 79, 178, 33, 10); ctx.fill();
        ctx.fillStyle = "#f4faff"; ctx.font = "800 11px sans-serif";
        ctx.fillText("JARAK " + this.lastBossDistance.toFixed(1) + " m", 27, 100);
        ctx.fillStyle = "rgba(9,24,44,.72)"; roundRect(ctx, w * 0.5 - 96, h - 46, 192, 28, 9); ctx.fill();
        ctx.textAlign = "center"; ctx.fillStyle = "#fff5fb"; ctx.font = "800 10px sans-serif";
        ctx.fillText("J / K PUKUL · G TANGKIS · Q / E / R DODGE", w * 0.5, h - 28);
      }
      if (this.playerHp < 100) {
        ctx.fillStyle = "rgba(9,24,44,.7)"; roundRect(ctx, 14, 75, 172, 29, 9); ctx.fill();
        ctx.fillStyle = "#d6fff2"; ctx.font = "800 10px sans-serif"; ctx.fillText("ARSYAD HP " + this.playerHp, 26, 94);
        drawBar(ctx, 26, 97, 148, 5, this.playerHp / 100, "#62e5cb");
      }
      ctx.restore();
    }

    drawGameOver(ctx, w, h) {
      ctx.fillStyle = "rgba(7,12,28,.66)"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#fff0fa"; ctx.font = "900 29px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("TERKENA TEBASAN REVI", w * 0.5, h * 0.42);
      ctx.font = "800 15px sans-serif"; ctx.fillText("Tekan ENTER untuk mencoba lagi", w * 0.5, h * 0.49);
    }

    renderCutscene(ctx, w, h) {
      const t = this.cutscene?.time || 0;
      this.renderSkyAndFloor(ctx, w, h);
      this.castWalls(ctx, w, h);
      this.drawGateway(ctx, w, h, this.fx.cracks > 0);
      if (t < 2.5) this.drawRevi(ctx, w, h);
      this.drawPetals(ctx, w, h);
      if (this.fx.cracks > 0) this.drawPolygonCracks(ctx, w, h, this.fx.cracks);
      this.drawAanCompanion(ctx, w, h);
      this.drawFirstPersonHands(ctx, w, h);
      if (this.fx.speed > 0) this.drawSpeedLines(ctx, w, h, this.fx.speed);
      if (this.fx.white > 0) {
        ctx.fillStyle = "rgba(255,255,255," + this.fx.white + ")";
        ctx.fillRect(0, 0, w, h);
      }
      if (this.fx.gate > 0) {
        const glow = clamp(this.fx.gate, 0, 1);
        const radial = ctx.createRadialGradient(w * 0.5, h * 0.48, 5, w * 0.5, h * 0.48, w * 0.82);
        radial.addColorStop(0, "rgba(255,255,255," + glow + ")");
        radial.addColorStop(0.35, "rgba(255,176,242," + (glow * 0.82) + ")");
        radial.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = radial; ctx.fillRect(0, 0, w, h);
      }
      if (this.fx.suction > 0) this.drawSuction(ctx, w, h, t);
      const fadeToBlack = Math.max(this.fx.black, clamp((t - 6.5) / 0.95, 0, 1));
      if (fadeToBlack > 0) {
        ctx.fillStyle = "rgba(0,0,0," + fadeToBlack + ")";
        ctx.fillRect(0, 0, w, h);
      }
    }

    drawSpeedLines(ctx, w, h, amount) {
      ctx.save(); ctx.strokeStyle = "rgba(255,255,255," + (0.5 * amount) + ")";
      ctx.lineWidth = 2;
      for (let i = 0; i < 44; i++) {
        const a = i / 44 * TAU, inner = 26 + (i % 4) * 13, outer = Math.min(w, h) * 0.84;
        const cx = w * 0.5, cy = h * 0.48;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer); ctx.stroke();
      }
      ctx.restore();
    }

    drawPolygonCracks(ctx, w, h, strength = 1) {
      ctx.save(); ctx.globalAlpha = clamp(strength, 0, 1);
      ctx.strokeStyle = "rgba(255,251,255,.95)"; ctx.lineWidth = 2.2;
      const origins = [[w * 0.5, h * 0.34], [w * 0.78, h * 0.18], [w * 0.18, h * 0.25]];
      for (let k = 0; k < origins.length; k++) {
        const ox = origins[k][0], oy = origins[k][1];
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * TAU + k * 0.24;
          const r1 = 22 + (i % 3) * 11, r2 = 110 + (i % 4) * 37;
          const mx = ox + Math.cos(angle + 0.12) * (r1 + r2) * 0.48;
          const my = oy + Math.sin(angle + 0.12) * (r1 + r2) * 0.48;
          const ex = ox + Math.cos(angle) * r2, ey = oy + Math.sin(angle) * r2;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(angle + 1.1) * 30, my + Math.sin(angle + 1.1) * 28); ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawSuction(ctx, w, h, t) {
      ctx.save(); ctx.translate(w * 0.5, h * 0.48);
      for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = "rgba(255,208,249," + (0.54 - i * 0.045) + ")";
        ctx.lineWidth = 3 + i * 0.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 50 + i * 44 + Math.sin(t * 3 + i) * 15, 26 + i * 24,
          t * (i % 2 ? -0.4 : 0.4), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    beginDefeatCutscene() {
      if (this.phase !== "fight") return;
      this.phase = "cutscene";
      this.guardHeld = false; this.touchGuard = false;
      this.boss.phase = "defeated";
      this.boss.aura = false;
      this.boss.seated = false;
      this.fx = { aura: 0, white: 0, speed: 0, cracks: 0, gate: 0, suction: 0, black: 0 };
      this.gameFeel.clear();
      this.audio?.playSFX("sword_break");
      this.cutscene?.play([
        { at: 0, slowMo: 0.24, subtitle: "PUKULAN TERAKHIR MEMECAHKAN AURA PEDANG REVI!", subtitleDuration: 1.45,
          run: () => { this.fx.aura = 0; this.fx.speed = 1; this.gameFeel.cameraShake(8, 0.35); } },
        { at: 0.55, slowMo: 1, subtitle: "KILATAN PUTIH MEMBUNGKUS ARENA!", subtitleDuration: 1.1,
          run: () => { this.fx.white = 0.88; this.audio?.playSFX("anime_flash"); this.fx.speed = 0.72; } },
        { at: 1.25, slowMo: 0.32, subtitle: "Kelopak pink berhamburan. Revi terduduk di depan gerbang...", subtitleDuration: 1.8,
          run: () => { this.boss.seated = true; this.fx.white = 0.12; this.fx.speed = 0; this.audio?.playSFX("petal_burst"); } },
        { at: 2.4, slowMo: 1, subtitle: "Setelah keluar gerbang, realitas 3D ini akan hancur.", subtitleDuration: 2.7,
          run: () => { this.fx.cracks = 1; this.shake = 0.5; this.audio?.playSFX("glass_crack"); } },
        { at: 4.15, subtitle: "GERBANG DIMENSI MELEDAK!", subtitleDuration: 1.1,
          run: () => { this.fx.gate = 0.92; this.audio?.playSFX("gate_blast"); this.gameFeel.cameraShake(11, 0.5); } },
        { at: 5.1, subtitle: "Arsyad dan Aan Jawa tersedot ke dalam cahaya...", subtitleDuration: 1.4,
          run: () => { this.fx.suction = 1; this.audio?.playSFX("portal_pull"); } },
        { at: 6.75, subtitle: "", subtitleDuration: 0.1,
          run: () => { this.fx.black = 0.22; } },
        { at: 7.45, subtitle: "", subtitleDuration: 0.1,
          run: () => { this.fx.black = 1; } }
      ]);
    }

    buildTransitionContext() {
      this.syncHandoff();
      return {
        hasJoinedAanJawa: true, aanJawaInstance: this.aan,
        chapterHandoff: this.chapterHandoff, party: this.chapterHandoff.party,
        previousChapter: "BAB_4", reviDefeated: true, ciburialRealityShattered: true
      };
    }

    finishChapter() {
      if (this.transitionStarted || !this.manager) return;
      this.transitionStarted = true;
      this.manager.transitionTo("BAB_5", { duration: 700, context: this.buildTransitionContext() });
    }

    restart() {
      if (this.transitionStarted || this.phase !== "gameover") return;
      this.manager?.transitionTo("BAB_4", { duration: 220, context: this.buildTransitionContext() });
    }

    dispose() {
      this.moveAxes = { strafe: 0, walk: 0, turn: 0 };
      const snapshot = this.sceneAudit ? { ...this.sceneAudit } : this.guardAudit.audit(this.model, []);
      if (window.ArsyadAanJawaAudit === this.auditFn) window.ArsyadAanJawaAudit = () => snapshot;
      if (window.ArsyadBab4Audit === this.auditFn) window.ArsyadBab4Audit = null;
      this.mobileAxis.x = 0; this.mobileAxis.y = 0;
      this.touchGuard = false; this.guardHeld = false;
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) document.exitPointerLock();
      this.audio?.setUnderwater?.(false, 0.08);
      if (this.audioStarted) this.audio?.stopTrack(0.16);
      this.cutscene?.dispose();
      window.ArsyadBab4Audit = null;
      super.dispose();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawBar(ctx, x, y, w, h, value, color) {
    ctx.fillStyle = "rgba(235,248,255,.18)"; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = color; roundRect(ctx, x, y, Math.max(3, w * clamp(value, 0, 1)), h, h / 2); ctx.fill();
  }

  window.Stage0 = window.Stage0 || {};
  window.Stage0.Bab4Scene = Bab4Scene;
})();