/**
 * <abp-avatar-3d> — Zero-build ES Module 3D Web Component for ABP Runtime View Streams
 *
 * Works out-of-the-box with zero external assets via a stylized procedural 3D
 * articulated humanoid/robot avatar in Three.js, and supports loading any real
 * .vrm model via `src` attribute or `loadVrm(urlOrFile)` using @pixiv/three-vrm.
 *
 * Usage:
 *   <script type="module" src="http://localhost:8787/abp-avatar-3d.js"></script>
 *   <abp-avatar-3d avatar="aria" runtime="ws://localhost:8787" src=""></abp-avatar-3d>
 */

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/+esm";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/GLTFLoader.js/+esm";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js/+esm";
import { VRMLoaderPlugin, VRMUtils } from "https://cdn.jsdelivr.net/npm/@pixiv/three-vrm@3.6.1/+esm";

const BASE_URL = new URL("./", import.meta.url);

const INTENSITY_WEIGHT = { subtle: 0.38, moderate: 0.7, strong: 1.0 };

const EMOTION_STYLE = {
  neutral:       { color: 0x2aa198, vrm: { neutral: 0.4 },                    browTilt: 0.0,   eyeScaleY: 1.0,  smile: 0.12, arousal: 0.25 },
  joy:           { color: 0x38d9a9, vrm: { happy: 1.0 },                      browTilt: -0.15, eyeScaleY: 0.75, smile: 0.95, arousal: 0.85 },
  excitement:    { color: 0x22d3ee, vrm: { happy: 0.85, surprised: 0.35 },    browTilt: -0.22, eyeScaleY: 1.12, smile: 1.0,  arousal: 1.0  },
  amusement:     { color: 0x4ade80, vrm: { happy: 0.8 },                      browTilt: -0.12, eyeScaleY: 0.8,  smile: 0.85, arousal: 0.7  },
  pride:         { color: 0xfbbf24, vrm: { happy: 0.65, relaxed: 0.35 },      browTilt: -0.08, eyeScaleY: 0.92, smile: 0.65, arousal: 0.6  },
  affection:     { color: 0xf472b6, vrm: { happy: 0.7, relaxed: 0.45 },       browTilt: -0.05, eyeScaleY: 0.82, smile: 0.72, arousal: 0.45 },
  interest:      { color: 0x60a5fa, vrm: { relaxed: 0.3, happy: 0.2 },        browTilt: -0.12, eyeScaleY: 1.08, smile: 0.28, arousal: 0.55 },
  serenity:      { color: 0x5eead4, vrm: { relaxed: 0.9 },                    browTilt: -0.04, eyeScaleY: 0.86, smile: 0.4,  arousal: 0.18 },
  surprise:      { color: 0xfacc15, vrm: { surprised: 1.0 },                  browTilt: -0.35, eyeScaleY: 1.28, smile: 0.0,  arousal: 0.95 },
  concern:       { color: 0xfb923c, vrm: { sad: 0.65 },                       browTilt: 0.22,  eyeScaleY: 0.95, smile: -0.45, arousal: 0.5  },
  sadness:       { color: 0x64748b, vrm: { sad: 1.0 },                        browTilt: 0.32,  eyeScaleY: 0.82, smile: -0.75, arousal: 0.15 },
  frustration:   { color: 0xf87171, vrm: { angry: 1.0 },                      browTilt: 0.42,  eyeScaleY: 0.88, smile: -0.6, arousal: 0.9  },
  confusion:     { color: 0xa78bfa, vrm: { surprised: 0.35, angry: 0.2 },     browTilt: 0.18,  eyeScaleY: 1.02, smile: -0.15, arousal: 0.5  },
  embarrassment: { color: 0xfb7185, vrm: { sad: 0.4, happy: 0.25 },           browTilt: 0.16,  eyeScaleY: 0.86, smile: 0.15, arousal: 0.55 },
  boredom:       { color: 0x6b7280, vrm: { relaxed: 0.5, sad: 0.25 },         browTilt: 0.08,  eyeScaleY: 0.72, smile: -0.2, arousal: 0.08 },
  fear:          { color: 0xc084fc, vrm: { surprised: 0.8, sad: 0.5 },        browTilt: 0.28,  eyeScaleY: 1.25, smile: -0.55, arousal: 0.95 },
};

const VRM_EMOTION_KEYS = ["neutral", "happy", "angry", "sad", "relaxed", "surprised"];
const VRM_VISEME_KEYS = ["aa", "ih", "ou", "ee", "oh"];
const POSTURE_MODES = new Set(["standing", "seated", "leaning"]);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

