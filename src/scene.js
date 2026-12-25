/**
 * Standalone Three.js greeting-card scene with full multi-template switching.
 *
 * Switching templates dynamically reloads that template's real cover artwork,
 * raised layered paper-cut elements, baked cotton relief + metallic gold foil
 * PBR maps, motifs, window/candle glow, living movers, and ambient particles
 * cleanly without recreating the WebGL context.
 */
import * as THREE from "./vendor/three.module.min.js";
import {
  CARD_W,
  CARD_H,
  CARD_THICKNESS,
  SHEET_W,
  SHEET_H,
  SHEET_THICKNESS,
  BEND_SEGMENTS,
  OPEN_MAX,
  LAYER_BACKING_DEPTH,
  layerZ,
  layerFrame,
} from "./layout.js";
import { captureBendBuffers, applyBow } from "./bend.js";
import {
  stepHinge,
  stepSpring,
  LAYOUT_SPRING,
  LAYOUT_BEND_AMP,
  HINGE_SPRING_REDUCED,
} from "./motion.js";
import {
  PAPER_TINT,
  INSIDE_TINT,
  createInsideLeftCanvas,
  createInsideRightBaseCanvas,
  createBlankSheetCanvas,
  createBackCanvas,
  createSnowfallCanvas,
  createSnowMaskCanvas,
  createCardShadowTexture,
  buildPaperNormalTile,
  CARD_SHADOW_PAD_X,
  CARD_SHADOW_PAD_Y,
  CARD_SHADOW_OFFSET,
} from "./surfaces.js";
import { createLampGate } from "./lampGate.js";
import {
  DEFAULT_WINTER_LIVE,
  createLiveRuntime,
  kickMovers,
  stepLive,
  packMoverUniforms,
  resolveLiveTap,
  coverLocalToPx,
  coverPxToLocal,
  installMoverShader,
} from "./live.js";
import { createCardParticles, createSparkleTexture } from "./particles.js";
import { drawCardSlotsOnSheet } from "./slotText.js";
import { getStyleById } from "./styles.js";

/* ── Constants mirrored from the engine ── */

const CAMERA_FOV = 30;
const FIT_HEIGHT = 0.66;
const FIT_WIDTH_CLOSED = 0.74;
const FIT_WIDTH_OPEN = 0.86;
const DOCK_RESERVE = 0.08;
const MOBILE_ASPECT_FLOOR = 0.46;

const LAYER_BACKING_TONE = new THREE.Color(0.74, 0.7, 0.64);
const LIFT_SEGMENTS = 16;
const BOW_AMP = LAYOUT_BEND_AMP;

const ORBIT_LIMIT = { yaw: 1.15, pitch: 0.6 };
const ORBIT_PER_PX = { yaw: 0.0065, pitch: 0.005 };
const COAST_DAMPING = 5;

const DEFAULT_WINTER = {
  snowArea: [218, 140, 504, 655],
  glow: { at: [418, 640], color: "#ffd27a", size: 0.5, intensity: 0.68, flicker: true },
  particles: { kind: "snow", area: [218, 140, 504, 655], count: 40, size: 0.15 },
};

/* ── Camera framing ── */

function distanceFor(size, fraction, halfFovTan) {
  return size / (fraction * 2 * halfFovTan);
}

function fitStage(cardW, cardH, fovDeg, aspect) {
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const aspectClosed = aspect < 1 ? Math.max(aspect, MOBILE_ASPECT_FLOOR) : aspect;
  const aspectOpen = Math.max(aspect, MOBILE_ASPECT_FLOOR);
  return {
    closedZ: Math.max(
      distanceFor(cardH, FIT_HEIGHT, tanV),
      distanceFor(cardW, FIT_WIDTH_CLOSED, tanV * aspectClosed),
    ),
    openZ: Math.max(
      distanceFor(cardH, FIT_HEIGHT, tanV),
      distanceFor(cardW * 2, FIT_WIDTH_OPEN, tanV * aspectOpen),
    ),
    camYPerZ: -(DOCK_RESERVE / 2) * 2 * tanV,
  };
}

