/* Core scene lifecycle, resource ownership and one-shot triggers. */
(() => { "use strict"; const NS=window.Stage0=window.Stage0||{};
class ResourceScope {
    constructor() { this.cleanups = []; this.disposed = false; }
    add(cleanup) { if (this.disposed) { cleanup?.(); return cleanup; } if (typeof cleanup === "function") this.cleanups.push(cleanup); return cleanup; }
    listen(target, type, handler, options) { target.addEventListener(type, handler, options); this.add(() => target.removeEventListener(type, handler, options)); return handler; }
    timeout(id) { this.add(() => clearTimeout(id)); return id; }
    interval(id) { this.add(() => clearInterval(id)); return id; }
    own(resource) { if (resource?.dispose) this.add(() => resource.dispose()); return resource; }
    ownThree(root) { this.add(() => { if (!root) return; const seen=new Set(); root.traverse?.(node => { if (node.geometry && !seen.has(node.geometry)) { seen.add(node.geometry); node.geometry.dispose?.(); } const materials=Array.isArray(node.material)?node.material:(node.material?[node.material]:[]); for (const material of materials) { if (!material || seen.has(material)) continue; seen.add(material); for (const value of Object.values(material)) if (value && value.isTexture && !seen.has(value)) { seen.add(value); value.dispose?.(); } material.dispose?.(); } }); }); return root; }
    dispose() { if (this.disposed) return; this.disposed = true; for (const fn of this.cleanups.splice(0).reverse()) { try { fn(); } catch (e) { console.warn("Scene cleanup:", e); } } }
  }
const SCENE_STATES = Object.freeze(["BAB_1","BAB_2","BAB_3","BAB_4","BAB_5","BAB_6","BAB_7","BAB_8","BAB_9","BAB_10","CREDITS"]);
class BaseScene {
    constructor(context = {}) { this.context = context; this.scope = new ResourceScope(); }
    init() {}
    update(_dt) {}
    render(_renderer) {}
    handleInput(_input) {}
    dispose() { this.scope.dispose(); }
  }
class PlaceholderScene extends BaseScene {
    constructor(context) { super(context); this.key = context.state; }
    render(ctx) {
      if (!ctx) return;
      const w = ctx.canvas?.width || 960, h = ctx.canvas?.height || 560;
      ctx.save(); ctx.fillStyle = "#0b111e"; ctx.fillRect(0,0,w,h);
      ctx.fillStyle = "#f4c95d"; ctx.textAlign = "center"; ctx.font = "700 26px sans-serif";
      ctx.fillText(this.key === "CREDITS" ? "CREDITS" : this.key.replace("_"," "), w/2,h/2);
      ctx.restore();
    }
  }
class GameStateManager {
    constructor({overlay, onSceneChange, input = null, onTransition = null} = {}) {
      this.overlay = overlay || null; this.onSceneChange = onSceneChange || (()=>{}); this.input=input; this.onTransition=onTransition || (()=>{});
      this.registry = new Map(); this.currentState = null; this.currentScene = null;
      this.transitioning = false; this.transitionToken = 0; this.disposed = false;
      this.context = {}; this.registerMany(SCENE_STATES, PlaceholderScene);
    }
    register(state, SceneClass) { if (!SCENE_STATES.includes(state)) throw new Error("Unknown scene state: "+state); this.registry.set(state, SceneClass); }
    registerMany(states, SceneClass) { states.forEach(s => this.register(s, SceneClass)); }
    async start(state = "BAB_1", context = {}) {
      if (this.currentScene) this.currentScene.dispose();
      this.context = context; return this.#mount(state);
    }
    async #mount(state) {
      const SceneClass = this.registry.get(state);
      if (!SceneClass) throw new Error("Scene not registered: "+state);
      const scene = new SceneClass({...this.context, state, manager:this});
      this.currentState = state; this.currentScene = scene;
      await scene.init(); this.onSceneChange(state); return scene;
    }
    async transitionTo(nextState, {duration = 260, context = {}} = {}) {
      if (this.transitioning || this.disposed || !this.registry.has(nextState)) return false;
      this.transitioning = true; const token = ++this.transitionToken;
      const fade = this.overlay;
      try {
        if (fade) { fade.hidden = false; fade.style.transitionDuration = duration+"ms"; fade.style.opacity = "1"; }
        await new Promise(resolve => setTimeout(resolve, duration));
        if (token !== this.transitionToken) return false;
        this.currentScene?.dispose(); this.currentScene = null;
        this.input?.reset(); this.onTransition();
        this.context = {...this.context, ...context};
        await this.#mount(nextState);
        if (fade) { fade.style.opacity = "0"; await new Promise(resolve => setTimeout(resolve, duration)); fade.hidden = true; }
        return true;
      } finally { if (token === this.transitionToken) this.transitioning = false; }
    }
    update(dt) { if (!this.transitioning) this.currentScene?.update(dt); }
    render(renderer) { if (!this.transitioning) this.currentScene?.render(renderer); }
    handleInput(input) { if (!this.transitioning) this.currentScene?.handleInput(input); }
    dispose() { if (this.disposed) return; this.disposed = true; ++this.transitionToken; this.currentScene?.dispose(); this.currentScene = null; }
  }
class UniversalTrigger {
    constructor({contains, once = true, onEnter}) { this.contains=contains; this.once=once; this.onEnter=onEnter; this.fired=false; }
    check(actor) { if (this.once && this.fired) return false; if (!this.contains(actor)) return false; this.fired=true; this.onEnter?.(actor); return true; }
    reset() { this.fired=false; }
  }
NS.ResourceScope=ResourceScope;NS.BaseScene=BaseScene;NS.GameStateManager=GameStateManager;NS.UniversalTrigger=UniversalTrigger;NS.SCENE_STATES=SCENE_STATES;
})();