/* Real-time cinematic timeline, camera keyframes and subtitles. */
(() => {
  "use strict";
  const NS = window.Stage0 = window.Stage0 || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DEFAULT_CAMERA = () => ({ x: 0, y: 0, z: 0, zoom: 1, shake: 0 });

  class CutsceneEngine {
    constructor({ camera = null, subtitle = null, skipButton = null, onComplete = () => {} } = {}) {
      this.camera = camera;
      this.subtitle = subtitle;
      this.skipButton = skipButton;
      this.onComplete = onComplete;
      this.timeline = [];
      this.time = 0;
      this.duration = 0;
      this.playing = false;
      this.slowMo = 1;
      this.subtitleUntil = 0;
      this.cameraState = DEFAULT_CAMERA();
      this.skipHandler = () => this.finish();
      this.skipButton?.addEventListener("click", this.skipHandler);
    }

    play(events = []) {
      this.timeline = (Array.isArray(events) ? events : [])
        .filter(event => event && Number.isFinite(event.at))
        .slice()
        .sort((a, b) => a.at - b.at);
      this.duration = this.timeline.reduce((max, event) => {
        const hold = Math.max(
          Number.isFinite(event.duration) ? event.duration : 0,
          typeof event.subtitle === "string" && event.subtitle.length
            ? (Number.isFinite(event.subtitleDuration) ? event.subtitleDuration : 3)
            : 0
        );
        return Math.max(max, event.at + Math.max(0, hold));
      }, 0);
      this.time = 0;
      this.slowMo = 1;
      this.subtitleUntil = 0;
      this.cameraState = DEFAULT_CAMERA();
      this.playing = true;
      this.timeline.forEach(event => { event.done = false; });
      this.resetCamera();
      if (this.skipButton) this.skipButton.hidden = false;
      if (this.subtitle) {
        this.subtitle.textContent = "";
        this.subtitle.hidden = true;
      }
    }

    scaleDelta(dt) {
      return dt * this.slowMo;
    }

    update(dt) {
      if (!this.playing || !Number.isFinite(dt) || dt <= 0) return;
      this.time += this.scaleDelta(dt);
      for (const event of this.timeline) {
        if (event.done || this.time < event.at) continue;
        event.done = true;
        event.run?.(this);
        if (typeof event.subtitle === "string" && this.subtitle) {
          this.subtitle.textContent = event.subtitle;
          this.subtitle.hidden = event.subtitle.length === 0;
          this.subtitleUntil = event.subtitle.length
            ? this.time + (Number.isFinite(event.subtitleDuration) ? Math.max(0, event.subtitleDuration) : 3)
            : this.time;
        }
        if (Number.isFinite(event.slowMo) && event.slowMo > 0) {
          this.slowMo = clamp(event.slowMo, 0.05, 4);
        }
      }
      this.updateCamera();
      if (this.subtitle && this.time >= this.subtitleUntil) this.subtitle.hidden = true;
      if (this.time >= this.duration) this.finish();
    }

    updateCamera() {
      const frames = this.timeline.filter(event => event.camera);
      if (!frames.length) return;
      let a = frames[0], b = frames[frames.length - 1];
      for (let i = 0; i < frames.length - 1; i++) {
        if (this.time >= frames[i].at && this.time <= frames[i + 1].at) {
          a = frames[i];
          b = frames[i + 1];
          break;
        }
        if (this.time < frames[0].at) {
          a = frames[0];
          b = a;
          break;
        }
      }
      const span = Math.max(0.001, b.at - a.at);
      const t = clamp((this.time - a.at) / span, 0, 1);
      const interpolate = (key, fallback) =>
        (a.camera[key] ?? fallback) + ((b.camera[key] ?? fallback) - (a.camera[key] ?? fallback)) * t;
      this.cameraState = {
        x: interpolate("x", 0),
        y: interpolate("y", 0),
        z: interpolate("z", 0),
        zoom: interpolate("zoom", 1),
        shake: interpolate("shake", 0)
      };
      if (!this.camera) return;
      if (this.camera.position) {
        this.camera.position.x = this.cameraState.x;
        this.camera.position.y = this.cameraState.y;
        this.camera.position.z = this.cameraState.z;
      }
      if ("zoom" in this.camera) this.camera.zoom = this.cameraState.zoom;
      this.camera.updateProjectionMatrix?.();
      if (this.cameraState.shake && this.camera.position) {
        this.camera.position.x += (Math.random() - 0.5) * this.cameraState.shake;
        this.camera.position.y += (Math.random() - 0.5) * this.cameraState.shake;
      }
    }

    resetCamera() {
      if (this.camera?.position) {
        this.camera.position.x = 0;
        this.camera.position.y = 0;
        this.camera.position.z = 0;
      }
      if (this.camera && "zoom" in this.camera) this.camera.zoom = 1;
      this.camera?.updateProjectionMatrix?.();
    }

    finish() {
      if (!this.playing) return;
      this.playing = false;
      this.slowMo = 1;
      this.subtitleUntil = 0;
      if (this.skipButton) this.skipButton.hidden = true;
      if (this.subtitle) this.subtitle.hidden = true;
      const onComplete = this.onComplete;
      onComplete();
    }

    cancel() {
      this.playing = false;
      this.slowMo = 1;
      this.time = 0;
      this.subtitleUntil = 0;
      this.cameraState = DEFAULT_CAMERA();
      if (this.skipButton) this.skipButton.hidden = true;
      if (this.subtitle) {
        this.subtitle.textContent = "";
        this.subtitle.hidden = true;
      }
      this.resetCamera();
    }

    dispose() {
      this.skipButton?.removeEventListener("click", this.skipHandler);
      this.cancel();
    }
  }

  NS.CutsceneEngine = CutsceneEngine;
})();