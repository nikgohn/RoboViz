import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import {
  computeForwardKinematics,
  createBaseWorldMatrix,
  createDHMatrix,
} from '@/lib/kinematics';
import { ViewportFallback2D } from './ViewportFallback2D';
import type { CameraPreset } from '@/types/robot';

/**
 * Attempts to construct a Three.js WebGLRenderer, falling back to software-friendly
 * parameters before returning null when WebGL is unavailable in the browser.
 */
export function createSafeWebGLRenderer(
  factory: (opts: THREE.WebGLRendererParameters) => THREE.WebGLRenderer = (opts) =>
    new THREE.WebGLRenderer(opts),
): THREE.WebGLRenderer | null {
  const attempts: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'high-performance' },
    { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
  ];

  for (const opts of attempts) {
    try {
      return factory(opts);
    } catch {
      // Try next fallback configuration
    }
  }
  return null;
}

function createTextSprite(
  text: string,
  color: string,
  bgColor: string,
  borderColor?: string,
  fontSize = 26,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
  const metrics = ctx.measureText(text);
  const padX = 14;
  const padY = 8;
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = Math.ceil(fontSize + padY * 2);

  // Rounded pill background
  const r = 8;
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(1, 1, canvas.width - 2, canvas.height - 2, r);
  ctx.fill();

  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  texture.minFilter = THREE.LinearFilter;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 999;
  const scaleFactor = 0.003;
  sprite.scale.set(canvas.width * scaleFactor, canvas.height * scaleFactor, 1);
  return sprite;
}

function createFrameAxes(scale: number, index: number, isDark: boolean): THREE.Group {
  const group = new THREE.Group();
  const arrowHeadLen = scale * 0.18;
  const arrowHeadWidth = scale * 0.09;

  group.add(
    new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      scale,
      0xef4444,
      arrowHeadLen,
      arrowHeadWidth,
    ),
  );
  group.add(
    new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
      scale,
      0x22c55e,
      arrowHeadLen,
      arrowHeadWidth,
    ),
  );
  group.add(
    new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 0),
      scale,
      0x38bdf8,
      arrowHeadLen,
      arrowHeadWidth,
    ),
  );

  const bg = isDark ? 'rgba(15, 18, 24, 0.85)' : 'rgba(255, 255, 255, 0.88)';
  const labelOffset = scale * 1.15;

  const sx = createTextSprite(`X${index}`, '#f87171', bg, 'rgba(248,113,113,0.45)', 22);
  sx.position.set(labelOffset, 0, 0);
  group.add(sx);

  const sy = createTextSprite(`Y${index}`, '#4ade80', bg, 'rgba(74,222,128,0.45)', 22);
  sy.position.set(0, labelOffset, 0);
  group.add(sy);

  const sz = createTextSprite(`Z${index}`, '#38bdf8', bg, 'rgba(56,189,248,0.45)', 22);
  sz.position.set(0, 0, labelOffset);
  group.add(sz);

  return group;
}

function createGripper(): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.78,
    roughness: 0.28,
  });
  const fingerMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.22,
  });
  const tcpMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Flange collar
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 28), bodyMat);
  flange.rotation.x = Math.PI / 2;
  flange.position.z = 0.04;
  group.add(flange);

  // Crossbar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.06), bodyMat);
  bar.position.z = 0.1;
  group.add(bar);

  // Two parallel jaws
  const jawGeom = new THREE.BoxGeometry(0.032, 0.05, 0.17);
  const jaw1 = new THREE.Mesh(jawGeom, fingerMat);
  jaw1.position.set(0.085, 0, 0.19);
  group.add(jaw1);

  const jaw2 = new THREE.Mesh(jawGeom, fingerMat);
  jaw2.position.set(-0.085, 0, 0.19);
  group.add(jaw2);

  // Glowing TCP dot
  const tcp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 16), tcpMat);
  tcp.position.set(0, 0, 0.26);
  group.add(tcp);

  return group;
}

