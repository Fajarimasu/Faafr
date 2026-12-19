/* Keyboard, pointer, touch-drag axis and input buffering. */
(() => { "use strict"; const NS=window.Stage0=window.Stage0||{}; const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)); const now=()=>performance.now();
class InputManager {
    constructor(target = window) {
      this.keys=new Set(); this.pressed=new Set(); this.buffer=[]; this.pointer={x:0,y:0,down:false,pointerId:null,dx:0,dy:0,originX:0,originY:0,axisX:0,axisY:0};
      this.scope=new NS.ResourceScope(); this.target=target; this.#bind();
    }
    #bind() {
      this.scope.listen(this.target,"keydown",e=>{if(!this.keys.has(e.code)){this.pressed.add(e.code);this.buffer.push({code:e.code,time:now()});}this.keys.add(e.code);});
      this.scope.listen(this.target,"keyup",e=>this.keys.delete(e.code));
      this.scope.listen(this.target,"blur",()=>this.reset());
      this.scope.listen(this.target,"pointerdown",e=>{
        // Buttons/scene overlays handle their own touch gestures; do not let a
        // held action button accidentally become a movement drag.
        if(e.target?.closest?.(".bab2-overlay,.bab3-overlay,.bab4-ui,#mobile-controls,button,input,select,textarea")) return;
        if(this.pointer.down) return;
        this.pointer.down=true;
        this.pointer.pointerId=e.pointerId ?? "primary";
        this.pointer.x=e.clientX;this.pointer.y=e.clientY;
        this.pointer.originX=e.clientX;this.pointer.originY=e.clientY;
        this.pointer.axisX=0;this.pointer.axisY=0;
      });
      this.scope.listen(this.target,"pointermove",e=>{
        this.pointer.dx=e.clientX-this.pointer.x;this.pointer.dy=e.clientY-this.pointer.y;
        if(this.pointer.down && (e.pointerId ?? "primary")===this.pointer.pointerId){
          this.pointer.axisX=clamp((e.clientX-this.pointer.originX)/72,-1,1);
          this.pointer.axisY=clamp((e.clientY-this.pointer.originY)/72,-1,1);
          this.pointer.x=e.clientX;this.pointer.y=e.clientY;
        }
      });
      this.scope.listen(this.target,"pointerup",e=>{
        if(this.pointer.down && (e.pointerId ?? "primary")===this.pointer.pointerId){
          this.pointer.down=false;this.pointer.pointerId=null;this.pointer.axisX=0;this.pointer.axisY=0;
        }
      });
      this.scope.listen(this.target,"pointercancel",e=>{
        if(this.pointer.down && (e.pointerId ?? "primary")===this.pointer.pointerId){
          this.pointer.down=false;this.pointer.pointerId=null;this.pointer.axisX=0;this.pointer.axisY=0;
        }
      });
    }
    isDown(...codes){return codes.some(c=>this.keys.has(c));}
    consume(...codes){const i=this.buffer.findIndex(v=>codes.includes(v.code));if(i<0)return false;this.buffer.splice(i,1);return true;}
    getAxis(){return {x:this.pointer.axisX,y:this.pointer.axisY};}
    endFrame(){this.pressed.clear();this.pointer.dx=0;this.pointer.dy=0;const cutoff=now()-250;this.buffer=this.buffer.filter(v=>v.time>=cutoff);}
    reset(){this.keys.clear();this.pressed.clear();this.buffer.length=0;this.pointer.down=false;this.pointer.pointerId=null;this.pointer.axisX=0;this.pointer.axisY=0;this.pointer.dx=0;this.pointer.dy=0;}
    dispose(){this.reset();this.scope.dispose();}
  }
NS.InputManager=InputManager;
})();