/* ── Asset loading (same-origin, relative) ── */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadJSON(src) {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Failed to load ${src}: ${res.status}`);
  return res.json();
}

function makeTexture(source, anisotropy, isColor = true) {
  const tex = new THREE.Texture(source);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function surfaceTextures(normalImg, surfaceImg, anisotropy) {
  return {
    normal: makeTexture(normalImg, anisotropy, false),
    surface: makeTexture(surfaceImg, anisotropy, false),
  };
}

function putSurface(mat, s) {
  mat.normalMap = s.normal;
  mat.normalScale.set(1, 1);
  mat.roughnessMap = s.surface;
  mat.metalnessMap = s.surface;
  mat.roughness = 1;
  mat.metalness = 1;
}

function parseColor(value, fallback) {
  if (typeof value === "number") return value;
  if (typeof value === "string") return new THREE.Color(value).getHex();
  return fallback;
}

/* ── The scene ── */

export async function createScene(canvas, initialCard) {
  if (!canvas || typeof canvas.getContext !== "function") {
    throw new Error("createScene: a canvas element is required");
  }

  let currentStyle = getStyleById(initialCard?.style);
  let currentCard = { ...initialCard };
  let disposed = false;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = null;
  renderer.setClearAlpha(0);

  /* Studio environment + lights. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(createRoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.25;

  const ambientLight = new THREE.AmbientLight(currentStyle.ambientColor, currentStyle.ambientIntensity);
  scene.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(currentStyle.hemiSky, currentStyle.hemiGround, 0.45);
  scene.add(hemiLight);

  const key = new THREE.DirectionalLight(currentStyle.keyColor, currentStyle.keyIntensity);
  key.position.set(6.8, 4.8, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.bias = -0.0006;
  scene.add(key);
  const keyTarget = new THREE.Object3D();
  scene.add(keyTarget);
  key.target = keyTarget;

  const rim = new THREE.DirectionalLight(currentStyle.rimColor, currentStyle.rimIntensity);
  rim.position.set(-5.5, -2.0, 2.8);
  scene.add(rim);

  /* Card body: three bendable boxes + pointer lamp + LampGate. */
  const outer = new THREE.Group();
  const center = new THREE.Group();
  outer.add(center);
  scene.add(outer);

  const lampGate = createLampGate();
  const hoverLamp = new THREE.PointLight(0xfff6e5, 0, 1.9, 1.4);
  hoverLamp.position.set(CARD_W / 2, 0, 0.55);
  center.add(hoverLamp);

  const paperNormalTex = makeTexture(
    pixelsToCanvas(buildPaperNormalTile(512, 24)),
    maxAnisotropy,
    false,
  );
  paperNormalTex.wrapS = THREE.RepeatWrapping;
  paperNormalTex.wrapT = THREE.RepeatWrapping;
  paperNormalTex.repeat.set(3.5, 3.5 * (CARD_H / CARD_W));

  const edge = new THREE.MeshPhysicalMaterial({
    color: 0xe6ddd1,
    roughness: 0.9,
    metalness: 0,
    normalMap: paperNormalTex,
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  const cover = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.6,
    metalness: 0.55,
    normalMap: paperNormalTex,
    normalScale: new THREE.Vector2(1, 1),
  });
  const insideLeft = new THREE.MeshPhysicalMaterial({
    roughness: 0.86,
    metalness: 0.01,
    normalMap: paperNormalTex,
    normalScale: new THREE.Vector2(0.9, 0.9),
  });
  insideLeft.color = new THREE.Color(0xffffff);
  const insideRightBase = new THREE.MeshPhysicalMaterial({
    roughness: 0.86,
    metalness: 0.01,
    normalMap: paperNormalTex,
    normalScale: new THREE.Vector2(0.9, 0.9),
  });
  const insideRightSheet = new THREE.MeshPhysicalMaterial({
    roughness: 0.82,
    metalness: 0.01,
    normalMap: paperNormalTex,
    normalScale: new THREE.Vector2(0.7, 0.7),
  });
  const back = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    metalness: 0.01,
    normalMap: paperNormalTex,
    normalScale: new THREE.Vector2(0.9, 0.9),
  });

  // Order matters: moverShader replaces onBeforeCompile; lampGate chains onto it.
  const moverShader = installMoverShader(cover, 940, 1316);
  for (const m of [edge, cover, insideLeft, insideRightBase, insideRightSheet, back]) {
    lampGate.install(m);
  }

  const rightGeo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_THICKNESS, BEND_SEGMENTS, 1, 1);
  const rightMesh = new THREE.Mesh(rightGeo, [edge, edge, edge, edge, insideRightBase, back]);
  rightMesh.position.set(CARD_W / 2, 0, 0);
  rightMesh.castShadow = true;
  rightMesh.receiveShadow = true;
  center.add(rightMesh);

  const sheetGeo = new THREE.BoxGeometry(SHEET_W, SHEET_H, SHEET_THICKNESS, BEND_SEGMENTS, 1, 1);
  const sheetMesh = new THREE.Mesh(sheetGeo, [edge, edge, edge, edge, insideRightSheet, edge]);
  sheetMesh.position.set(CARD_W / 2, 0, CARD_THICKNESS * 0.5 + 0.005);
  sheetMesh.castShadow = true;
  sheetMesh.receiveShadow = true;
  center.add(sheetMesh);

  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, 0, CARD_THICKNESS * 0.5 + 0.026);
  center.add(frontPivot);

  const frontGeo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_THICKNESS, BEND_SEGMENTS, 1, 1);
  const coverMesh = new THREE.Mesh(frontGeo, [edge, edge, edge, edge, cover, insideLeft]);
  coverMesh.position.set(CARD_W / 2, 0, CARD_THICKNESS * 0.5);
  coverMesh.castShadow = true;
  coverMesh.receiveShadow = true;
  frontPivot.add(coverMesh);

  /* Contact shadow on the studio sweep. */
  const shadowTex = makeTexture(createCardShadowTexture(), maxAnisotropy);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD_W * CARD_SHADOW_PAD_X, CARD_H * CARD_SHADOW_PAD_Y),
    shadowMat,
  );
  shadowPlane.position.set(CARD_SHADOW_OFFSET.x, CARD_SHADOW_OFFSET.y, CARD_SHADOW_OFFSET.z);
  outer.add(shadowPlane);

  /* Persistent glow sprite & light (repositioned & recolored per theme). */
  const glowTex = makeTexture(makeGlowCanvas(), maxAnisotropy);
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd27a,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glowSprite = new THREE.Sprite(glowSpriteMat);
  glowSprite.visible = false;
  frontPivot.add(glowSprite);

  const glowLight = new THREE.PointLight(0xffd27a, 0, 1.45);
  frontPivot.add(glowLight);

  /* Persistent parallax snowfall texture (mounted only on winter themes). */
  const snowfallTex = makeTexture(createSnowfallCanvas(), maxAnisotropy, false);
  snowfallTex.wrapS = THREE.RepeatWrapping;
  snowfallTex.wrapT = THREE.RepeatWrapping;
  const snowfallMat = new THREE.MeshBasicMaterial({
    map: snowfallTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const snowfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), snowfallMat);
  snowfallMesh.position.set(CARD_W / 2, 0, CARD_THICKNESS + 0.003);
  snowfallMesh.visible = false;
  frontPivot.add(snowfallMesh);

  /* Dynamic per-template state. */
  let coverW = 940;
  let coverH = 1316;
  let coverReliefOwned = [];
  let lifted = [];
  let liveSpec = null;
  let liveRt = null;
  let particleSpec = null;
  let cardParticles = null;
  let particleBounds = { xMin: 0.45, xMax: 2.15, yMin: -0.9, yMax: 1.2 };
  let snowPlaneEnabled = false;
  let glowActive = false;
  let glowBaseIntensity = 0.68;
  let glowFlicker = true;
  let themeSeq = 0;
  let textSeq = 0;

  /* Interaction & animation state (declared early so helpers can access cleanly). */
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motion = reducedMotion ? 0 : 1;
  const hingeParams = reducedMotion ? HINGE_SPRING_REDUCED : undefined;

  let openTarget = 0;
  let hinge = { x: 0, v: 0 };
  let layoutSpring = { x: 0, v: 0 };
  let tiltX = 0;
  let tiltY = 0;
  let orbitX = 0;
  let orbitY = 0;
  let orbitVX = 0;
  let orbitVY = 0;
  let dragging = false;
  let hoverX = 0;
  let hoverY = 0;
  let pointerOver = false;
  let lampWanted = 0;
  let wind = 0;
  const sweepWind = { x: 0, y: 0 };
  let glowFlare = 0;
  let releasedImpulse = 0;
  let greeted = false;
  let rafId = 0;
  let elapsed = 0;
  let lastT = performance.now();
  let lastAngle = Number.NaN;
  let lastBend = Number.NaN;

  function swapMaterialMap(mat, newCanvas) {
    const prev = mat.map;
    mat.map = makeTexture(newCanvas, maxAnisotropy);
    mat.needsUpdate = true;
    if (prev) prev.dispose();
  }

  async function rebuildSheetText(cardData) {
    const seq = ++textSeq;
    const insideTint = currentStyle.insideTint || INSIDE_TINT;
    const sheetCanvas = createBlankSheetCanvas(insideTint);
    await drawCardSlotsOnSheet(sheetCanvas, cardData);
    if (disposed || seq !== textSeq) return;
    swapMaterialMap(insideRightSheet, sheetCanvas);
  }

  function disposeCurrentLifted() {
    for (const lm of lifted) {
      lm.mesh.removeFromParent();
      lm.geometry.dispose();
      lm.texture.dispose();
      lm.material.dispose();
      for (const o of lm.owned) o.dispose();
    }
    lifted = [];
  }

  function disposeCurrentParticles() {
    if (cardParticles) {
      frontPivot.remove(cardParticles.points);
      cardParticles.dispose();
      cardParticles = null;
    }
  }

  function buildParticles(spec) {
    disposeCurrentParticles();
    particleSpec = spec;
    if (!spec) return;
    const area = spec.area || [160, 120, coverW - 320, coverH - 360];
    particleBounds = {
      xMin: (area[0] / coverW) * CARD_W,
      xMax: ((area[0] + area[2]) / coverW) * CARD_W,
      yMax: (0.5 - area[1] / coverH) * CARD_H,
      yMin: (0.5 - (area[1] + area[3]) / coverH) * CARD_H,
    };
    cardParticles = createCardParticles({
      kind: spec.kind || "snow",
      count: spec.count,
      size: spec.size,
      color: spec.color !== undefined ? parseColor(spec.color, 0xffffff) : undefined,
      opacity: spec.opacity,
      z: CARD_THICKNESS + 0.04,
      bounds: particleBounds,
    });
    frontPivot.add(cardParticles.points);
  }

  /**
   * Load and apply an entire 3D card template from `${styleSpec.artDir}/layout.json`.
   */
  async function applyTemplate(styleSpec, cardData, { isSwitch = false } = {}) {
    const seq = ++themeSeq;
    const artDir = styleSpec.artDir || "./art/winter-moonlight";
    const layout = await loadJSON(`${artDir}/layout.json`);
    if (disposed || seq !== themeSeq) return;

    const winterEffects = layout.winterEffects !== false;
    let bakedByName = null;
    if (layout.baked !== false) {
      try {
        const manifest = await loadJSON(`${artDir}/baked/manifest.json`);
        bakedByName = new Map(manifest.entries.map((e) => [e.name, e]));
      } catch {
        bakedByName = null;
      }
    }
    const loadBaked = (name) => {
      const entry = bakedByName && bakedByName.get(name);
      if (!entry) return Promise.resolve(null);
      return loadImage(`${artDir}/baked/${entry.normal}`).then((normal) =>
        loadImage(`${artDir}/baked/${entry.surface}`).then((surface) => ({ normal, surface })),
      );
    };

    const [baseImg, coverReliefImgs, itemImages, motifImg, backMotifImg, coverComposite] = await Promise.all([
      loadImage(layout.base),
      loadBaked("base"),
      Promise.all(
        (layout.items || []).map(async (it) => {
          const img = await loadImage(it.src);
          const reliefImgs = await loadBaked(`layer-${it.id}`);
          return { spec: it, img, reliefImgs };
        }),
      ),
      layout.motifs && layout.motifs[0] ? loadImage(layout.motifs[0].src) : Promise.resolve(null),
      layout.motifs && layout.motifs[1] && layout.motifs[1].src !== layout.motifs[0]?.src
        ? loadImage(layout.motifs[1].src)
        : Promise.resolve(null),
      winterEffects && layout.cover ? loadImage(layout.cover).catch(() => null) : Promise.resolve(null),
    ]);
    if (disposed || seq !== themeSeq) return;

    // Commit state atomically once every texture is loaded.
    currentStyle = styleSpec;
    if (cardData) currentCard = { ...currentCard, ...cardData };

    coverW = (layout.size && layout.size[0]) || 940;
    coverH = (layout.size && layout.size[1]) || 1316;
    moverShader.setSize(coverW, coverH);

    // Update studio lights for this template.
    ambientLight.color.setHex(styleSpec.ambientColor);
    ambientLight.intensity = styleSpec.ambientIntensity;
    hemiLight.color.setHex(styleSpec.hemiSky);
    hemiLight.groundColor.setHex(styleSpec.hemiGround);
    key.color.setHex(styleSpec.keyColor);
    key.intensity = styleSpec.keyIntensity;
    rim.color.setHex(styleSpec.rimColor);
    rim.intensity = styleSpec.rimIntensity;

    // Swap cover artwork + baked cotton relief & metallic gold foil maps.
    const prevCoverMap = cover.map;
    cover.map = makeTexture(baseImg, maxAnisotropy);
    if (prevCoverMap) prevCoverMap.dispose();

    for (const t of coverReliefOwned) t.dispose();
    coverReliefOwned = [];
    if (coverReliefImgs) {
      const s = surfaceTextures(coverReliefImgs.normal, coverReliefImgs.surface, maxAnisotropy);
      putSurface(cover, s);
      cover.envMap = envRT.texture;
      cover.envMapIntensity = 0.65;
      coverReliefOwned = [s.normal, s.surface];
    } else {
      cover.normalMap = paperNormalTex;
      cover.roughnessMap = null;
      cover.metalnessMap = null;
      cover.metalness = 0.02;
      cover.roughness = 0.84;
    }
    cover.needsUpdate = true;

    // Rebuild inside-left, inside-right base, and back surfaces with template motifs & paper tint.
    const paperTint = styleSpec.paperTint || PAPER_TINT;
    const backLine =
      layout.backLine !== undefined
        ? layout.backLine
        : winterEffects
          ? "Warm Wishes · Winter Moonlight"
          : (currentCard && currentCard.title) || "Warm Wishes";
    if (motifImg) {
      const first = layout.motifs[0];
      const backSpec = layout.motifs[1] || first;
      const resolvedBackImg = backMotifImg || motifImg;
      swapMaterialMap(
        insideLeft,
        createInsideLeftCanvas(
          baseImg,
          {
            at: first.at || [0.5, 0.44],
            width: first.width ?? 0.52,
            turn: first.turn,
            crop: motifImg,
          },
          paperTint,
        ),
      );
      swapMaterialMap(
        back,
        createBackCanvas(
          baseImg,
          {
            at: backSpec.at || [0.5, 0.72],
            width: backSpec.width ?? 0.14,
            turn: backSpec.turn,
            crop: resolvedBackImg,
          },
          backLine,
          paperTint,
        ),
      );
    } else {
      swapMaterialMap(insideLeft, createInsideRightBaseCanvas(paperTint));
      swapMaterialMap(back, createBackCanvas(null, null, backLine, paperTint));
    }
    swapMaterialMap(insideRightBase, createInsideRightBaseCanvas(paperTint));
    await rebuildSheetText(currentCard);
    if (disposed || seq !== themeSeq) return;

    // Replace raised 3D paper-cut layers.
    disposeCurrentLifted();
    lifted = itemImages.map((item, idx) => {
      const f = layerFrame(item.spec.box, item.img.width, item.img.height, coverW, coverH);
      const geo = new THREE.PlaneGeometry(f.w, f.h, LIFT_SEGMENTS, 1);
      geo.translate(f.cx, f.cy, layerZ(item.spec.lift));
      const map = makeTexture(item.img, maxAnisotropy);
      let mat;
      const owned = [];
      if (item.reliefImgs) {
        const relief = surfaceTextures(item.reliefImgs.normal, item.reliefImgs.surface, maxAnisotropy);
        mat = new THREE.MeshStandardMaterial({
          map,
          normalMap: relief.normal,
          metalnessMap: relief.surface,
          roughnessMap: relief.surface,
          metalness: 1,
          roughness: 1,
          envMap: envRT.texture,
          envMapIntensity: 0.92,
          alphaTest: 0.5,
        });
        owned.push(relief.normal, relief.surface);
      } else {
        mat = new THREE.MeshStandardMaterial({
          map,
          roughness: 0.8,
          metalness: 0,
          alphaTest: 0.5,
        });
      }
      lampGate.install(mat, 1);
      const backingMat = new THREE.MeshStandardMaterial({
        map,
        color: LAYER_BACKING_TONE,
        roughness: 0.9,
        alphaTest: 0.5,
      });
      owned.push(backingMat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const backing = new THREE.Mesh(geo, backingMat);
      backing.position.z = -LAYER_BACKING_DEPTH;
      backing.castShadow = true;
      mesh.add(backing);
      coverMesh.add(mesh);
      return {
        mesh,
        baseZ: item.spec.lift,
        bob: item.spec.bob || 0,
        phase: idx * 1.3,
        impulse: 0,
        geometry: geo,
        material: mat,
        texture: map,
        owned,
        bend: captureBendBuffers(geo),
      };
    });

    // Living movers (winter-moonlight or explicit layout.live).
    liveSpec = layout.live !== undefined ? layout.live : winterEffects ? DEFAULT_WINTER_LIVE : null;
    liveRt = liveSpec ? createLiveRuntime(liveSpec) : null;
    if (liveSpec) {
      moverShader.setMovers(packMoverUniforms(liveSpec, liveRt));
    } else {
      moverShader.setMovers(packMoverUniforms(null, null));
    }

    // Ambient particles + optional winter parallax snow plane.
    const nextParticles =
      layout.particles !== undefined
        ? layout.particles
        : winterEffects
          ? DEFAULT_WINTER.particles
          : null;
    buildParticles(nextParticles);

    snowPlaneEnabled = Boolean(
      winterEffects && nextParticles && (nextParticles.kind || "snow") === "snow",
    );
    const prevAlphaMap = snowfallMat.alphaMap;
    if (snowPlaneEnabled && coverComposite) {
      const area = (nextParticles && nextParticles.area) || DEFAULT_WINTER.snowArea;
      snowfallMat.alphaMap = makeTexture(createSnowMaskCanvas(coverComposite, area), maxAnisotropy, false);
    } else {
      snowfallMat.alphaMap = null;
    }
    if (prevAlphaMap) prevAlphaMap.dispose();
    snowfallMat.needsUpdate = true;
    snowfallMesh.visible = snowPlaneEnabled;

    // Warm window / candle / lantern glow.
    const nextGlow =
      layout.glow !== undefined ? layout.glow : winterEffects ? DEFAULT_WINTER.glow : null;
    if (nextGlow && Array.isArray(nextGlow.at)) {
      const glowHex = parseColor(nextGlow.color, 0xffd27a);
      glowActive = true;
      glowBaseIntensity = nextGlow.intensity ?? 0.68;
      glowFlicker = nextGlow.flicker !== false;
      glowSpriteMat.color.setHex(glowHex);
      const gx = (nextGlow.at[0] / coverW) * CARD_W;
      const gy = (0.5 - nextGlow.at[1] / coverH) * CARD_H;
      glowSprite.position.set(gx, gy, CARD_THICKNESS + 0.045);
      const gs = (nextGlow.size ?? 0.5) * 1.05;
      glowSprite.scale.set(gs, gs, 1);
      glowSprite.visible = true;
      glowLight.color.setHex(glowHex);
      glowLight.intensity = glowBaseIntensity;
      glowLight.position.set(gx, gy, CARD_THICKNESS + 0.35);
    } else {
      glowActive = false;
      glowSprite.visible = false;
      glowLight.intensity = 0;
    }

    // Force geometry bow re-sync if switched while open/animating.
    lastAngle = Number.NaN;
    lastBend = Number.NaN;

    if (isSwitch) {
      releasedImpulse = Math.max(releasedImpulse, 0.42);
      glowFlare = Math.max(glowFlare, 0.55);
      greeted = false;
    }
  }

  /* Load initial template before first render. */
  await applyTemplate(currentStyle, currentCard, { isSwitch: false });

  /* Golden sparkle burst. */
  const burstCount = reducedMotion ? 24 : 110;
  const burstPositions = new Float32Array(burstCount * 3);
  const burstVelocities = new Float32Array(burstCount * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPositions, 3));
  const sparkleTex = createSparkleTexture();
  const burstMat = new THREE.PointsMaterial({
    size: 0.17,
    color: 0xe6ac3c,
    map: sparkleTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstParticles = new THREE.Points(burstGeo, burstMat);
  scene.add(burstParticles);

  let burstTimer = 0;
  function triggerBurst(origin) {
    if (reducedMotion) return;
    burstTimer = origin ? 1.05 : 1.5;
    const posAttr = burstGeo.getAttribute("position");
    const spread = origin ? 0.08 : 1;
    for (let i = 0; i < burstCount; i += 1) {
      posAttr.setXYZ(
        i,
        (origin ? origin.x : 0) + (Math.random() - 0.5) * 0.5 * spread,
        (origin ? origin.y : 0) + (Math.random() - 0.5) * 2.4 * spread,
        (origin ? origin.z : 0.35) + Math.random() * 0.3 * spread,
      );
      const angle = Math.random() * Math.PI * 2;
      const speed = (0.8 + Math.random() * 2.1) * (origin ? 0.42 : 1);
      burstVelocities[i * 3] = Math.cos(angle) * speed;
      burstVelocities[i * 3 + 1] = Math.sin(angle) * speed * 0.75 + 0.4;
      burstVelocities[i * 3 + 2] = (Math.random() - 0.15) * 1.5;
    }
    posAttr.needsUpdate = true;
  }

  /* Camera + framing. */
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
  let stage = fitStage(CARD_W, CARD_H, CAMERA_FOV, 1);
  const raycaster = new THREE.Raycaster();
  const rayNdc = new THREE.Vector2();

  /* Bend buffers for the panels. */
  const bends = {
    cover: captureBendBuffers(frontGeo),
    right: captureBendBuffers(rightGeo),
    sheet: captureBendBuffers(sheetGeo),
  };

  function applyTilt(x, y) {
    const nx = Math.min(1, Math.max(-1, Number.isFinite(x) ? x : 0));
    const ny = Math.min(1, Math.max(-1, Number.isFinite(y) ? y : 0));
    tiltX = ny * 0.6;
    tiltY = nx * 0.9;
  }

  function raycastCard(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    rayNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(2 * ((clientY - rect.top) / rect.height)) + 1,
    );
    raycaster.setFromCamera(rayNdc, camera);
    return raycaster.intersectObjects([coverMesh, sheetMesh, rightMesh], false).length > 0;
  }

  function raycastCover(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    rayNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(2 * ((clientY - rect.top) / rect.height)) + 1,
    );
    raycaster.setFromCamera(rayNdc, camera);
    const hits = raycaster.intersectObject(coverMesh, false);
    const hit = hits.find((h) => h.face);
    if (!hit) return null;
    return {
      point: hit.point,
      local: coverMesh.worldToLocal(hit.point.clone()),
    };
  }

  function pageRectVars() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const v = new THREE.Vector3();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of [
      [-CARD_W / 2, CARD_H / 2],
      [CARD_W / 2, CARD_H / 2],
      [CARD_W / 2, -CARD_H / 2],
      [-CARD_W / 2, -CARD_H / 2],
    ]) {
      v.set(cx, cy, 0);
      rightMesh.localToWorld(v);
      v.project(camera);
      const px = ((v.x + 1) / 2) * canvas.clientWidth;
      const py = ((1 - v.y) / 2) * canvas.clientHeight;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
    const style = parent.style;
    style.setProperty("--page-x", `${Math.round(minX)}px`);
    style.setProperty("--page-y", `${Math.round(minY)}px`);
    style.setProperty("--page-w", `${Math.round(maxX - minX)}px`);
    style.setProperty("--page-h", `${Math.round(maxY - minY)}px`);
  }

  function resize() {
    const parent = canvas.parentElement;
    const w = Math.max(
      1,
      (parent ? parent.clientWidth : 0) || canvas.clientWidth || window.innerWidth,
    );
    const h = Math.max(
      1,
      (parent ? parent.clientHeight : 0) || canvas.clientHeight || window.innerHeight,
    );
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    stage = fitStage(CARD_W, CARD_H, CAMERA_FOV, w / h);
    camera.updateProjectionMatrix();
  }

  function layoutCard(dt) {
    const wasStill = hinge.v === 0 && layoutSpring.v === 0;
    hinge = stepHinge(hinge, openTarget * OPEN_MAX, dt, hingeParams);
    layoutSpring = stepSpring(layoutSpring, openTarget > 0.5 ? 1 : 0, LAYOUT_SPRING, dt);
    const angle = hinge.x;
    const progress = THREE.MathUtils.clamp(angle / OPEN_MAX, 0, 1);

    const bowMix = Math.sin(Math.min(Math.PI, angle / OPEN_MAX) * Math.PI);
    const bend = BOW_AMP * bowMix;
    if (wasStill && bend === 0 && lastBend === 0 && angle === lastAngle) return progress;
    lastBend = bend;
    lastAngle = angle;

    frontPivot.rotation.y = -angle;
    applyBow(frontGeo, CARD_W, bend, bends.cover);
    for (const lm of lifted) applyBow(lm.geometry, CARD_W, bend, lm.bend);
    applyBow(rightGeo, CARD_W, bend * 0.35, bends.right);
    applyBow(sheetGeo, SHEET_W, bend * 0.35, bends.sheet);

    const shade = 1 - 0.45 * bowMix;
    insideLeft.color.setRGB(1, 1, 1).multiplyScalar(shade);
    insideRightBase.color.setRGB(1, 1, 1).multiplyScalar(1 - 0.28 * (1 - shade));

    center.position.x = (-CARD_W / 2) * (1 - layoutSpring.x);

    const footLeft = Math.min(0, CARD_W * Math.cos(angle));
    const footW = CARD_W - footLeft;
    shadowPlane.position.x =
      center.position.x + (footLeft + CARD_W) / 2 + CARD_SHADOW_OFFSET.x;
    shadowPlane.scale.set(
      (footW + CARD_W * (CARD_SHADOW_PAD_X - 1)) / (CARD_W * CARD_SHADOW_PAD_X),
      1,
      1,
    );
    return progress;
  }

  function frame(now) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    elapsed += dt;

    if (!greeted && !reducedMotion && elapsed > 0.45 && liveSpec && liveRt) {
      greeted = true;
      if (liveSpec.greet && liveSpec.greet.length) {
        kickMovers(liveRt, liveSpec.greet, 0.75);
      }
    }

    const progress = layoutCard(dt);
    const openFade = 1 - Math.min(1, progress * 1.4);

    if (!dragging && (orbitVX !== 0 || orbitVY !== 0)) {
      const decay = Math.exp(-COAST_DAMPING * dt);
      const step = (1 - decay) / COAST_DAMPING;
      orbitY = THREE.MathUtils.clamp(
        orbitY + orbitVX * ORBIT_PER_PX.yaw * step,
        -ORBIT_LIMIT.yaw,
        ORBIT_LIMIT.yaw,
      );
      orbitX = THREE.MathUtils.clamp(
        orbitX + orbitVY * ORBIT_PER_PX.pitch * step,
        -ORBIT_LIMIT.pitch,
        ORBIT_LIMIT.pitch,
      );
      orbitVX *= decay;
      orbitVY *= decay;
      if (Math.hypot(orbitVX, orbitVY) < 5) {
        orbitVX = 0;
        orbitVY = 0;
      }
    }

    const windDecay = Math.exp(-dt * 4.5);
    wind *= windDecay;
    sweepWind.x *= windDecay;
    sweepWind.y *= windDecay;
    glowFlare = Math.max(0, glowFlare - dt * 1.25);

    const floatFactor = openFade * motion;
    const floatY = Math.sin(elapsed * 1.15) * 0.016 * floatFactor;
    const floatRotZ = Math.sin(elapsed * 0.8) * 0.004 * floatFactor;
    const baseRotX = 0.012 * openFade;
    const baseRotY = -0.035 * openFade;

    const targetRotX = baseRotX + tiltX + orbitX + hoverY * 0.06 * openFade;
    const targetRotY = baseRotY + tiltY + orbitY + hoverX * 0.08 * openFade;
    const ease = 1 - Math.exp(-dt * 8);
    outer.position.y += (floatY - outer.position.y) * ease;
    outer.rotation.x += (targetRotX - outer.rotation.x) * ease;
    outer.rotation.y += (targetRotY - outer.rotation.y) * ease;
    outer.rotation.z += (floatRotZ - outer.rotation.z) * ease;

    keyTarget.position.x = THREE.MathUtils.lerp(
      keyTarget.position.x,
      (hoverX + orbitY * 0.4) * 1.2,
      1 - Math.exp(-dt * 4),
    );
    keyTarget.position.y = THREE.MathUtils.lerp(
      keyTarget.position.y,
      (-hoverY - orbitX * 0.4) * 0.9,
      1 - Math.exp(-dt * 4),
    );

    const targetLamp = pointerOver && progress < 0.4 ? lampWanted : 0;
    hoverLamp.intensity = THREE.MathUtils.lerp(
      hoverLamp.intensity,
      targetLamp,
      1 - Math.exp(-dt * 8),
    );

    const zTarget = THREE.MathUtils.lerp(stage.closedZ, stage.openZ, layoutSpring.x);
    camera.position.x = 0;
    camera.position.z += (zTarget - camera.position.z) * Math.min(1, dt * 8);
    camera.position.y = stage.camYPerZ * camera.position.z;

    if (liveRt && !reducedMotion && progress < 0.95) {
      stepLive(liveRt, dt * motion, wind);
      moverShader.writePose(liveRt);
    }

    if (glowActive) {
      const flick =
        reducedMotion || !glowFlicker
          ? 1
          : 1 +
            Math.sin(elapsed * 5.2) * 0.07 +
            Math.sin(elapsed * 13.7) * 0.04 +
            Math.sin(elapsed * 1.9) * 0.05;
      const flare = 1 + glowFlare * 1.6;
      glowLight.intensity = glowBaseIntensity * flick * flare * (0.15 + 0.85 * openFade);
      glowSprite.visible = progress < 0.7;
      glowSpriteMat.opacity = Math.min(1, 0.68 * flick * flare * (0.2 + 0.8 * openFade));
    }

    if (cardParticles && particleSpec) {
      cardParticles.points.visible = progress < 0.9;
      cardParticles.points.material.opacity =
        (particleSpec.opacity ?? (particleSpec.kind === "gold" ? 0.85 : 0.92)) * openFade;
      cardParticles.update(dt, elapsed, particleBounds, sweepWind, motion);
    }
    if (snowPlaneEnabled) {
      snowfallMat.opacity = 0.9 * openFade;
      snowfallMesh.visible = progress < 0.9;
      if (!reducedMotion) {
        snowfallTex.offset.y = (snowfallTex.offset.y - dt * 0.02) % 1;
      }
    } else {
      snowfallMesh.visible = false;
    }

    const impulse = releasedImpulse;
    releasedImpulse = Math.max(0, releasedImpulse - dt * 1.8);
    if (!reducedMotion) {
      for (const lm of lifted) {
        lm.impulse = Math.max(lm.impulse, impulse * 0.6);
        const bob = Math.sin(elapsed * 2.1 + lm.phase) * (lm.bob + lm.impulse * 0.015);
        lm.mesh.position.z = bob;
        lm.impulse = Math.max(0, lm.impulse - dt * 2.4);
      }
    }

    if (burstTimer > 0) {
      burstTimer = Math.max(0, burstTimer - dt);
      const bAttr = burstGeo.getAttribute("position");
      for (let i = 0; i < burstCount; i += 1) {
        const bx = bAttr.getX(i) + burstVelocities[i * 3] * dt;
        const by = bAttr.getY(i) + burstVelocities[i * 3 + 1] * dt;
        const bz = bAttr.getZ(i) + burstVelocities[i * 3 + 2] * dt;
        burstVelocities[i * 3 + 1] -= 0.75 * dt;
        bAttr.setXYZ(i, bx, by, bz);
      }
      bAttr.needsUpdate = true;
      burstMat.opacity = Math.min(0.95, burstTimer / 1.05);
    } else {
      burstMat.opacity = 0;
    }

    lampGate.update(hoverLamp, camera);
    renderer.render(scene, camera);
    pageRectVars();
    rafId = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);
  const resizeObserver =
    canvas.parentElement && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(resize)
      : null;
  if (resizeObserver && canvas.parentElement) resizeObserver.observe(canvas.parentElement);

  const warmTarget = new THREE.WebGLRenderTarget(1, 1);
  const prevRT = renderer.getRenderTarget();
  renderer.setRenderTarget(warmTarget);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(prevRT);
  await compiled;
  warmTarget.dispose();

  camera.position.set(0, stage.camYPerZ * stage.closedZ, stage.closedZ);
  rafId = requestAnimationFrame((t) => {
    lastT = t;
    frame(t);
  });

  return {
    /** Live-update inside text, font, and ink without recreating WebGL. */
    async updateText(nextCard) {
      currentCard = { ...currentCard, ...nextCard };
      await rebuildSheetText(currentCard);
    },

    /** Full template switch: reloads cover artwork, raised 3D layers, baked relief/foil, glow, particles & motifs. */
    async setStyle(styleSpec, nextCard) {
      const targetStyle = styleSpec || getStyleById(nextCard?.style);
      await applyTemplate(targetStyle, nextCard, { isSwitch: true });
    },

    setOpen(open) {
      const next = open ? 1 : 0;
      if (next === 1 && openTarget === 0) {
        triggerBurst();
        orbitX = 0;
        orbitY = 0;
        orbitVX = 0;
        orbitVY = 0;
      }
      openTarget = next;
    },

    setTilt(x, y) {
      applyTilt(x, y);
    },

    setPointer(clientX, clientY, over, vxPx = 0, vyPx = 0) {
      pointerOver = Boolean(over);
      if (!pointerOver) {
        hoverX = 0;
        hoverY = 0;
        lampWanted = 0;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        hoverX = THREE.MathUtils.clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        hoverY = THREE.MathUtils.clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      }
      if (Number.isFinite(vxPx)) {
        wind = THREE.MathUtils.clamp(wind + vxPx * 0.0011, -1, 1);
        sweepWind.x = THREE.MathUtils.clamp(sweepWind.x + vxPx * 0.005, -4, 4);
      }
      if (Number.isFinite(vyPx)) {
        sweepWind.y = THREE.MathUtils.clamp(sweepWind.y - vyPx * 0.005, -4, 4);
      }
      const hit = raycastCover(clientX, clientY);
      if (hit) {
        const inCenter = center.worldToLocal(hit.point.clone());
        hoverLamp.position.set(inCenter.x, inCenter.y, CARD_THICKNESS + 0.52);
        lampWanted = 1.65;
      } else {
        lampWanted = 0;
      }
    },

    setOrbit(rotX, rotY, isDragging = true) {
      dragging = Boolean(isDragging);
      orbitX = THREE.MathUtils.clamp(Number.isFinite(rotX) ? rotX : 0, -ORBIT_LIMIT.pitch, ORBIT_LIMIT.pitch);
      orbitY = THREE.MathUtils.clamp(Number.isFinite(rotY) ? rotY : 0, -ORBIT_LIMIT.yaw, ORBIT_LIMIT.yaw);
      if (dragging) {
        orbitVX = 0;
        orbitVY = 0;
      }
    },

    getOrbit() {
      return { x: orbitX, y: orbitY };
    },

    releaseOrbit(vxPx = 0, vyPx = 0) {
      dragging = false;
      orbitVX = THREE.MathUtils.clamp(Number.isFinite(vxPx) ? vxPx : 0, -1800, 1800);
      orbitVY = THREE.MathUtils.clamp(Number.isFinite(vyPx) ? vyPx : 0, -1800, 1800);
      releasedImpulse = Math.max(
        releasedImpulse,
        THREE.MathUtils.clamp(Math.hypot(orbitVX, orbitVY) / 1400, 0, 0.7),
      );
    },

    hitCard(clientX, clientY) {
      return raycastCard(clientX, clientY);
    },

    tapAt(clientX, clientY) {
      if (openTarget > 0.5 || !liveSpec || !liveRt) return false;
      const hit = raycastCover(clientX, clientY);
      if (!hit) return false;
      const px = coverLocalToPx(hit.local, coverW, coverH);
      const res = resolveLiveTap(liveSpec, px.x, px.y);
      if (res.kind === "glow") {
        glowFlare = 1;
        if (liveSpec.glowKick) kickMovers(liveRt, liveSpec.glowKick, 1.15);
        releasedImpulse = Math.max(releasedImpulse, 0.45);
        triggerBurst(hit.point);
        return true;
      }
      if (res.kind === "tap") {
        if (res.tap.kick) kickMovers(liveRt, res.tap.kick, 1.1);
        if (res.tap.lift) releasedImpulse = Math.max(releasedImpulse, 0.55);
        if (res.tap.sparkle) {
          const loc = coverPxToLocal(res.tap.sparkle, coverW, coverH);
          const pt = coverMesh.localToWorld(new THREE.Vector3(loc.x, loc.y, CARD_THICKNESS + 0.06));
          triggerBurst(pt);
        } else {
          triggerBurst(hit.point);
        }
        return true;
      }
      return false;
    },

    resize,

    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      if (resizeObserver) resizeObserver.disconnect();
      disposeCurrentLifted();
      disposeCurrentParticles();
      for (const t of coverReliefOwned) t.dispose();
      frontGeo.dispose();
      rightGeo.dispose();
      sheetGeo.dispose();
      snowfallMesh.geometry.dispose();
      snowfallMat.alphaMap && snowfallMat.alphaMap.dispose();
      snowfallMat.dispose();
      snowfallTex.dispose();
      glowTex.dispose();
      glowSpriteMat.dispose();
      glowLight.dispose();
      burstGeo.dispose();
      burstMat.dispose();
      sparkleTex.dispose();
      hoverLamp.dispose();
      shadowPlane.geometry.dispose();
      shadowMat.dispose();
      for (const m of [edge, cover, insideLeft, insideRightBase, insideRightSheet, back]) {
        m.dispose();
      }
      paperNormalTex.dispose();
      shadowTex.dispose();
      cover.map && cover.map.dispose();
      insideLeft.map && insideLeft.map.dispose();
      insideRightBase.map && insideRightBase.map.dispose();
      back.map && back.map.dispose();
      insideRightSheet.map && insideRightSheet.map.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      outer.removeFromParent();
      const parent = canvas.parentElement;
      if (parent) {
        for (const k of ["--page-x", "--page-y", "--page-w", "--page-h"]) {
          parent.style.removeProperty(k);
        }
      }
    },
  };
}

/* ── Helpers ── */

function pixelsToCanvas(pixels) {
  const size = Math.round(Math.sqrt(pixels.length / 4));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.putImageData(new ImageData(pixels, size, size), 0, 0);
  return canvas;
}

function makeGlowCanvas() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2 - 4);
    g.addColorStop(0, "rgba(255, 245, 200, 0.95)");
    g.addColorStop(0.28, "rgba(255, 208, 110, 0.55)");
    g.addColorStop(0.62, "rgba(255, 180, 75, 0.16)");
    g.addColorStop(1, "rgba(255, 180, 75, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return canvas;
}

function createRoomEnvironment() {
  const envScene = new THREE.Scene();
  const geometry = new THREE.BoxGeometry();
  geometry.deleteAttribute("uv");
  const roomMaterial = new THREE.MeshStandardMaterial({ side: THREE.BackSide });
  const boxMaterial = new THREE.MeshStandardMaterial();
  const mainLight = new THREE.PointLight(0xffffff, 900, 28, 2);
  mainLight.position.set(0.418, 16.199, 0.3);
  envScene.add(mainLight);
  const room = new THREE.Mesh(geometry, roomMaterial);
  room.position.set(-0.757, 13.219, 0.717);
  room.scale.set(31.713, 28.305, 28.591);
  envScene.add(room);
  const boxes = [
    [-10.906, 2.009, 1.846, 0, -0.195, 2.328, 7.905, 4.651],
    [-5.607, -0.754, -0.758, 0, 0.994, 1.97, 1.534, 3.955],
    [6.167, 0.857, 7.803, 0, 0.561, 3.927, 6.285, 3.687],
    [-2.017, 0.018, 6.124, 0, 0.333, 2.002, 4.566, 2.062],
    [2.291, -0.756, -2.621, 0, -0.286, 1.546, 1.552, 1.496],
    [-2.193, -0.369, -5.547, 0, 0.516, 3.875, 3.482, 2.982],
  ];
  for (const b of boxes) {
    const box = new THREE.Mesh(geometry, boxMaterial);
    box.position.set(b[0], b[1], b[2]);
    box.rotation.set(b[3], b[4], 0);
    box.scale.set(b[5], b[6], b[7]);
    envScene.add(box);
  }
  const lights = [
    [-16.116, 14.37, 8.208, 0.1, 2.428, 2.739, 50],
    [-16.109, 18.021, -8.207, 0.1, 2.425, 2.751, 50],
    [14.904, 12.198, -1.832, 0.15, 4.265, 6.331, 17],
    [-0.462, 8.89, 14.52, 4.38, 5.441, 0.088, 43],
    [3.235, 11.486, -12.541, 2.5, 2.0, 0.1, 20],
    [0, 20, 0, 1, 0.1, 1, 100],
  ];
  for (const l of lights) {
    const light = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    light.material.color.setScalar(l[6]);
    light.position.set(l[0], l[1], l[2]);
    light.scale.set(l[3], l[4], l[5]);
    envScene.add(light);
  }
  const softboxes = [
    [-4.2, 4.8, 13.8, 11.0, 8.0, 0.2, 0xfff8ec, 6.5],
    [3.8, 1.4, 14.2, 10.0, 7.5, 0.2, 0xfffaf2, 3.2],
  ];
  for (const s of softboxes) {
    const panel = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(s[6]).multiplyScalar(s[7]) }),
    );
    panel.position.set(s[0], s[1], s[2]);
    panel.scale.set(s[3], s[4], s[5]);
    envScene.add(panel);
  }
  return envScene;
}