function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => m?.dispose());
    } else if (child instanceof THREE.Sprite) {
      child.material.map?.dispose();
      child.material.dispose();
    }
  });
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [4.2, 3.2, 4.4], target: [0, 1.0, 0] },
  top: { pos: [0.01, 6.8, 0.01], target: [0, 0.6, 0] },
  front: { pos: [0, 1.6, 5.8], target: [0, 1.0, 0] },
  side: { pos: [5.8, 1.6, 0], target: [0, 1.0, 0] },
};

export function RobotViewport() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const project = useActiveProject();
  const theme = useRobotStore((s) => s.theme);
  const showAxes = useRobotStore((s) => s.showAxes);
  const showLinkCoordinates = useRobotStore((s) => s.showLinkCoordinates);
  const showTrajectory = useRobotStore((s) => s.showTrajectory);
  const trajectoryPoints = useRobotStore((s) => s.trajectoryPoints);
  const appendTrajectoryPoint = useRobotStore((s) => s.appendTrajectoryPoint);
  const ikTarget = useRobotStore((s) => s.ikTarget);
  const ikTargetVisible = useRobotStore((s) => s.ikTargetVisible);
  const cameraCommand = useRobotStore((s) => s.cameraCommand);
  const highlightedLinkIndex = useRobotStore((s) => s.highlightedLinkIndex);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const robotGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);
  const targetGroupRef = useRef<THREE.Group | null>(null);
  const trailLineRef = useRef<THREE.Line | null>(null);
  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  // 1. Mount WebGL scene ONCE (never unmounts across tabs)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.05,
      500,
    );
    camera.position.set(4.2, 3.2, 4.4);
    cameraRef.current = camera;

    const renderer = createSafeWebGLRenderer();
    if (!renderer) {
      setWebglUnavailable(true);
      return;
    }

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1), false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.65;
    controls.maxDistance = 40;
    controls.minDistance = 0.8;
    controls.target.set(0, 1.0, 0);
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });
    controlsRef.current = controls;

    // 3-point CAD Studio lighting
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
    keyLight.position.set(6, 10, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    const d = 6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-6, 4, -6);
    scene.add(rimLight);

    // Floor shadow plane
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.ShadowMaterial({ opacity: 0.22 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.002;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // Grid container (re-colored on theme change)
    const gridGroup = new THREE.Group();
    scene.add(gridGroup);
    gridGroupRef.current = gridGroup;

    // Robot container
    const robotGroup = new THREE.Group();
    robotGroup.name = 'robot';
    scene.add(robotGroup);
    robotGroupRef.current = robotGroup;

    // IK Target marker group
    const targetGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      }),
    );
    targetGroup.add(core, halo);
    targetGroup.visible = false;
    scene.add(targetGroup);
    targetGroupRef.current = targetGroup;

    // Trajectory trail line
    const trailGeom = new THREE.BufferGeometry();
    const trailMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    const trailLine = new THREE.Line(trailGeom, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine);
    trailLineRef.current = trailLine;

    // Sync canvas & camera aspect ratio on every frame (handles CSS transitions,
    // tab switches, mobile->desktop resizes, and DPR changes with zero stretching)
    let lastWidth = 0;
    let lastHeight = 0;
    let lastDpr = 0;
    const syncSize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w > 0 && h > 0 && (w !== lastWidth || h !== lastHeight || dpr !== lastDpr)) {
        lastWidth = w;
        lastHeight = h;
        lastDpr = dpr;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
      }
    };
    syncSize();

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      syncSize();
      const t = clock.getElapsedTime();

      if (targetGroup.visible) {
        halo.rotation.y = t * 0.9;
        const pulse = 1 + Math.sin(t * 4) * 0.08;
        halo.scale.setScalar(pulse);
      }

      if (cameraGoalRef.current) {
        camera.position.lerp(cameraGoalRef.current.pos, 0.12);
        controls.target.lerp(cameraGoalRef.current.target, 0.12);
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.02 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.02
        ) {
          camera.position.copy(cameraGoalRef.current.pos);
          controls.target.copy(cameraGoalRef.current.target);
          cameraGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. Sync Theme (background, fog, CAD floor grid)
  useEffect(() => {
    const scene = sceneRef.current;
    const gridGroup = gridGroupRef.current;
    if (!scene || !gridGroup) return;

    const isDark = theme === 'dark';
    const bgHex = isDark ? 0x090b0f : 0xeef2f6;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.032);

    while (gridGroup.children.length) {
      const child = gridGroup.children[0];
      disposeObjectTree(child);
      gridGroup.remove(child);
    }

    const majorGrid = new THREE.GridHelper(
      20,
      20,
      isDark ? 0x2a3447 : 0x94a3b8,
      isDark ? 0x181e2a : 0xcbd5e1,
    );
    gridGroup.add(majorGrid);

    const fineGrid = new THREE.GridHelper(
      20,
      80,
      isDark ? 0x141923 : 0xdbe4ee,
      isDark ? 0x11151e : 0xe2e8f0,
    );
    fineGrid.position.y = -0.001;
    gridGroup.add(fineGrid);

    if (trailLineRef.current) {
      (trailLineRef.current.material as THREE.LineBasicMaterial).color.setHex(
        isDark ? 0x38bdf8 : 0x0284c7,
      );
    }
  }, [theme]);

  // 3. Camera preset animation
  useEffect(() => {
    if (!cameraCommand) return;
    const preset = CAMERA_PRESETS[cameraCommand.preset];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
  }, [cameraCommand]);

  // 4. Sync IK target marker (transformed from base frame to Three.js world frame)
  useEffect(() => {
    const targetGroup = targetGroupRef.current;
    if (!targetGroup) return;
    targetGroup.visible = ikTargetVisible;
    if (ikTargetVisible) {
      const baseWorld = createBaseWorldMatrix(project.baseOrientation);
      const worldPos = new THREE.Vector3(ikTarget.x, ikTarget.y, ikTarget.z).applyMatrix4(
        baseWorld,
      );
      targetGroup.position.copy(worldPos);
    }
  }, [ikTarget, ikTargetVisible, project.baseOrientation]);

  // 5. Rebuild robot geometry when links/orientation/display toggles change
  useEffect(() => {
    const robotGroup = robotGroupRef.current;
    if (!robotGroup) return;

    while (robotGroup.children.length) {
      const child = robotGroup.children[0];
      disposeObjectTree(child);
      robotGroup.remove(child);
    }

    const isDark = theme === 'dark';

    // Apply Z-up base orientation
    const baseEuler = new THREE.Euler(
      THREE.MathUtils.degToRad(project.baseOrientation.x - 90),
      THREE.MathUtils.degToRad(project.baseOrientation.y),
      THREE.MathUtils.degToRad(project.baseOrientation.z),
      'XYZ',
    );
    robotGroup.setRotationFromEuler(baseEuler);

    // Materials
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e2532,
      metalness: 0.72,
      roughness: 0.35,
    });
    const baseAccentMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.5,
      roughness: 0.3,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.25,
    });
    const revoluteMat = new THREE.MeshStandardMaterial({
      color: 0x263142,
      metalness: 0.75,
      roughness: 0.28,
    });
    const prismaticMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.6,
      roughness: 0.32,
    });
    const fixedJointMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.7,
      roughness: 0.4,
    });
    const aLinkMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x38bdf8 : 0x0284c7,
      metalness: 0.48,
      roughness: 0.32,
    });
    const dLinkMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x94a3b8 : 0x64748b,
      metalness: 0.72,
      roughness: 0.26,
    });

    // Pedestal Base (aligned with robot Z-axis)
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 36), baseMat);
    pedestal.rotation.x = Math.PI / 2;
    pedestal.position.z = -0.06;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    robotGroup.add(pedestal);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.015, 12, 48), baseAccentMat);
    ring.position.z = -0.01;
    robotGroup.add(ring);

    let currentMatrix = new THREE.Matrix4();

    if (showAxes) {
      robotGroup.add(createFrameAxes(0.75, 0, isDark));
    }

    const coordBg = isDark ? 'rgba(15, 18, 24, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    const coordText = isDark ? '#e2e8f0' : '#0f172a';
    const coordBorder = isDark ? 'rgba(56,189,248,0.4)' : 'rgba(2,132,199,0.4)';

    if (showLinkCoordinates) {
      const sprite = createTextSprite('(0.00, 0.00, 0.00)', coordText, coordBg, coordBorder, 18);
      sprite.position.set(0, 0, -0.28);
      robotGroup.add(sprite);
    }

    project.links.forEach((p, index) => {
      const totalTheta = p.theta + p.thetaOffset;
      const totalD = p.d + p.dOffset;
      const dhMatrix = createDHMatrix(p.a, p.alpha, totalD, totalTheta);

      const prevMatrix = currentMatrix.clone();
      currentMatrix = currentMatrix.clone().multiply(dhMatrix);

      const startPoint = new THREE.Vector3().setFromMatrixPosition(prevMatrix);
      const endPoint = new THREE.Vector3().setFromMatrixPosition(currentMatrix);

      // Per-link container so we can highlight individual links in 3D without rebuilding geometry
      const linkContainer = new THREE.Group();
      linkContainer.userData = { linkIndex: index, isPrismatic: p.dIsVariable };

      // Joint actuator housing at prevMatrix (aligned along Z_{i-1})
      const jointGroup = new THREE.Group();
      jointGroup.applyMatrix4(prevMatrix);

      if (p.dIsVariable) {
        // Prismatic housing (box collar with amber accents)
        const housing = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.22, 0.26),
          prismaticMat.clone(),
        );
        housing.castShadow = true;
        jointGroup.add(housing);
      } else if (!p.thetaIsFixed) {
        // Revolute cylinder along local Z
        const housing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.26, 28),
          revoluteMat.clone(),
        );
        housing.rotation.x = Math.PI / 2;
        housing.castShadow = true;
        jointGroup.add(housing);

        const cap1 = new THREE.Mesh(
          new THREE.TorusGeometry(0.142, 0.014, 10, 32),
          baseAccentMat.clone(),
        );
        cap1.position.z = 0.1;
        const cap2 = cap1.clone();
        cap2.position.z = -0.1;
        jointGroup.add(cap1, cap2);
      } else {
        // Fixed hub
        const hub = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 24, 24),
          fixedJointMat.clone(),
        );
        hub.castShadow = true;
        jointGroup.add(hub);
      }
      linkContainer.add(jointGroup);

      // Intermediate matrix after Rot_z(theta) * Trans_z(d)
      const visMatrixNoAlpha = new THREE.Matrix4()
        .multiply(new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(totalTheta)))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, totalD));
      const offsetEndMatrix = prevMatrix.clone().multiply(visMatrixNoAlpha);
      const offsetEndPoint = new THREE.Vector3().setFromMatrixPosition(offsetEndMatrix);

      // d link (along Z_{i-1})
      if (Math.abs(totalD) > 0.001) {
        const vec = new THREE.Vector3().subVectors(offsetEndPoint, startPoint);
        const len = vec.length();
        const radius = p.dIsVariable ? 0.055 : 0.072;
        const geom = new THREE.CylinderGeometry(radius, radius, len, 24);
        const mesh = new THREE.Mesh(geom, dLinkMat.clone());
        mesh.position.copy(startPoint).addScaledVector(vec, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.clone().normalize());
        mesh.castShadow = true;
        linkContainer.add(mesh);
      }

      // a link (along X_i)
      if (Math.abs(p.a) > 0.001) {
        const vec = new THREE.Vector3().subVectors(endPoint, offsetEndPoint);
        const len = vec.length();
        const geom = new THREE.CylinderGeometry(0.082, 0.092, len, 28);
        const mesh = new THREE.Mesh(geom, aLinkMat.clone());
        mesh.position.copy(offsetEndPoint).addScaledVector(vec, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.clone().normalize());
        mesh.castShadow = true;
        linkContainer.add(mesh);

        // Corner elbow sphere if both d and a exist
        if (Math.abs(totalD) > 0.001) {
          const elbow = new THREE.Mesh(
            new THREE.SphereGeometry(0.098, 20, 20),
            revoluteMat.clone(),
          );
          elbow.position.copy(offsetEndPoint);
          elbow.castShadow = true;
          linkContainer.add(elbow);
        }
      }

      robotGroup.add(linkContainer);

      if (showAxes) {
        const axes = createFrameAxes(0.65, index + 1, isDark);
        axes.applyMatrix4(currentMatrix);
        robotGroup.add(axes);
      }

      if (showLinkCoordinates) {
        const txt = `(${endPoint.x.toFixed(2)}, ${endPoint.y.toFixed(2)}, ${endPoint.z.toFixed(2)})`;
        const sprite = createTextSprite(txt, coordText, coordBg, coordBorder, 18);
        sprite.position.copy(endPoint).add(new THREE.Vector3(0, -0.26, 0.28));
        robotGroup.add(sprite);
      }
    });

    // End-effector gripper
    const gripper = createGripper();
    gripper.applyMatrix4(currentMatrix);
    robotGroup.add(gripper);

    // Record end-effector world position into trajectory trail
    const fk = computeForwardKinematics(project.links, project.baseOrientation);
    appendTrajectoryPoint([
      fk.endEffectorWorld.x,
      fk.endEffectorWorld.y,
      fk.endEffectorWorld.z,
    ]);
  }, [
    project.links,
    project.baseOrientation,
    showAxes,
    showLinkCoordinates,
    theme,
    appendTrajectoryPoint,
  ]);

  // 6. Highlight hovered/focused link in 3D without rebuilding geometry
  useEffect(() => {
    const robotGroup = robotGroupRef.current;
    if (!robotGroup) return;

    robotGroup.children.forEach((child) => {
      const linkIdx = child.userData?.linkIndex;
      if (typeof linkIdx !== 'number') return;

      const isHighlighted = highlightedLinkIndex === linkIdx;
      const hasAnyHighlight = highlightedLinkIndex !== null;
      const isPrismatic = Boolean(child.userData?.isPrismatic);

      child.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial) {
          if (isHighlighted) {
            node.material.emissive.setHex(isPrismatic ? 0xf59e0b : 0x38bdf8);
            node.material.emissiveIntensity = 0.55;
            node.material.opacity = 1;
            node.material.transparent = false;
          } else if (hasAnyHighlight) {
            node.material.emissive.setHex(0x000000);
            node.material.emissiveIntensity = 0;
            node.material.transparent = true;
            node.material.opacity = 0.42;
          } else {
            node.material.emissive.setHex(0x000000);
            node.material.emissiveIntensity = 0;
            node.material.transparent = false;
            node.material.opacity = 1;
          }
          node.material.needsUpdate = true;
        }
      });
    });
  }, [highlightedLinkIndex, project.links, project.baseOrientation, theme]);

  // 7. Sync trajectory line
  useEffect(() => {
    const line = trailLineRef.current;
    if (!line) return;
    line.visible = showTrajectory && trajectoryPoints.length >= 2;
    if (!line.visible) return;

    const positions = new Float32Array(trajectoryPoints.length * 3);
    for (let i = 0; i < trajectoryPoints.length; i++) {
      positions[i * 3] = trajectoryPoints[i][0];
      positions[i * 3 + 1] = trajectoryPoints[i][1];
      positions[i * 3 + 2] = trajectoryPoints[i][2];
    }
    line.geometry.dispose();
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    line.geometry = geom;
  }, [showTrajectory, trajectoryPoints]);

  if (webglUnavailable) {
    return <ViewportFallback2D />;
  }

  return <div ref={mountRef} className="w-full h-full select-none touch-none" />;
}
