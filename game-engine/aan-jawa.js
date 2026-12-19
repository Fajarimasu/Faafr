/* Aan Jawa singleton guard — canonical companion model across legacy Canvas and future scene renderers. */
(() => {
  "use strict";
  class AanJawaSingleton {
    constructor() {
      this.actorId = "aan-jawa-companion";
      this.sceneTag = "aan-jawa-companion";
    }

    isAanEntity(entity) {
      return !!entity && (
        entity.kind === "aan_jawa" ||
        entity.actorId === this.actorId ||
        entity.userData?.stageActorId === this.actorId ||
        entity.name === "Aan Jawa Companion"
      );
    }

    disposeNode(node) {
      if (!node) return;
      try {
        node.parent?.remove?.(node);
        node.geometry?.dispose?.();
        const materials = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
        for (const material of materials) {
          if (!material) continue;
          for (const value of Object.values(material)) {
            if (value?.isTexture) value.dispose?.();
          }
          material.dispose?.();
        }
      } catch (error) {
        console.warn("Aan Jawa cleanup:", error);
      }
    }

    pruneSceneCopies(state) {
      const scene = state?.threeScene || state?.scene3D || state?.scene || null;
      if (!scene?.children) return 0;
      const matches = scene.children.filter(node =>
        node?.userData?.stageActorId === this.actorId ||
        node?.name === "Aan Jawa Companion"
      );
      let retained = null;
      for (const node of matches) {
        if (!retained && (node === state.aanJawaMesh || !state.aanJawaMesh)) {
          retained = node;
          continue;
        }
        scene.remove?.(node);
        this.disposeNode(node);
      }
      state.aanJawaMesh = retained;
      return retained ? 1 : 0;
    }

    pruneRenderLayers(state) {
      for (const key of ["renderQueue", "render_queue", "spriteLayer", "actorLayer"]) {
        const layer = state?.[key];
        if (Array.isArray(layer)) {
          state[key] = layer.filter(item => !this.isAanEntity(item?.entity || item?.sprite || item));
        }
      }
    }

    ensure(state, position = {}) {
      if (!state) throw new TypeError("AanJawaSingleton.ensure requires a game state.");
      const entities = Array.isArray(state.entities) ? state.entities : [];
      const legacyCopies = entities.filter(entity => this.isAanEntity(entity));
      const actor = state.aanJawaInstance || legacyCopies.find(entity => entity.ally) || legacyCopies[0] || {};
      const fallback = {
        x: Number.isFinite(actor.x) ? actor.x : -52,
        y: Number.isFinite(actor.y) ? actor.y : 0,
        z: Number.isFinite(actor.z) ? actor.z : 222
      };
      Object.assign(actor, {
        id: this.actorId,
        actorId: this.actorId,
        kind: "aan_jawa",
        ally: true,
        x: Number.isFinite(position.x) ? position.x : fallback.x,
        y: Number.isFinite(position.y) ? position.y : fallback.y,
        z: Number.isFinite(position.z) ? position.z : fallback.z
      });
      state.hasJoinedAanJawa = true;
      state.aan_ally = true;
      state.aanJawaInstance = actor;
      if (legacyCopies.length) state.entities = entities.filter(entity => !this.isAanEntity(entity));
      this.pruneSceneCopies(state);
      this.pruneRenderLayers(state);
      return actor;
    }

    prune(state) {
      if (!state?.hasJoinedAanJawa) return;
      const entities = Array.isArray(state.entities) ? state.entities : [];
      if (entities.some(entity => this.isAanEntity(entity))) {
        state.entities = entities.filter(entity => !this.isAanEntity(entity));
      }
      this.pruneSceneCopies(state);
      this.pruneRenderLayers(state);
    }

    audit(state, renderQueue = []) {
      const direct = renderQueue.filter(([, item]) => item?.kind === "aan_jawa").length;
      const tandem = renderQueue.filter(([, item]) => item?.kind === "tandem" && item?.mode === "FRONT_ARSYAD_AAN").length;
      const mounted = state?.mount_mode && state.mount_mode !== "NONE";
      const renderedAan = mounted ? tandem : direct;
      const entities = (state?.entities || []).filter(entity => this.isAanEntity(entity)).length;
      const scene = state?.threeScene || state?.scene3D || state?.scene || null;
      const sceneCopies = (scene?.children || []).filter(node =>
        node?.userData?.stageActorId === this.actorId || node?.name === "Aan Jawa Companion"
      ).length;
      const hasInstance = !!state?.aanJawaInstance && state.hasJoinedAanJawa === true;
      const arsyadRepresentations = mounted ? tandem : renderQueue.filter(([, item]) => item?.kind === "player").length;
      return {
        hasJoinedAanJawa: !!state?.hasJoinedAanJawa,
        logicalAanInstances: hasInstance ? 1 : 0,
        aanEntityCopies: entities,
        aanSceneCopies: sceneCopies,
        aanRenderRepresentations: renderedAan,
        arsyadRenderRepresentations: arsyadRepresentations,
        valid: !state?.hasJoinedAanJawa || (
          hasInstance && entities === 0 && sceneCopies <= 1 &&
          renderedAan === 1 && arsyadRepresentations === 1
        )
      };
    }
  }

  window.Stage0 = window.Stage0 || {};
  window.Stage0.AanJawaSingleton = AanJawaSingleton;
})();