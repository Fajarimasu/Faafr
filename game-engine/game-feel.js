/* Shared combat feedback, hitstop, camera shake and particles. */
(() => { "use strict"; const NS=window.Stage0=window.Stage0||{}; const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
class GameFeel {
    constructor() { this.hitstop=0; this.timeScale=1; this.shake={time:0,duration:0,intensity:0}; this.flash=0; this.iFrames=0; this.particles=[]; this.particles3D=[]; this.popups=[]; }
    triggerHitstop(seconds=.065) { this.hitstop=Math.max(this.hitstop,seconds); }
    clear() { this.hitstop=0;this.timeScale=1;this.iFrames=0;this.flash=0;this.shake={time:0,duration:0,intensity:0};this.particles.length=0;this.particles3D.length=0;this.popups.length=0; }
    cameraShake(intensity=5,duration=.18) { this.shake={time:duration,duration,intensity}; }
    hitFlash(duration=.1) { this.flash=Math.max(this.flash,duration); }
    grantIFrames(seconds=.85) { this.iFrames=Math.max(this.iFrames,seconds); }
    isInvulnerable() { return this.iFrames>0; }
    popup(text,x,y,{color="#fff",life=.75}={}) { this.popups.push({text,x,y,color,life,max:life}); }
    announce(type,x,y,options={}) { const labels={hit:"HIT!",combo:"COMBO!",dodge:"DODGE!",perfect:"PERFECT!"}; return this.popup(labels[type]||String(type).toUpperCase(),x,y,options); }
    burst3D(x,y,z,count=10,color="#ffd166",spread=2) { for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,p=Math.random()*Math.PI,s=.25+Math.random()*spread;this.particles3D.push({x,y,z,vx:Math.cos(a)*s,vy:Math.sin(a)*s,vz:(Math.random()-.5)*s,life:.35+Math.random()*.4,max:.75,color});} }
    forEachParticle3D(draw) { this.particles3D.forEach(draw); }
    burst(x,y,count=10,color="#ffd166",spread=150) {
      for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=20+Math.random()*spread;this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35+Math.random()*.4,max:.75,color,size:2+Math.random()*3});}
    }
    step(dt) {
      if(this.hitstop>0){this.hitstop=Math.max(0,this.hitstop-dt);return 0;}
      const scaled=dt*this.timeScale;
      this.shake.time=Math.max(0,this.shake.time-scaled); this.flash=Math.max(0,this.flash-scaled); this.iFrames=Math.max(0,this.iFrames-scaled);
      this.particles=this.particles.filter(p=>{p.life-=scaled;p.x+=p.vx*scaled;p.y+=p.vy*scaled;p.vy+=180*scaled;return p.life>0;}); this.particles3D=this.particles3D.filter(p=>{p.life-=scaled;p.x+=p.vx*scaled;p.y+=p.vy*scaled;p.z+=p.vz*scaled;return p.life>0;});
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
NS.GameFeel=GameFeel;
})();