class AbpAvatar3dElement extends HTMLElement {
  static get observedAttributes() {
    return ["avatar", "runtime", "src", "width", "height"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this._ws = null;
    this._reconnectTimer = null;
    this._rafId = 0;
    this._lastTime = 0;
    this._resizeObserver = null;
    this._disposed = false;

    this._snapshot = {
      avatar: "aria",
      state: "idle",
      emotions: [{ quality: "neutral", intensity: "subtle" }],
      attention: "diffuse",
      episode: null,
    };

    this._spatial = {
      gazeX: 0,
      gazeY: 0,
      posture: "standing",
    };

    // Smoothed animation channels
    this._smooth = {
      gazeX: 0,
      gazeY: 0,
      postureY: 0,
      posturePitch: 0,
      color: new THREE.Color(EMOTION_STYLE.neutral.color),
      smile: 0.12,
      browTilt: 0,
      eyeScaleY: 1,
      jawOpen: 0,
      mouthRound: 0,
      armRaiseR: 0,
      armWavePhase: 0,
      pointBlend: 0,
      thinkBlend: 0,
      listenBlend: 0,
      nodPhase: 0,
      vrmEmotions: { neutral: 0, happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0 },
      vrmVisemes: { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 },
    };

    this._blinkTimer = 0;
    this._nextBlinkAt = 2.8;
    this._blinkAmount = 0;
    this._episodeStart = 0;
    this._lastEpisodeKey = "";

    // Three.js objects
    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._controls = null;
    this._lookAtTarget = new THREE.Object3D();
    this._proc = null;
    this._vrm = null;
    this._vrmLoadToken = 0;
    this._gltfLoader = new GLTFLoader();
    this._gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
  }

  get avatarId() {
    return this.getAttribute("avatar") || "aria";
  }

  get runtimeWsBase() {
    const raw = this.getAttribute("runtime");
    if (!raw) {
      const proto = BASE_URL.protocol === "https:" ? "wss:" : "ws:";
      return `${proto}//${BASE_URL.host}`;
    }
    return raw.replace(/^http:/, "ws:").replace(/^https:/, "wss:").replace(/\/$/, "");
  }

  connectedCallback() {
    this._disposed = false;
    this._renderShell();
    this._initScene();
    this._connect();

    const src = (this.getAttribute("src") || "").trim();
    if (src) {
      this.loadVrm(src).catch(() => {});
    }
    this._startLoop();
  }

  disconnectedCallback() {
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
    this._disconnect();
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    this._disposeVrm();
    if (this._controls) {
      this._controls.dispose();
      this._controls = null;
    }
    if (this._renderer) {
      this._renderer.dispose();
      this._renderer = null;
    }
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (!this.isConnected || oldVal === newVal) return;
    if (name === "width" || name === "height") {
      this._applyHostSize();
      return;
    }
    if (name === "avatar" || name === "runtime") {
      this._connect();
      this._updateHud();
      return;
    }
    if (name === "src") {
      const trimmed = (newVal || "").trim();
      if (trimmed) this.loadVrm(trimmed).catch(() => {});
      else this.clearVrm();
    }
  }

  /** Allows host pages to drive the 3D avatar offline or interactively. */
  preview(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return;
    this._applySnapshot({ ...this._snapshot, avatar: this.avatarId, ...snapshot });
  }

  /** Sets spatial parameters: normalized gazeX/gazeY (-1..1) and semantic posture. */
  setSpatial({ gazeX, gazeY, posture } = {}) {
    if (typeof gazeX === "number" && Number.isFinite(gazeX)) {
      this._spatial.gazeX = clamp(gazeX, -1, 1);
    }
    if (typeof gazeY === "number" && Number.isFinite(gazeY)) {
      this._spatial.gazeY = clamp(gazeY, -1, 1);
    }
    if (typeof posture === "string" && POSTURE_MODES.has(posture)) {
      this._spatial.posture = posture;
    }
    this._updateHud();
  }

  /** Loads a real .vrm model from a URL string or a File/Blob object. */
  async loadVrm(urlOrFile) {
    const token = ++this._vrmLoadToken;
    let url = "";
    let revokeAfter = false;

    if (typeof urlOrFile === "string") {
      url = urlOrFile.trim();
    } else if (urlOrFile instanceof Blob) {
      url = URL.createObjectURL(urlOrFile);
      revokeAfter = true;
    } else {
      throw new TypeError("loadVrm expects a URL string or File/Blob");
    }

    if (!url) {
      this.clearVrm();
      return null;
    }

    this._setHudStatus("Loading .vrm…");
    try {
      const gltf = await this._gltfLoader.loadAsync(url);
      if (revokeAfter) URL.revokeObjectURL(url);
      if (this._disposed || token !== this._vrmLoadToken) {
        if (gltf.userData?.vrm) VRMUtils.deepDispose(gltf.userData.vrm.scene);
        return null;
      }

      const vrm = gltf.userData?.vrm;
      if (!vrm) throw new Error("Loaded file does not contain valid VRM data");

      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((obj) => {
        obj.frustumCulled = false;
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      this._disposeVrm();
      this._vrm = vrm;
      if (vrm.lookAt) {
        vrm.lookAt.target = this._lookAtTarget;
      }
      this._scene.add(vrm.scene);
      if (this._proc) this._proc.root.visible = false;

      this._frameVrmCamera(vrm);
      this._updateHud();
      this.dispatchEvent(new CustomEvent("vrm-loaded", { detail: { meta: vrm.meta, vrm } }));
      return vrm;
    } catch (err) {
      if (revokeAfter) URL.revokeObjectURL(url);
      this._setHudStatus(`VRM error: ${err?.message || "load failed"}`);
      this.dispatchEvent(new CustomEvent("vrm-error", { detail: { error: err } }));
      throw err;
    }
  }

  /** Reverts from a loaded .vrm back to the built-in procedural 3D avatar. */
  clearVrm() {
    this._vrmLoadToken++;
    this._disposeVrm();
    if (this._proc) this._proc.root.visible = true;
    this._frameProceduralCamera();
    this._updateHud();
  }

  _disposeVrm() {
    if (!this._vrm) return;
    this._scene?.remove(this._vrm.scene);
    VRMUtils.deepDispose(this._vrm.scene);
    this._vrm = null;
  }

  _applyHostSize() {
    const wAttr = this.getAttribute("width");
    const hAttr = this.getAttribute("height");
    this.style.width = wAttr ? (/^\d+$/.test(wAttr) ? `${wAttr}px` : wAttr) : "";
    this.style.height = hAttr ? (/^\d+$/.test(hAttr) ? `${hAttr}px` : hAttr) : "";
  }

  _renderShell() {
    this._applyHostSize();
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: inline-block;
          width: 360px;
          height: 420px;
          position: relative;
          border-radius: 16px;
          overflow: hidden;
          background: radial-gradient(circle at 50% 38%, #1f273d 0%, #141724 70%, #0f111a 100%);
          border: 1px solid #2e344b;
          user-select: none;
          font-family: system-ui, -apple-system, sans-serif;
        }
        .viewport {
          position: relative;
          width: 100%;
          height: 100%;
        }
        canvas {
          display: block;
          width: 100%;
          height: 100%;
          outline: none;
        }
        .hud {
          position: absolute;
          left: 10px;
          right: 10px;
          top: 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          pointer-events: none;
        }
        .pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(18, 21, 33, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.09);
          backdrop-filter: blur(6px);
          color: #dbe1f1;
          font-size: 11px;
          line-height: 1.2;
        }
        .dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #64748b;
          box-shadow: 0 0 6px currentColor;
        }
        .dot.live { background: #2dd4bf; color: #2dd4bf; }
        .dot.preview { background: #5b8def; color: #5b8def; }
        .hud-bottom {
          position: absolute;
          left: 10px;
          bottom: 10px;
          pointer-events: none;
        }
      </style>
      <div class="viewport" id="vp">
        <div class="hud">
          <span class="pill"><span class="dot preview" id="conn-dot"></span><span id="hud-mode">Procedural 3D</span></span>
          <span class="pill" id="hud-state">idle · neutral</span>
        </div>
        <div class="hud-bottom">
          <span class="pill" id="hud-spatial">standing · gaze (0.0, 0.0)</span>
        </div>
      </div>
    `;
  }

  _setHudStatus(text) {
    const el = this.shadowRoot?.getElementById("hud-mode");
    if (el) el.textContent = text;
  }

  _updateHud() {
    const modeEl = this.shadowRoot?.getElementById("hud-mode");
    const stateEl = this.shadowRoot?.getElementById("hud-state");
    const spatialEl = this.shadowRoot?.getElementById("hud-spatial");
    if (modeEl) {
      if (this._vrm) {
        const title = this._vrm.meta?.name || this._vrm.meta?.title || "VRM Model";
        modeEl.textContent = `VRM · ${title}`;
      } else {
        modeEl.textContent = `Procedural 3D · ${this.avatarId}`;
      }
    }
    if (stateEl) {
      const emo = this._getActiveEmotion().quality;
      const ep = this._snapshot.episode ? ` · ${this._snapshot.episode.name}` : "";
      stateEl.textContent = `${this._snapshot.state} · ${emo}${ep}`;
    }
    if (spatialEl) {
      spatialEl.textContent = `${this._spatial.posture} · gaze (${this._spatial.gazeX.toFixed(1)}, ${this._spatial.gazeY.toFixed(1)})`;
    }
  }

  _initScene() {
    const vp = this.shadowRoot.getElementById("vp");
    const w = vp.clientWidth || 360;
    const h = vp.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    vp.insertBefore(renderer.domElement, vp.firstChild);
    this._renderer = renderer;

    const scene = new THREE.Scene();
    this._scene = scene;
    scene.add(this._lookAtTarget);

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 40);
    this._camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.9;
    controls.maxDistance = 4.5;
    controls.maxPolarAngle = Math.PI * 0.62;
    this._controls = controls;

    // Three-point + hemisphere studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e2235, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(1.8, 2.8, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    fill.position.set(-2.2, 1.4, 1.5);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0x2dd4bf, 0.95);
    rim.position.set(0.2, 2.0, -2.5);
    scene.add(rim);

    // Pedestal floor ring
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 48),
      new THREE.MeshStandardMaterial({ color: 0x171b2a, roughness: 0.75, metalness: 0.2 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.012, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x2aa198, emissive: 0x2aa198, emissiveIntensity: 0.65, roughness: 0.3 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);
    this._pedestalRing = ring;

    this._proc = this._buildProceduralAvatar();
    scene.add(this._proc.root);
    this._frameProceduralCamera();

    this._resizeObserver = new ResizeObserver(() => {
      if (!this._renderer || !this._camera) return;
      const rw = vp.clientWidth || 1;
      const rh = vp.clientHeight || 1;
      this._camera.aspect = rw / rh;
      this._camera.updateProjectionMatrix();
      this._renderer.setSize(rw, rh, false);
    });
    this._resizeObserver.observe(vp);
  }

  _frameProceduralCamera() {
    if (!this._camera || !this._controls) return;
    this._camera.position.set(0, 1.38, 2.05);
    this._controls.target.set(0, 1.18, 0);
    this._controls.update();
  }

  _frameVrmCamera(vrm) {
    if (!this._camera || !this._controls) return;
    const head = vrm.humanoid?.getNormalizedBoneNode("head");
    const hips = vrm.humanoid?.getNormalizedBoneNode("hips");
    const targetPos = new THREE.Vector3(0, 1.25, 0);
    if (head && hips) {
      const headW = new THREE.Vector3();
      const hipsW = new THREE.Vector3();
      head.getWorldPosition(headW);
      hips.getWorldPosition(hipsW);
      targetPos.set(0, hipsW.y * 0.35 + headW.y * 0.65, 0);
      const span = Math.max(0.55, headW.y - hipsW.y);
      this._camera.position.set(0, targetPos.y + 0.08, span * 2.5);
    } else {
      this._camera.position.set(0, 1.3, 1.85);
    }
    this._controls.target.copy(targetPos);
    this._controls.update();
  }

  _buildProceduralAvatar() {
    const root = new THREE.Group();

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6ecf8, roughness: 0.28, metalness: 0.14, clearcoat: 0.6, clearcoatRoughness: 0.2,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x242a3d, roughness: 0.5, metalness: 0.35 });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1020, roughness: 0.08, metalness: 0.2, clearcoat: 1.0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x2aa198, emissive: 0x2aa198, emissiveIntensity: 0.9, roughness: 0.25,
    });
    const faceGlowMat = new THREE.MeshStandardMaterial({
      color: 0x7efce8, emissive: 0x38d9a9, emissiveIntensity: 1.25, roughness: 0.2,
    });

    const hips = new THREE.Group();
    hips.position.y = 0.88;
    root.add(hips);

    // Legs (subtle stylized base pillars so standing/seated posture reads clearly)
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.56, 8, 16), darkMat);
      leg.position.set(side * 0.11, -0.44, 0);
      leg.castShadow = true;
      hips.add(leg);

      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.08, 8, 14), shellMat);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(side * 0.11, -0.8, 0.04);
      foot.castShadow = true;
      hips.add(foot);
    }

    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), darkMat);
    pelvis.scale.set(1.12, 0.72, 0.82);
    pelvis.castShadow = true;
    hips.add(pelvis);

    const spine = new THREE.Group();
    spine.position.y = 0.08;
    hips.add(spine);

    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.18, 20), darkMat);
    abdomen.position.y = 0.09;
    abdomen.castShadow = true;
    spine.add(abdomen);

    const chest = new THREE.Group();
    chest.position.y = 0.22;
    spine.add(chest);

    const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.16, 12, 24), shellMat);
    torsoMesh.scale.set(1.08, 1.0, 0.78);
    torsoMesh.position.y = 0.1;
    torsoMesh.castShadow = true;
    chest.add(torsoMesh);

    // Chest core emblem
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 10, 28), accentMat);
    coreRing.position.set(0, 0.13, 0.145);
    chest.add(coreRing);

    const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), faceGlowMat);
    coreOrb.position.set(0, 0.13, 0.145);
    chest.add(coreOrb);

    // Neck + Head
    const neck = new THREE.Group();
    neck.position.y = 0.27;
    chest.add(neck);

    const neckPost = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.1, 16), darkMat);
    neckPost.position.y = 0.03;
    neck.add(neckPost);

    const head = new THREE.Group();
    head.position.y = 0.12;
    neck.add(head);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.215, 28, 22), shellMat);
    cranium.scale.set(1.02, 1.06, 0.98);
    cranium.position.y = 0.14;
    cranium.castShadow = true;
    head.add(cranium);

    // Visor screen
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.195, 24, 20, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.24, Math.PI * 0.54), visorMat);
    visor.position.set(0, 0.135, 0.032);
    visor.rotation.y = Math.PI / 2;
    head.add(visor);

    // Ear pods + antenna accent
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 18), darkMat);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(side * 0.225, 0.14, 0);
      head.add(pod);

      const podRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 24), accentMat);
      podRing.rotation.y = Math.PI / 2;
      podRing.position.set(side * 0.252, 0.14, 0);
      head.add(podRing);
    }

    // Eyes + Brows inside visor
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0, 0.165, 0.205);
    head.add(eyeGroup);

    const makeEye = (x) => {
      const socket = new THREE.Group();
      socket.position.set(x, 0, 0);
      const eyeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 14), faceGlowMat);
      eyeMesh.scale.set(1.0, 1.15, 0.45);
      socket.add(eyeMesh);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), visorMat);
      pupil.position.z = 0.013;
      socket.add(pupil);

      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.036, 4, 8), faceGlowMat);
      brow.rotation.z = Math.PI / 2;
      brow.position.set(0, 0.045, 0.004);
      socket.add(brow);

      eyeGroup.add(socket);
      return { socket, eyeMesh, pupil, brow };
    };
    const leftEye = makeEye(0.068);
    const rightEye = makeEye(-0.068);

    // Articulated Jaw + Glowing Mouth Bar
    const jaw = new THREE.Group();
    jaw.position.set(0, 0.055, 0.13);
    head.add(jaw);

    const chinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.075), shellMat);
    chinPlate.position.set(0, -0.015, 0.028);
    jaw.add(chinPlate);

    const mouthBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.055, 6, 12), faceGlowMat);
    mouthBar.rotation.z = Math.PI / 2;
    mouthBar.position.set(0, 0.012, 0.072);
    jaw.add(mouthBar);

    // Articulated Arms (side = +1 left, -1 right in character-facing +Z space)
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.235, 0.18, 0);
      chest.add(shoulder);

      const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 14), darkMat);
      shoulder.add(shoulderBall);

      const upperArm = new THREE.Group();
      shoulder.add(upperArm);

      const upperMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.19, 8, 14), shellMat);
      upperMesh.position.y = -0.13;
      upperMesh.castShadow = true;
      upperArm.add(upperMesh);

      const elbow = new THREE.Group();
      elbow.position.y = -0.26;
      upperArm.add(elbow);

      const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.043, 14, 12), accentMat);
      elbow.add(elbowBall);

      const forearm = new THREE.Group();
      elbow.add(forearm);

      const forearmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 8, 14), shellMat);
      forearmMesh.position.y = -0.125;
      forearmMesh.castShadow = true;
      forearm.add(forearmMesh);

      const hand = new THREE.Group();
      hand.position.y = -0.24;
      forearm.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), darkMat);
      palm.scale.set(0.85, 1.15, 0.72);
      hand.add(palm);

      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.045, 6, 10), shellMat);
      finger.position.set(0, -0.055, 0.01);
      hand.add(finger);

      return { shoulder, upperArm, elbow, forearm, hand };
    };

    const leftArm = makeArm(1);
    const rightArm = makeArm(-1);

    return {
      root, hips, spine, chest, neck, head,
      eyeGroup, leftEye, rightEye, jaw, mouthBar,
      leftArm, rightArm,
      accentMat, faceGlowMat,
    };
  }

  _connect() {
    this._disconnect();
    const dot = this.shadowRoot?.getElementById("conn-dot");
    try {
      const url = `${this.runtimeWsBase}/view?avatar=${encodeURIComponent(this.avatarId)}`;
      const ws = new WebSocket(url);
      this._ws = ws;
      ws.onopen = () => {
        if (this._ws !== ws) return;
        dot?.classList.remove("preview");
        dot?.classList.add("live");
      };
      ws.onmessage = (e) => {
        if (this._ws !== ws) return;
        try {
          const msg = JSON.parse(e.data);
          if (msg.snapshot) this._applySnapshot(msg.snapshot);
        } catch {
          // ignore malformed view frame
        }
      };
      ws.onclose = () => {
        if (this._ws !== ws) return;
        dot?.classList.remove("live");
        dot?.classList.add("preview");
        this._reconnectTimer = setTimeout(() => this._connect(), 2500);
      };
      ws.onerror = () => {
        dot?.classList.remove("live");
        dot?.classList.add("preview");
      };
    } catch {
      dot?.classList.remove("live");
      dot?.classList.add("preview");
    }
  }

  _disconnect() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
      this._ws = null;
    }
  }

  _applySnapshot(snapshot) {
    this._snapshot = snapshot;
    if (snapshot.spatial) {
      this.setSpatial(snapshot.spatial);
    }
    const epKey = snapshot.episode ? `${snapshot.episode.kind}:${snapshot.episode.name}` : "";
    if (epKey && epKey !== this._lastEpisodeKey) {
      this._episodeStart = performance.now() * 0.001;
    }
    this._lastEpisodeKey = epKey;
    this._updateHud();
  }

  _getActiveEmotion() {
    const list = this._snapshot.emotions;
    if (!Array.isArray(list) || list.length === 0) {
      return { quality: "neutral", intensity: "subtle" };
    }
    return list[list.length - 1];
  }

  _startLoop() {
    this._lastTime = performance.now() * 0.001;
    const tick = (nowMs) => {
      if (this._disposed) return;
      this._rafId = requestAnimationFrame(tick);
      const now = nowMs * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, now - this._lastTime));
      this._lastTime = now;

      this._stepAnimation(now, dt);
      this._controls?.update();
      this._renderer?.render(this._scene, this._camera);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _stepAnimation(now, dt) {
    const s = this._snapshot;
    const emo = this._getActiveEmotion();
    const style = EMOTION_STYLE[emo.quality] || EMOTION_STYLE.neutral;
    const intensity = INTENSITY_WEIGHT[emo.intensity] ?? 0.7;

    // 1. Blinking state machine
    this._blinkTimer += dt;
    if (this._blinkTimer >= this._nextBlinkAt) {
      const p = (this._blinkTimer - this._nextBlinkAt) / 0.16;
      if (p >= 1) {
        this._blinkAmount = 0;
        this._blinkTimer = 0;
        this._nextBlinkAt = 2.6 + Math.random() * 2.2;
      } else {
        this._blinkAmount = Math.sin(p * Math.PI);
      }
    } else {
      this._blinkAmount = 0;
    }

    // 2. Attention + Spatial Gaze target
    const diffuseDriftX = s.attention === "diffuse" ? Math.sin(now * 0.45) * 0.22 : 0;
    const diffuseDriftY = s.attention === "diffuse" ? Math.cos(now * 0.35) * 0.1 : 0;
    const targetGazeX = clamp(this._spatial.gazeX + diffuseDriftX, -1, 1);
    const targetGazeY = clamp(this._spatial.gazeY + diffuseDriftY, -1, 1);
    this._smooth.gazeX = damp(this._smooth.gazeX, targetGazeX, 8, dt);
    this._smooth.gazeY = damp(this._smooth.gazeY, targetGazeY, 8, dt);

    // Move 3D LookAt target in front of avatar face
    this._lookAtTarget.position.set(
      this._smooth.gazeX * 1.15,
      1.42 + this._smooth.gazeY * 0.65,
      2.2
    );

    // 3. Semantic posture targets
    let tgtPostureY = 0;
    let tgtPosturePitch = 0;
    if (this._spatial.posture === "seated") {
      tgtPostureY = -0.22;
      tgtPosturePitch = -0.03;
    } else if (this._spatial.posture === "leaning") {
      tgtPostureY = -0.03;
      tgtPosturePitch = 0.16;
    }
    if (s.state === "listening" && this._spatial.posture === "standing") {
      tgtPosturePitch += 0.06;
    }
    if (emo.quality === "sadness" || emo.quality === "boredom") {
      tgtPosturePitch += 0.08 * intensity;
    }
    this._smooth.postureY = damp(this._smooth.postureY, tgtPostureY, 6, dt);
    this._smooth.posturePitch = damp(this._smooth.posturePitch, tgtPosturePitch, 6, dt);

    // 4. Episode & State blends
    const epName = s.episode?.name || "";
    const isWave = epName === "wave" || epName === "greeting";
    const isPoint = epName === "point";
    const isNod = epName === "nod";
    const isThink = s.state === "thinking" && !isWave && !isPoint;
    const isSpeaking = s.state === "speaking";

    this._smooth.armRaiseR = damp(this._smooth.armRaiseR, isWave ? 1 : 0, 8, dt);
    this._smooth.pointBlend = damp(this._smooth.pointBlend, isPoint ? 1 : 0, 8, dt);
    this._smooth.thinkBlend = damp(this._smooth.thinkBlend, isThink ? 1 : 0, 6, dt);
    this._smooth.listenBlend = damp(this._smooth.listenBlend, s.state === "listening" ? 1 : 0, 6, dt);
    if (isWave) this._smooth.armWavePhase += dt * 7.2;
    if (isNod) this._smooth.nodPhase += dt * 9.5;

    // 5. Speech mouth/jaw modulation
    const jawTgt = isSpeaking
      ? clamp(0.28 + 0.34 * Math.sin(now * 13.5) + 0.22 * Math.sin(now * 21.7) + 0.14 * Math.cos(now * 7.3), 0.06, 1.0)
      : (emo.quality === "surprise" || emo.quality === "fear" ? 0.32 * intensity : 0);
    this._smooth.jawOpen = damp(this._smooth.jawOpen, jawTgt, 20, dt);

    // 6. Emotion color & expression interpolation
    const targetColor = new THREE.Color(style.color);
    this._smooth.color.lerp(targetColor, 1 - Math.exp(-6 * dt));
    this._smooth.smile = damp(this._smooth.smile, style.smile * intensity, 7, dt);
    this._smooth.browTilt = damp(this._smooth.browTilt, style.browTilt * intensity, 7, dt);
    this._smooth.eyeScaleY = damp(this._smooth.eyeScaleY, 1 + (style.eyeScaleY - 1) * intensity, 8, dt);

    if (this._pedestalRing) {
      this._pedestalRing.material.color.copy(this._smooth.color);
      this._pedestalRing.material.emissive.copy(this._smooth.color);
    }

    // 7. Apply to active avatar renderer
    if (this._vrm) {
      this._animateVrm(this._vrm, now, dt, style, intensity, isSpeaking, isWave, isPoint, isNod, isThink);
    } else if (this._proc) {
      this._animateProcedural(this._proc, now, dt, style, intensity, isSpeaking, isWave, isPoint, isNod, isThink);
    }
  }

  _animateProcedural(p, now, dt, style, intensity, isSpeaking, isWave, isPoint, isNod, isThink) {
    const sm = this._smooth;
    const breathFreq = 1.65 + style.arousal * 0.9;
    const breath = Math.sin(now * breathFreq);

    // Colors
    p.accentMat.color.copy(sm.color);
    p.accentMat.emissive.copy(sm.color);
    p.faceGlowMat.color.copy(sm.color).lerp(new THREE.Color(0xffffff), 0.35);
    p.faceGlowMat.emissive.copy(sm.color);
    p.faceGlowMat.emissiveIntensity = 1.05 + (isSpeaking ? sm.jawOpen * 0.55 : breath * 0.15);

    // Posture & breathing
    p.root.position.y = sm.postureY;
    p.spine.rotation.x = sm.posturePitch + breath * 0.014;
    p.chest.scale.set(1 + breath * 0.016, 1 + breath * 0.012, 1 + breath * 0.028);

    // Head tracking + state expressions
    const nodOffset = isNod ? Math.sin(sm.nodPhase) * 0.18 : 0;
    const speakBob = isSpeaking ? Math.sin(now * 5.2) * 0.035 : 0;
    const thinkTilt = sm.thinkBlend * 0.22;
    const headYaw = sm.gazeX * 0.42 + (isThink ? -0.14 : 0);
    const headPitch = -sm.gazeY * 0.28 + nodOffset + speakBob - sm.thinkBlend * 0.08 + (this._snapshot.state === "listening" ? 0.05 : 0);

    p.head.rotation.y = damp(p.head.rotation.y, headYaw, 9, dt);
    p.head.rotation.x = damp(p.head.rotation.x, headPitch, 9, dt);
    p.head.rotation.z = damp(p.head.rotation.z, thinkTilt - sm.gazeX * 0.07, 8, dt);

    // Eye tracking + blinking + emotion brow/eye shape
    const blinkScale = Math.max(0.08, 1 - this._blinkAmount * 0.92);
    const eyeH = Math.max(0.1, sm.eyeScaleY * blinkScale);
    for (const [idx, eye] of [p.leftEye, p.rightEye].entries()) {
      const sign = idx === 0 ? 1 : -1;
      eye.eyeMesh.scale.y = 1.15 * eyeH;
      eye.pupil.position.x = sm.gazeX * 0.014;
      eye.pupil.position.y = sm.gazeY * 0.012;
      eye.pupil.visible = blinkScale > 0.25;
      eye.brow.rotation.z = Math.PI / 2 + sm.browTilt * sign;
      eye.brow.position.y = 0.045 - Math.abs(sm.browTilt) * 0.012;
    }

    // Jaw & mouth animation
    p.jaw.position.y = 0.055 - sm.jawOpen * 0.022;
    p.jaw.rotation.x = sm.jawOpen * 0.22;
    p.mouthBar.scale.set(1.0 + sm.jawOpen * 0.45, 1.0 - Math.abs(sm.smile) * 0.25, 1.0 + sm.smile * 0.35);
    p.mouthBar.rotation.x = sm.smile * 0.35;

    // Left arm (subtle breathing sway + conversational gesture + surprise lift)
    const surpriseLift = (this._getActiveEmotion().quality === "surprise" || this._getActiveEmotion().quality === "fear") ? 0.35 * intensity : 0;
    const speakSwingL = isSpeaking ? Math.sin(now * 3.4) * 0.14 : 0;
    p.leftArm.upperArm.rotation.z = damp(p.leftArm.upperArm.rotation.z, 0.12 + breath * 0.02 + surpriseLift, 8, dt);
    p.leftArm.upperArm.rotation.x = damp(p.leftArm.upperArm.rotation.x, -0.06 - speakSwingL, 8, dt);
    p.leftArm.forearm.rotation.x = damp(p.leftArm.forearm.rotation.x, -0.22 - Math.abs(speakSwingL) * 0.8 - surpriseLift, 8, dt);

    // Right arm (wave / point / think / conversational speaking / idle)
    const waveWeight = sm.armRaiseR;
    const pointWeight = sm.pointBlend;
    const thinkWeight = sm.thinkBlend * (1 - Math.max(waveWeight, pointWeight));
    const idleWeight = Math.max(0, 1 - waveWeight - pointWeight - thinkWeight);

    const speakSwingR = isSpeaking ? Math.cos(now * 3.8) * 0.16 : 0;
    const tgtRUpperZ =
      idleWeight * (-0.12 - breath * 0.02 - surpriseLift) +
      waveWeight * (-2.35 + Math.sin(sm.armWavePhase) * 0.15) +
      pointWeight * (-0.12) +
      thinkWeight * (-0.35);
    const tgtRUpperX =
      idleWeight * (-0.06 - speakSwingR) +
      waveWeight * (-0.25) +
      pointWeight * (-1.35) +
      thinkWeight * (-0.95);
    const tgtRForearmX =
      idleWeight * (-0.22 - Math.abs(speakSwingR) * 0.8 - surpriseLift) +
      waveWeight * (-0.55) +
      pointWeight * (-0.08) +
      thinkWeight * (-1.55);
    const tgtRForearmZ =
      waveWeight * (Math.sin(sm.armWavePhase) * 0.42) +
      thinkWeight * (0.45);

    p.rightArm.upperArm.rotation.z = damp(p.rightArm.upperArm.rotation.z, tgtRUpperZ, 10, dt);
    p.rightArm.upperArm.rotation.x = damp(p.rightArm.upperArm.rotation.x, tgtRUpperX, 10, dt);
    p.rightArm.forearm.rotation.x = damp(p.rightArm.forearm.rotation.x, tgtRForearmX, 10, dt);
    p.rightArm.forearm.rotation.z = damp(p.rightArm.forearm.rotation.z, tgtRForearmZ, 10, dt);
  }

  _animateVrm(vrm, now, dt, style, intensity, isSpeaking, isWave, isPoint, isNod, isThink) {
    const sm = this._smooth;
    const em = vrm.expressionManager;

    // 1. Emotions -> vrm.expressionManager
    if (em) {
      const targets = style.vrm || {};
      for (const key of VRM_EMOTION_KEYS) {
        const tgt = (targets[key] || 0) * intensity;
        sm.vrmEmotions[key] = damp(sm.vrmEmotions[key], tgt, 8, dt);
        em.setValue(key, sm.vrmEmotions[key]);
      }

      // Blinking
      em.setValue("blink", this._blinkAmount);

      // Speaking -> VRM visemes (aa, ih, ou, ee, oh)
      const activeVisemeIdx = isSpeaking ? Math.floor((now * 7.5 + Math.sin(now * 3.1) * 1.4) % VRM_VISEME_KEYS.length) : -1;
      for (let i = 0; i < VRM_VISEME_KEYS.length; i++) {
        const vk = VRM_VISEME_KEYS[i];
        const tgt = isSpeaking && i === activeVisemeIdx ? sm.jawOpen * 0.78 : 0;
        sm.vrmVisemes[vk] = damp(sm.vrmVisemes[vk], tgt, 18, dt);
        em.setValue(vk, sm.vrmVisemes[vk]);
      }
    }

    // 2. Humanoid procedural breathing, posture, head, and arms
    const hum = vrm.humanoid;
    if (hum) {
      const breath = Math.sin(now * (1.6 + style.arousal * 0.8));
      const hips = hum.getNormalizedBoneNode("hips");
      const spine = hum.getNormalizedBoneNode("spine");
      const chest = hum.getNormalizedBoneNode("chest") || hum.getNormalizedBoneNode("upperChest");
      const neck = hum.getNormalizedBoneNode("neck");
      const head = hum.getNormalizedBoneNode("head");

      vrm.scene.position.y = sm.postureY;
      if (hips) {
        hips.rotation.x = damp(hips.rotation.x, sm.posturePitch * 0.2, 6, dt);
      }
      if (spine) {
        spine.rotation.x = damp(spine.rotation.x, sm.posturePitch * 0.55 + breath * 0.015, 6, dt);
      }
      if (chest) {
        chest.rotation.x = damp(chest.rotation.x, sm.posturePitch * 0.45 + breath * 0.025, 6, dt);
      }
      if (neck) {
        const nodOffset = isNod ? Math.sin(sm.nodPhase) * 0.14 : 0;
        neck.rotation.y = damp(neck.rotation.y, sm.gazeX * 0.25, 8, dt);
        neck.rotation.x = damp(neck.rotation.x, -sm.gazeY * 0.18 + nodOffset, 8, dt);
        neck.rotation.z = damp(neck.rotation.z, sm.thinkBlend * 0.16, 7, dt);
      }
      if (head && isSpeaking) {
        head.rotation.x = damp(head.rotation.x, Math.sin(now * 5.0) * 0.03, 10, dt);
      }

      // Arms from VRM T-pose (+X = left arm, -X = right arm)
      const lUpper = hum.getNormalizedBoneNode("leftUpperArm");
      const lLower = hum.getNormalizedBoneNode("leftLowerArm");
      const rUpper = hum.getNormalizedBoneNode("rightUpperArm");
      const rLower = hum.getNormalizedBoneNode("rightLowerArm");

      const speakSwing = isSpeaking ? Math.sin(now * 3.5) * 0.12 : 0;
      if (lUpper) {
        lUpper.rotation.z = damp(lUpper.rotation.z, -1.22 - breath * 0.02, 8, dt);
        lUpper.rotation.y = damp(lUpper.rotation.y, -0.08 - Math.abs(speakSwing) * 0.5, 8, dt);
      }
      if (lLower) {
        lLower.rotation.y = damp(lLower.rotation.y, -0.25 - Math.abs(speakSwing), 8, dt);
      }

      const waveW = sm.armRaiseR;
      const pointW = sm.pointBlend;
      const thinkW = sm.thinkBlend * (1 - Math.max(waveW, pointW));
      const idleW = Math.max(0, 1 - waveW - pointW - thinkW);

      if (rUpper) {
        const tgtZ =
          idleW * (1.22 + breath * 0.02) +
          waveW * (-0.55 + Math.sin(sm.armWavePhase) * 0.12) +
          pointW * (0.15) +
          thinkW * (0.65);
        const tgtY =
          idleW * (0.08 + Math.abs(speakSwing) * 0.5) +
          waveW * (0.35) +
          pointW * (1.35) +
          thinkW * (1.05);
        rUpper.rotation.z = damp(rUpper.rotation.z, tgtZ, 9, dt);
        rUpper.rotation.y = damp(rUpper.rotation.y, tgtY, 9, dt);
      }
      if (rLower) {
        const tgtY =
          idleW * (0.25 + Math.abs(speakSwing)) +
          waveW * (1.35 + Math.sin(sm.armWavePhase) * 0.32) +
          pointW * (0.08) +
          thinkW * (1.55);
        rLower.rotation.y = damp(rLower.rotation.y, tgtY, 9, dt);
      }
    }

    // 3. Update VRM internal systems (lookAt, expressions, springBones, humanoid)
    vrm.update(dt);
  }
}

if (!customElements.get("abp-avatar-3d")) {
  customElements.define("abp-avatar-3d", AbpAvatar3dElement);
}

export { AbpAvatar3dElement };
