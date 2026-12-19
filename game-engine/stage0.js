/* Stage 0 foundation — Arsyad 3D */
(() => {
  "use strict";
  const NS = window.Stage0 = window.Stage0 || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => performance.now();

  class ResourceScope {
    constructor() { this.cleanups = []; this.disposed = false; }
    add(cleanup) { if (this.disposed) { cleanup?.(); return cleanup; } if (typeof cleanup === "function") this.cleanups.push(cleanup); return cleanup; }
    listen(target, type, handler, options) { target.addEventListener(type, handler, options); this.add(() => target.removeEventListener(type, handler, options)); return handler; }
    timeout(id) { this.add(() => clearTimeout(id)); return id; }
    interval(id) { this.add(() => clearInterval(id)); return id; }
    own(resource) { if (resource?.dispose) this.add(() => resource.dispose()); return resource; }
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
    constructor({overlay, onSceneChange} = {}) {
      this.overlay = overlay || null; this.onSceneChange = onSceneChange || (()=>{});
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

  class GameFeel {
    constructor() { this.hitstop=0; this.timeScale=1; this.shake={time:0,duration:0,intensity:0}; this.flash=0; this.particles=[]; this.popups=[]; }
    triggerHitstop(seconds=.065) { this.hitstop=Math.max(this.hitstop,seconds); }
    cameraShake(intensity=5,duration=.18) { this.shake={time:duration,duration,intensity}; }
    hitFlash(duration=.1) { this.flash=Math.max(this.flash,duration); }
    popup(text,x,y,{color="#fff",life=.75}={}) { this.popups.push({text,x,y,color,life,max:life}); }
    burst(x,y,count=10,color="#ffd166",spread=150) {
      for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=20+Math.random()*spread;this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35+Math.random()*.4,max:.75,color,size:2+Math.random()*3});}
    }
    step(dt) {
      if(this.hitstop>0){this.hitstop=Math.max(0,this.hitstop-dt);return 0;}
      const scaled=dt*this.timeScale;
      this.shake.time=Math.max(0,this.shake.time-scaled); this.flash=Math.max(0,this.flash-scaled);
      this.particles=this.particles.filter(p=>{p.life-=scaled;p.x+=p.vx*scaled;p.y+=p.vy*scaled;p.vy+=180*scaled;return p.life>0;});
      this.popups=this.popups.filter(p=>{p.life-=scaled;p.y-=28*scaled;return p.life>0;});
      return scaled;
    }
    shakeOffset() { if(!this.shake.time)return {x:0,y:0}; const k=this.shake.time/Math.max(.001,this.shake.duration); return {x:(Math.random()-.5)*2*this.shake.intensity*k,y:(Math.random()-.5)*2*this.shake.intensity*k}; }
    render2D(ctx) {
      if(!ctx)return;
      for(const p of this.particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();}
      ctx.textAlign="center";ctx.font="800 18px sans-serif";
      for(const p of this.popups){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.fillText(p.text,p.x,p.y);}
      ctx.globalAlpha=1;
      if(this.flash>0){ctx.fillStyle="rgba(255,255,255,"+clamp(this.flash/.1,0,.42)+")";ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);}
    }
  }

  class InputManager {
    constructor(target = window) {
      this.keys=new Set(); this.pressed=new Set(); this.buffer=[]; this.pointer={x:0,y:0,down:false,dx:0,dy:0};
      this.scope=new ResourceScope(); this.target=target; this.#bind();
    }
    #bind() {
      this.scope.listen(this.target,"keydown",e=>{if(!this.keys.has(e.code)){this.pressed.add(e.code);this.buffer.push({code:e.code,time:now()});}this.keys.add(e.code);});
      this.scope.listen(this.target,"keyup",e=>this.keys.delete(e.code));
      this.scope.listen(this.target,"blur",()=>this.reset());
      this.scope.listen(this.target,"pointerdown",e=>{this.pointer.down=true;this.pointer.x=e.clientX;this.pointer.y=e.clientY;});
      this.scope.listen(this.target,"pointermove",e=>{this.pointer.dx=e.clientX-this.pointer.x;this.pointer.dy=e.clientY-this.pointer.y;this.pointer.x=e.clientX;this.pointer.y=e.clientY;});
      this.scope.listen(this.target,"pointerup",()=>{this.pointer.down=false;});
      this.scope.listen(this.target,"pointercancel",()=>{this.pointer.down=false;});
    }
    isDown(...codes){return codes.some(c=>this.keys.has(c));}
    consume(...codes){const i=this.buffer.findIndex(v=>codes.includes(v.code));if(i<0)return false;this.buffer.splice(i,1);return true;}
    endFrame(){this.pressed.clear();this.pointer.dx=0;this.pointer.dy=0;const cutoff=now()-250;this.buffer=this.buffer.filter(v=>v.time>=cutoff);}
    reset(){this.keys.clear();this.pressed.clear();this.buffer.length=0;this.pointer.down=false;}
    dispose(){this.reset();this.scope.dispose();}
  }

  class ProceduralAudioEngine {
    constructor(){this.context=null;this.master=null;this.compressor=null;this.bgmGain=null;this.muted=false;this.voices=new Set();this.trackTimer=null;this.trackStep=0;this.currentTrack=null;this.scope=new ResourceScope();}
    unlock(){if(!this.context){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;this.context=new AC();this.compressor=this.context.createDynamicsCompressor();this.compressor.threshold.value=-8;this.compressor.knee.value=12;this.compressor.ratio.value=8;this.compressor.attack.value=.003;this.compressor.release.value=.18;this.master=this.context.createGain();this.master.gain.value=.72;this.bgmGain=this.context.createGain();this.bgmGain.gain.value=.0001;this.bgmGain.connect(this.master);this.master.connect(this.compressor);this.compressor.connect(this.context.destination);}if(this.context.state==="suspended")this.context.resume();return this.context;}
    setMuted(value){this.muted=!!value;if(this.master&&this.context)this.master.gain.setTargetAtTime(this.muted?0:.72,this.context.currentTime,.025);}
    tone(freq=440,duration=.12,{type="sine",gain=.16,when=0,slide=0}={}){const c=this.unlock();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(freq,c.currentTime+when);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,freq+slide),c.currentTime+when+duration);g.gain.setValueAtTime(.0001,c.currentTime+when);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),c.currentTime+when+.012);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+when+duration);o.connect(g);g.connect(this.master);o.start(c.currentTime+when);o.stop(c.currentTime+when+duration+.025);this.voices.add(o);o.onended=()=>this.voices.delete(o);}
    sfx(name="tap"){const presets={tap:[520,.055,"sine"],hit:[115,.16,"sawtooth"],jump:[260,.12,"triangle"],dodge:[740,.1,"sine"],perfect:[880,.2,"triangle"],win:[660,.28,"triangle"]};const p=presets[name]||presets.tap;this.tone(p[0],p[1],{type:p[2],gain:.12,slide:name==="hit"?-65:120});}
    playBGM(notes=[220,277,330,277],{bpm=112}={}){this.unlock();this.stopBGM();this.currentTrack=notes;let i=0;const tick=()=>{if(!this.context||this.muted)return;this.tone(notes[i%notes.length],.22,{type:"triangle",gain:.035});i++;};tick();this.trackTimer=setInterval(tick,60000/bpm);}
    stopBGM(){if(this.trackTimer)clearInterval(this.trackTimer);this.trackTimer=null;this.currentTrack=null;}
    crossfade(notes,{bpm=112,duration=.55}={}){const c=this.unlock();if(!c)return;const old=this.bgmGain;const next=c.createGain();next.gain.setValueAtTime(.0001,c.currentTime);next.connect(this.master);next.gain.exponentialRampToValueAtTime(.25,c.currentTime+duration);if(old)old.gain.setTargetAtTime(.0001,c.currentTime,duration/4);this.bgmGain=next;this.playBGM(notes,{bpm});}
    dispose(){this.stopBGM();for(const v of this.voices){try{v.stop();}catch(_){}}this.voices.clear();this.scope.dispose();}
  }

  class CutsceneEngine {
    constructor({camera=null,subtitle=null,skipButton=null,onComplete=()=>{}}={}){this.camera=camera;this.subtitle=subtitle;this.skipButton=skipButton;this.onComplete=onComplete;this.timeline=[];this.time=0;this.duration=0;this.playing=false;this.slowMo=1;this.skipHandler=()=>this.finish();skipButton?.addEventListener("click",this.skipHandler);}
    play(events=[]){this.timeline=events.slice().sort((a,b)=>a.at-b.at);this.duration=this.timeline.reduce((m,e)=>Math.max(m,e.at+(e.duration||0)),0);this.time=0;this.playing=true;if(this.skipButton)this.skipButton.hidden=false;}
    update(dt){if(!this.playing)return;this.time+=dt*this.slowMo;for(const e of this.timeline){if(!e.done&&this.time>=e.at){e.done=true;e.run?.(this);if(e.subtitle&&this.subtitle)this.subtitle.textContent=e.subtitle;if(e.slowMo)this.slowMo=e.slowMo;}}if(this.time>=this.duration)this.finish();}
    finish(){if(!this.playing)return;this.playing=false;if(this.skipButton)this.skipButton.hidden=true;this.onComplete();}
    dispose(){this.skipButton?.removeEventListener("click",this.skipHandler);this.playing=false;}
  }

  class DynamicControlManager {
    constructor(root=document){this.root=root;this.controls=root.getElementById("mobile-controls");this.buttons={left:root.getElementById("btn-left"),right:root.getElementById("btn-right"),attack:root.getElementById("btn-attack"),jump:root.getElementById("btn-jump")};this.hint=root.getElementById("control-hint");this.lastGenre=null;}
    configure(genre="adventure",hint="◀ ▶ Bergerak · ▲ Lompat · 🥋 Serang"){const maps={adventure:["left","right","jump"],runner:["left","right","jump"],duel:["left","right","attack","jump"],exploration:["left","right","jump"],vehicle:["left","right","jump"]};const active=maps[genre]||maps.adventure;for(const [k,b] of Object.entries(this.buttons)){if(!b)continue;b.classList.toggle("hidden",!active.includes(k));}if(this.controls)this.controls.dataset.genre=genre;if(this.hint){this.hint.textContent=hint;this.hint.hidden=this.lastGenre===genre;}this.lastGenre=genre;}
    showHint(){if(this.hint)this.hint.hidden=false;}
  }

  NS.ResourceScope=ResourceScope;NS.BaseScene=BaseScene;NS.GameStateManager=GameStateManager;NS.UniversalTrigger=UniversalTrigger;
  NS.GameFeel=GameFeel;NS.InputManager=InputManager;NS.ProceduralAudioEngine=ProceduralAudioEngine;
  NS.CutsceneEngine=CutsceneEngine;NS.DynamicControlManager=DynamicControlManager;NS.SCENE_STATES=SCENE_STATES;
})();