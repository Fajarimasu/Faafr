/* Per-genre virtual control and HUD manager. */
(() => { "use strict"; const NS=window.Stage0=window.Stage0||{};
class DynamicControlManager {
    constructor(root=document){this.root=root;this.controls=root.getElementById("mobile-controls");this.buttons={left:root.getElementById("btn-left"),right:root.getElementById("btn-right"),attack:root.getElementById("btn-attack"),jump:root.getElementById("btn-jump")};this.hint=root.getElementById("control-hint");this.lastGenre=null;this.hintUntil=0;this.genreMap={adventure:["left","right","jump"],runner:["left","right","jump"],duel:["left","right","attack","jump"],exploration:["left","right","jump"],vehicle:["left","right","jump"]};}
    registerGenre(genre,controls){this.genreMap[genre]=controls.slice();}
    configure(genre="adventure",hint="◀ ▶ Bergerak · ▲ Lompat · 🥋 Serang"){const active=this.genreMap[genre]||this.genreMap.adventure;for(const [k,b] of Object.entries(this.buttons)){if(!b)continue;b.classList.toggle("hidden",!active.includes(k));}if(this.controls)this.controls.dataset.genre=genre;if(this.hint){if(this.lastGenre!==genre)this.hintUntil=performance.now()+3200;this.hint.textContent=hint;this.hint.hidden=performance.now()>this.hintUntil;}this.lastGenre=genre;}
    showHint(){if(this.hint)this.hint.hidden=false;}
  }
NS.DynamicControlManager=DynamicControlManager;
})();