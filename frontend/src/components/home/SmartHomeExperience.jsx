import { BedDouble, Fan, Lightbulb, Power, Snowflake, Sparkles, Tv, Wind } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import bedroomInterior from "../../assets/images/smart-bedroom-v3.webp";
import hallInterior from "../../assets/images/smart-hall-v2.webp";
import acBedroomFlap from "../../assets/images/ac-bedroom-flap-closed.png";
import acBedroomFlapCover from "../../assets/images/ac-bedroom-flap-cover.png";
import acBedroomOutlet from "../../assets/images/ac-bedroom-outlet.png";
import acHallFlap from "../../assets/images/ac-hall-flap-closed.png";
import acHallFlapCover from "../../assets/images/ac-hall-flap-cover.png";
import acHallOutlet from "../../assets/images/ac-hall-outlet.png";
import smartTvVideo from "../../assets/video/smart-tv-landscape.webm";

const FAN_DEGREES_PER_SECOND = [0, 26, 62, 116, 184, 268];
const roomOptions = {
  hall: { label: "Hall", Icon: Sparkles, image: hallInterior },
  bedroom: { label: "Bedroom", Icon: BedDouble, image: bedroomInterior },
};
const switches = [
  { key: "mainLight", label: "Main light", Icon: Lightbulb }, { key: "ledStrip", label: "LED strip", Icon: Sparkles },
  { key: "fan", label: "Ceiling fan", Icon: Fan }, { key: "tv", label: "Smart TV", Icon: Tv }, { key: "ac", label: "Cooling AC", Icon: Snowflake },
];
const defaultDevices = { mainLight: true, ledStrip: false, fan: false, fanSpeed: 0, tv: false, ac: false };
const SCENE_SIZE = { width: 1680, height: 945 };
// Measured from the native 1680 × 945 source assets: [top-left, top-right, bottom-right, bottom-left].
const TV_SCREEN_CORNERS = {
  hall: [[126, 314], [350, 403], [350, 623], [126, 646]],
  bedroom: [[130, 302], [341, 367], [341, 594], [130, 604]],
};
const APPLIANCE_CALIBRATION = {
  hall: { tv: [[126, 314], [350, 403], [350, 623], [126, 646]], acDisplay: [[1417, 247], [1452, 235], [1452, 250], [1417, 262]], vent: [[1352, 292], [1592, 216]] },
  bedroom: { tv: [[128, 304], [339, 367], [339, 593], [128, 604]], acDisplay: [[1340, 244], [1371, 234], [1371, 247], [1340, 258]], vent: [[1280, 301], [1539, 222]] },
};
const BEDROOM_IMAGE_SIZE = { width: 1586, height: 992 };
// Normalized [top-left, top-right, bottom-right, bottom-left] coordinates
// measured against smart-bedroom-v3.webp's native 1586 × 992 pixels.
const BEDROOM_SCREEN_NORMALIZED_CORNERS = [[0.08259773, 0.30241935], [0.21311475, 0.39112903], [0.21185372, 0.57762097], [0.08007566, 0.59375]];
const BEDROOM_TV_SOURCE_SIZE = { width: 1600, height: 900 };
const BEDROOM_TV_GREEN_CALIBRATION = false;
const HALL_IMAGE_SIZE = { width: 1671, height: 941 };
const HALL_SCREEN_NORMALIZED_CORNERS = [[0.0778, 0.3401], [0.20946, 0.4304], [0.20946, 0.6536], [0.0778, 0.6748]];
const HALL_TV_GREEN_CALIBRATION = false;
const HALL_TV_SOURCE_SIZE = { width: 1600, height: 900 };
const AC_IMAGE_CONFIG = {
  hall: { size: HALL_IMAGE_SIZE, positionY: 0, hinge: [[0.8103, 0.3560], [0.9426, 0.2572]], outlet: [[0.8103, 0.3560], [0.9426, 0.2572], [0.9426, 0.3092], [0.8103, 0.3890]], flapRect: [1338, 188, 255, 190], outletRect: [1338, 222, 255, 160], display: [[0.8430, 0.2370], [0.8790, 0.2250], [0.8800, 0.2600], [0.8440, 0.2730]], flow: [[0.8103, 0.3890], [0.9426, 0.3092]] },
  bedroom: { size: BEDROOM_IMAGE_SIZE, positionY: 0.5, hinge: [[0.8008, 0.3024], [0.9332, 0.2208]], outlet: [[0.8008, 0.3024], [0.9332, 0.2208], [0.9332, 0.2641], [0.8008, 0.3458]], flapRect: [1252, 160, 245, 190], outletRect: [1252, 188, 245, 170], display: [[0.8380, 0.2320], [0.8750, 0.2180], [0.8760, 0.2500], [0.8390, 0.2650]], flow: [[0.8008, 0.3458], [0.9332, 0.2641]] },
};

function getBedroomImageMapping(width, height) {
  const scale = Math.max(width / BEDROOM_IMAGE_SIZE.width, height / BEDROOM_IMAGE_SIZE.height);
  return {
    scale,
    offsetX: (width - BEDROOM_IMAGE_SIZE.width * scale) / 2,
    offsetY: (height - BEDROOM_IMAGE_SIZE.height * scale) / 2,
  };
}

function getRoomImageMapping(size, positionY, width, height) {
  const scale = Math.max(width / size.width, height / size.height);
  return { scale, offsetX: (width - size.width * scale) / 2, offsetY: (height - size.height * scale) * positionY };
}

function createHallProjectiveMatrix(corners, width, height) {
  if (!width || !height) return { visibility: "hidden" };
  const { scale, offsetX, offsetY } = getRoomImageMapping(HALL_IMAGE_SIZE, 0, width, height);
  const points = corners.map(([x, y]) => [offsetX + x * HALL_IMAGE_SIZE.width * scale, offsetY + y * HALL_IMAGE_SIZE.height * scale]);
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = points;
  const dx1 = x1 - x2; const dx2 = x3 - x2; const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2; const dy2 = y3 - y2; const dy3 = y0 - y1 + y2 - y3;
  const denominator = dx1 * dy2 - dx2 * dy1;
  const g = denominator ? (dx3 * dy2 - dx2 * dy3) / denominator : 0;
  const h = denominator ? (dx1 * dy3 - dx3 * dy1) / denominator : 0;
  const a = x1 * (g + 1) - x0; const b = x3 * (h + 1) - x0;
  const d = y1 * (g + 1) - y0; const e = y3 * (h + 1) - y0;
  return { transform: `matrix3d(${a / HALL_TV_SOURCE_SIZE.width}, ${d / HALL_TV_SOURCE_SIZE.width}, 0, ${g / HALL_TV_SOURCE_SIZE.width}, ${b / HALL_TV_SOURCE_SIZE.height}, ${e / HALL_TV_SOURCE_SIZE.height}, 0, ${h / HALL_TV_SOURCE_SIZE.height}, 0, 0, 1, 0, ${x0}, ${y0}, 0, 1)` };
}

function createProjectiveMatrix(corners, width, height, sourceWidth = BEDROOM_TV_SOURCE_SIZE.width, sourceHeight = BEDROOM_TV_SOURCE_SIZE.height) {
  if (!width || !height) return { visibility: "hidden" };
  const { scale, offsetX, offsetY } = getBedroomImageMapping(width, height);
  const points = corners.map(([x, y]) => [offsetX + x * BEDROOM_IMAGE_SIZE.width * scale, offsetY + y * BEDROOM_IMAGE_SIZE.height * scale]);
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = points;
  const dx1 = x1 - x2; const dx2 = x3 - x2; const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2; const dy2 = y3 - y2; const dy3 = y0 - y1 + y2 - y3;
  const denominator = dx1 * dy2 - dx2 * dy1;
  const g = denominator ? (dx3 * dy2 - dx2 * dy3) / denominator : 0;
  const h = denominator ? (dx1 * dy3 - dx3 * dy1) / denominator : 0;
  const a = x1 * (g + 1) - x0; const b = x3 * (h + 1) - x0;
  const d = y1 * (g + 1) - y0; const e = y3 * (h + 1) - y0;
  return {
    transform: `matrix3d(${a / sourceWidth}, ${d / sourceWidth}, 0, ${g / sourceWidth}, ${b / sourceHeight}, ${e / sourceHeight}, 0, ${h / sourceHeight}, 0, 0, 1, 0, ${x0}, ${y0}, 0, 1)`,
  };
}

const fanView = {
  hall: { cameraY: -1.2, cameraZ: 3.4, fov: 32, lookAtY: 0.62 },
  bedroom: { cameraY: -1.15, cameraZ: 3.55, fov: 31, lookAtY: 0.62 },
};

function createBladeGeometry() {
  const blade = new THREE.Shape();
  blade.moveTo(0.12, -0.09);
  blade.lineTo(0.86, -0.14);
  blade.quadraticCurveTo(1.08, -0.12, 1.11, 0.01);
  blade.quadraticCurveTo(1.08, 0.15, 0.86, 0.14);
  blade.lineTo(0.12, 0.09);
  blade.quadraticCurveTo(0.03, 0.04, 0.03, 0);
  blade.quadraticCurveTo(0.03, -0.04, 0.12, -0.09);
  return new THREE.ExtrudeGeometry(blade, { depth: 0.032, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 20 });
}

function SmartCeilingFan({ room, degreesPerSecond, isVisible }) {
  const hostRef = useRef(null);
  const targetSpeedRef = useRef(degreesPerSecond);

  useEffect(() => { targetSpeedRef.current = degreesPerSecond; }, [degreesPerSecond]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const view = fanView[room];
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(view.fov, 1, 0.1, 20);
    camera.position.set(0, view.cameraY, view.cameraZ);
    camera.lookAt(0, view.lookAtY, 0);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.04 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xe4e9e8, roughness: 0.28, metalness: 0.16 });
    const mount = new THREE.Group();
    scene.add(mount);
    const add = (geometry, material, y) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.y = y; mount.add(mesh); return mesh; };
    add(new THREE.CylinderGeometry(0.26, 0.19, 0.11, 40), white, 1.42);
    const canopyLip = add(new THREE.TorusGeometry(0.205, 0.018, 10, 36), trim, 1.37); canopyLip.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 18), white, 1.03);
    add(new THREE.CylinderGeometry(0.13, 0.11, 0.14, 28), white, 0.65);
    add(new THREE.CylinderGeometry(0.32, 0.27, 0.17, 40), white, 0.5);
    const housingBand = add(new THREE.TorusGeometry(0.29, 0.018, 10, 40), trim, 0.5); housingBand.rotation.x = Math.PI / 2;
    const lowerCap = add(new THREE.SphereGeometry(0.235, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), white, 0.39); lowerCap.scale.y = 0.48;

    const rotor = new THREE.Group();
    rotor.position.y = 0.47;
    mount.add(rotor);
    const bladeGeometry = createBladeGeometry();
    for (let index = 0; index < 3; index += 1) {
      const arm = new THREE.Group();
      arm.rotation.y = index * (Math.PI * 2 / 3);
      const blade = new THREE.Mesh(bladeGeometry, white);
      blade.rotation.x = Math.PI / 2;
      blade.position.z = -0.016;
      arm.add(blade);
      rotor.add(arm);
    }
    const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 32), trim);
    rotorHub.position.y = -0.03;
    rotor.add(rotorHub);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xffffff, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-2.5, 3.5, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xf4f8f7, 0.9); fill.position.set(1, -2, 4); scene.add(fill);

    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();
    let frame = 0;
    let previous = performance.now();
    let velocity = 0;
    const render = (now) => {
      const elapsed = Math.min((now - previous) / 1000, 0.06);
      previous = now;
      velocity += (targetSpeedRef.current - velocity) * Math.min(1, elapsed * 5.5);
      rotor.rotation.y += velocity * Math.PI / 180 * elapsed;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    renderer.render(scene, camera);
    if (isVisible) frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      bladeGeometry.dispose();
      white.dispose();
      trim.dispose();
      renderer.dispose();
      host.replaceChildren();
    };
  }, [room, isVisible]);

  return <div ref={hostRef} className={`smart-3d-fan smart-3d-fan--${room}`} aria-hidden="true" />;
}

function BedroomTV({ tvOn, isVisible, bounds }) {
  const videoRef = useRef(null);
  const projectorStyle = useMemo(
    () => createProjectiveMatrix(BEDROOM_SCREEN_NORMALIZED_CORNERS, bounds.width, bounds.height),
    [bounds.height, bounds.width],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video || BEDROOM_TV_GREEN_CALIBRATION) return undefined;
    if (tvOn && isVisible) video.play().catch(() => {});
    else video.pause();
    return undefined;
  }, [isVisible, tvOn]);

  return (
    <div
      className={`smart-bedroom-tv-projector${tvOn ? " is-on" : ""}${BEDROOM_TV_GREEN_CALIBRATION ? " is-calibrating" : ""}`}
      style={projectorStyle}
      aria-hidden="true"
    >
      {BEDROOM_TV_GREEN_CALIBRATION ? <div className="smart-bedroom-tv-calibration" /> : <video ref={videoRef} className="smart-bedroom-tv-video" src={smartTvVideo} muted loop playsInline preload="auto" />}
    </div>
  );
}

function HallTV({ tvOn, isVisible, bounds }) {
  const videoRef = useRef(null);
  const projectorStyle = useMemo(
    () => createHallProjectiveMatrix(HALL_SCREEN_NORMALIZED_CORNERS, bounds.width, bounds.height),
    [bounds.height, bounds.width],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video || HALL_TV_GREEN_CALIBRATION) return undefined;
    if (tvOn && isVisible) video.play().catch(() => {});
    else video.pause();
    return undefined;
  }, [isVisible, tvOn]);

  return (
    <div className={`smart-hall-tv-projector${tvOn ? " is-on" : ""}${HALL_TV_GREEN_CALIBRATION ? " is-calibrating" : ""}`} style={projectorStyle} aria-hidden="true">
      {HALL_TV_GREEN_CALIBRATION ? <div className="smart-hall-tv-calibration" /> : <video ref={videoRef} className="smart-hall-tv-video" src={smartTvVideo} muted loop playsInline preload="auto" />}
    </div>
  );
}

function mapAcPoint([x, y], config, bounds) {
  const { scale, offsetX, offsetY } = getRoomImageMapping(config.size, config.positionY, bounds.width, bounds.height);
  return [offsetX + x * config.size.width * scale, offsetY + y * config.size.height * scale];
}

/* Retired AC-only WebGL renderer. The active renderer below uses the calibrated photo layer.
function createAcPolygon(points, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points.flatMap(([x, y]) => [x, y, 0])), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(geometry, material);
}

function createSourceMappedPolygon(points, sourcePoints, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points.flatMap(([x, y]) => [x, y, 0])), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(sourcePoints.flatMap(([x, y]) => [x, 1 - y])), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(geometry, material);
}

function LegacySmartAC({ room, active, isVisible, bounds }) {
  const hostRef = useRef(null);
  const activeRef = useRef(active);
  const openingRef = useRef(active ? 1 : 0);

  useEffect(() => { activeRef.current = active; }, [active]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !bounds.width || !bounds.height) return undefined;
    const config = AC_IMAGE_CONFIG[room];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(bounds.width, bounds.height, false);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, bounds.width, 0, bounds.height, -10, 10);
    camera.position.z = 5;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x78909c, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-1, -1, 3); scene.add(key);

    const flapPoints = config.flap.map((point) => mapAcPoint(point, config, bounds));
    const outletPoints = config.outlet.map((point) => mapAcPoint(point, config, bounds));
    const sourceImage = new Image();
    const sourceTexture = new THREE.Texture(sourceImage); sourceTexture.colorSpace = THREE.SRGBColorSpace; sourceTexture.minFilter = THREE.LinearFilter; sourceTexture.magFilter = THREE.LinearFilter; sourceTexture.generateMipmaps = false;
    sourceImage.onload = () => {
      sourceTexture.needsUpdate = true;
    };
    sourceImage.src = roomOptions[room].image;
    const outletMaterial = new THREE.MeshBasicMaterial({ map: sourceTexture, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const outletPatch = createSourceMappedPolygon(outletPoints, config.outlet, outletMaterial); outletPatch.position.z = .01; scene.add(outletPatch);
    const hinge = new THREE.Group();
    const hingeCenter = [(flapPoints[0][0] + flapPoints[1][0]) / 2, (flapPoints[0][1] + flapPoints[1][1]) / 2];
    hinge.position.set(hingeCenter[0], hingeCenter[1], 0);
    scene.add(hinge);
    const flapMaterial = new THREE.MeshBasicMaterial({ map: sourceTexture, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
    const flap = createSourceMappedPolygon(flapPoints.map(([x, y]) => [x - hingeCenter[0], y - hingeCenter[1]]), config.flapSource, flapMaterial);
    hinge.add(flap);

    const displayCanvas = document.createElement("canvas"); displayCanvas.width = 192; displayCanvas.height = 80;
    const displayContext = displayCanvas.getContext("2d");
    displayContext.clearRect(0, 0, 192, 80); displayContext.fillStyle = "rgba(29, 47, 44, .96)"; displayContext.font = "700 53px ui-monospace, monospace"; displayContext.fillText("24°", 12, 58);
    const displayTexture = new THREE.CanvasTexture(displayCanvas); displayTexture.colorSpace = THREE.SRGBColorSpace; displayTexture.minFilter = THREE.LinearFilter; displayTexture.magFilter = THREE.LinearFilter; displayTexture.generateMipmaps = false;
    const displayMaterial = new THREE.MeshBasicMaterial({ map: displayTexture, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const display = createAcPolygon(config.display.map((point) => mapAcPoint(point, config, bounds)), displayMaterial); display.position.z = .08; scene.add(display);

    const particleCount = 34; const particleGeometry = new THREE.BufferGeometry(); const particlePositions = new Float32Array(particleCount * 3); const particleMaterial = new THREE.PointsMaterial({ color: 0xe3f7f7, size: .68, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: false }); const airflow = new THREE.Points(particleGeometry, particleMaterial); particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3)); scene.add(airflow);
    const [flowLeft, flowRight] = config.flow.map((point) => mapAcPoint(point, config, bounds));
    let opening = openingRef.current; let frame = 0; let previous = performance.now();
    const draw = (now) => {
      const elapsed = Math.min((now - previous) / 1000, .05); previous = now;
      const target = activeRef.current ? 1 : 0;
      if (reducedMotion) opening = target;
      else opening = THREE.MathUtils.clamp(opening + Math.sign(target - opening) * elapsed / .8, 0, 1);
      openingRef.current = opening;
      const flapAngle = opening * 0.96;
      const flapHeight = (new THREE.Vector2(flapPoints[3][0] - flapPoints[0][0], flapPoints[3][1] - flapPoints[0][1]).length() + new THREE.Vector2(flapPoints[2][0] - flapPoints[1][0], flapPoints[2][1] - flapPoints[1][1]).length()) / 2;
      const drop = opening * flapHeight * 1.35;
      const attribute = flap.geometry.getAttribute("position");
      flapPoints.forEach(([x, y], index) => {
        const isBottom = index > 1;
        attribute.setXYZ(index, x - hingeCenter[0], y - hingeCenter[1] + (isBottom ? drop : 0), isBottom ? opening * .18 : 0);
      });
      attribute.needsUpdate = true;
      hinge.rotation.x = -flapAngle;
      outletMaterial.opacity = opening;
      flapMaterial.opacity = 1;
      displayMaterial.opacity = opening;
      particleMaterial.opacity = opening * .16;
      const flow = particleGeometry.getAttribute("position");
      for (let index = 0; index < particleCount; index += 1) {
        const phase = ((now / 1000 * (.22 + (index % 5) * .035)) + index / particleCount) % 1;
        const across = (index % 11) / 10;
        const startX = flowLeft[0] + (flowRight[0] - flowLeft[0]) * across;
        const startY = flowLeft[1] + (flowRight[1] - flowLeft[1]) * across;
        flow.setXYZ(index, startX + Math.sin(index * 2.7 + phase * 9) * phase * 4, startY + 8 + phase * 66, .04);
      }
      flow.needsUpdate = true;
      renderer.render(scene, camera);
      if (isVisible && (Math.abs(target - opening) > .002 || opening > .002)) frame = requestAnimationFrame(draw);
    };
    renderer.render(scene, camera);
    if (isVisible && (activeRef.current || opening)) frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); outletPatch.geometry.dispose(); outletMaterial.dispose(); flap.geometry.dispose(); flapMaterial.dispose(); sourceTexture.dispose(); display.geometry.dispose(); displayMaterial.dispose(); displayTexture.dispose(); particleGeometry.dispose(); particleMaterial.dispose(); renderer.dispose(); host.replaceChildren(); };
  }, [room, active, isVisible, bounds]);

  return <div ref={hostRef} className="smart-ac-renderer" aria-hidden="true" />;
}

*/

function SmartAC({ room, active, isVisible, bounds, lightOn }) {
  const canvasRef = useRef(null);
  const activeRef = useRef(active);
  const openingRef = useRef(active ? 1 : 0);

  useEffect(() => { activeRef.current = active; }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bounds.width || !bounds.height) return undefined;
    const config = AC_IMAGE_CONFIG[room];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(bounds.width * pixelRatio); canvas.height = Math.round(bounds.height * pixelRatio);
    const context = canvas.getContext("2d");
    const outletImage = new Image(); const flapCoverImage = new Image(); const flapDetailImage = new Image();
    outletImage.src = room === "hall" ? acHallOutlet : acBedroomOutlet;
    flapCoverImage.src = room === "hall" ? acHallFlapCover : acBedroomFlapCover;
    flapDetailImage.src = room === "hall" ? acHallFlap : acBedroomFlap;
    const hingePoints = config.hinge.map((point) => mapAcPoint(point, config, bounds));
    const [flowLeft, flowRight] = config.flow.map((point) => mapAcPoint(point, config, bounds));
    const mapping = getRoomImageMapping(config.size, config.positionY, bounds.width, bounds.height);
    const drawNativeAsset = (image, [x, y, width, height]) => {
      if (!image.complete || !image.naturalWidth) return;
      context.drawImage(image, mapping.offsetX + x * mapping.scale, mapping.offsetY + y * mapping.scale, width * mapping.scale, height * mapping.scale);
    };
    const drawRigidFlap = (image, angle) => {
      if (!image.complete || !image.naturalWidth) return;
      const [left, right] = hingePoints; const length = Math.hypot(right[0] - left[0], right[1] - left[1]);
      const tangent = [(right[0] - left[0]) / length, (right[1] - left[1]) / length]; const normal = [-tangent[1], tangent[0]]; const cosine = Math.cos(angle);
      const a = tangent[0] * tangent[0] + normal[0] * normal[0] * cosine; const b = tangent[0] * tangent[1] + normal[0] * normal[1] * cosine;
      const c = tangent[1] * tangent[0] + normal[1] * normal[0] * cosine; const d = tangent[1] * tangent[1] + normal[1] * normal[1] * cosine;
      const [x, y, width, height] = config.flapRect; const baseX = mapping.offsetX + x * mapping.scale; const baseY = mapping.offsetY + y * mapping.scale;
      context.save(); context.transform(a * mapping.scale, c * mapping.scale, b * mapping.scale, d * mapping.scale, left[0] + a * (baseX - left[0]) + b * (baseY - left[1]), left[1] + c * (baseX - left[0]) + d * (baseY - left[1])); context.drawImage(image, 0, 0, width, height); context.restore();
    };
    let opening = openingRef.current; let frame = 0; let previous = performance.now();
    const draw = (now) => {
      const elapsed = Math.min((now - previous) / 1000, .05); previous = now;
      const target = activeRef.current ? 1 : 0;
      opening = reducedMotion ? target : THREE.MathUtils.clamp(opening + Math.sign(target - opening) * elapsed / .8, 0, 1);
      openingRef.current = opening;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0); context.clearRect(0, 0, bounds.width, bounds.height);
      const easedOpening = opening * opening * (3 - 2 * opening);
      const ambient = 1; const angle = easedOpening * (Math.PI / 3.6);
      if (easedOpening < .999) { drawRigidFlap(flapCoverImage, angle); drawRigidFlap(flapDetailImage, angle); }
      else drawNativeAsset(outletImage, config.outletRect);
      if (easedOpening >= .999) {
        const display = config.display.map((point) => mapAcPoint(point, config, bounds)); const cx = (display[0][0] + display[2][0]) / 2; const cy = (display[0][1] + display[2][1]) / 2;
        context.save(); context.globalAlpha = easedOpening * ambient; context.fillStyle = "#1d2f2c"; context.font = "700 7px ui-monospace, monospace"; context.fillText("24°", cx - 7, cy + 2);
        context.filter = "blur(4px)";
        for (let index = 0; index < 4; index += 1) {
          const phase = ((now / 1900) + index / 4) % 1; const x = flowLeft[0] + (flowRight[0] - flowLeft[0]) * ((index + .5) / 4); const y = flowLeft[1] + (flowRight[1] - flowLeft[1]) * ((index + .5) / 4) + 9 + phase * 38;
          const air = context.createRadialGradient(x, y, 0, x, y, 12 + phase * 9); air.addColorStop(0, "rgba(218,245,245,.14)"); air.addColorStop(1, "rgba(218,245,245,0)"); context.fillStyle = air; context.beginPath(); context.ellipse(x, y, 9 + phase * 5, 17 + phase * 9, .08, 0, Math.PI * 2); context.fill();
        }
        context.restore();
      }
      if (isVisible && (Math.abs(target - opening) > .002 || opening > .002)) frame = requestAnimationFrame(draw);
    };
    const ready = () => { if (!frame && isVisible) frame = requestAnimationFrame(draw); };
    outletImage.addEventListener("load", ready, { once: true }); flapCoverImage.addEventListener("load", ready, { once: true }); flapDetailImage.addEventListener("load", ready, { once: true });
    if (isVisible) frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [room, active, isVisible, bounds, lightOn]);

  return <div className="smart-ac-renderer" aria-hidden="true"><canvas ref={canvasRef} /></div>;
}

/* Retired appliance compositor (not mounted). TV and AC now render in isolated components above.
function SmartApplianceRenderer({ room, tvOn, acOn, isVisible, bounds }) {
  const hostRef = useRef(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !bounds.width || !bounds.height) return undefined;
    const calibration = APPLIANCE_CALIBRATION[room];
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(bounds.width, bounds.height, false);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(90, 1, .01, 10);
    scene.add(camera);
    const video = room === "hall" ? document.createElement("video") : null;
    if (video) {
      video.src = smartTvVideo; video.muted = true; video.loop = true; video.playsInline = true; video.preload = "auto";
      video.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
      video.addEventListener("loadeddata", () => { host.dataset.tvReady = String(video.readyState); });
      host.appendChild(video);
    }
    const videoTexture = video ? new THREE.VideoTexture(video) : null;
    if (videoTexture) videoTexture.colorSpace = THREE.SRGBColorSpace;
    const tv = videoTexture ? makeProjectiveQuad(calibration.tv, SCENE_SIZE.width, SCENE_SIZE.height, videoTexture, { opacity: tvOn ? 1 : 0 }) : null;
    if (tv) scene.add(tv);
    const displayCanvas = document.createElement("canvas"); displayCanvas.width = 160; displayCanvas.height = 64;
    const context = displayCanvas.getContext("2d"); context.clearRect(0, 0, 160, 64); context.fillStyle = "rgba(57, 74, 71, .72)"; context.font = "700 42px monospace"; context.fillText("24°C", 8, 46);
    const displayTexture = new THREE.CanvasTexture(displayCanvas);
    const display = makeProjectiveQuad(calibration.acDisplay, SCENE_SIZE.width, SCENE_SIZE.height, displayTexture, { opacity: acOn ? 1 : 0 });
    scene.add(display);
    const particles = new THREE.BufferGeometry(); const count = 30; const positions = new Float32Array(count * 3); const speeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) { positions[i * 3 + 2] = -.5; speeds[i] = .17 + (i % 5) * .025; }
    particles.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const airflow = new THREE.Points(particles, new THREE.PointsMaterial({ color: 0xc9ecee, size: 2.4, transparent: true, opacity: acOn ? .34 : 0, depthTest: false, sizeAttenuation: false }));
    scene.add(airflow);
    let frame = 0; let previous = performance.now();
    const drawParticles = (now) => {
      const elapsed = Math.min((now - previous) / 1000, .06); previous = now;
      const attribute = particles.getAttribute("position");
      for (let i = 0; i < count; i += 1) { const progress = ((now / 1000 * speeds[i]) + i / count) % 1; const t = i / (count - 1); const [a, b] = calibration.vent; const x = a[0] + (b[0] - a[0]) * t + Math.sin(progress * 7 + i) * 4 * progress; const y = a[1] + (b[1] - a[1]) * t + progress * 92; attribute.setXYZ(i, x / SCENE_SIZE.width * 2 - 1, 1 - y / SCENE_SIZE.height * 2, -.5); }
      attribute.needsUpdate = true;
      renderer.render(scene, camera);
      if (isVisible && ((room === "hall" && tvOn) || acOn)) frame = requestAnimationFrame(drawParticles);
    };
    if (video && tvOn && isVisible) video.play().catch(() => {}); else video?.pause();
    renderer.render(scene, camera);
    if (isVisible && ((room === "hall" && tvOn) || acOn)) frame = requestAnimationFrame(drawParticles);
    return () => { cancelAnimationFrame(frame); video?.pause(); if (video) { video.removeAttribute("src"); video.load(); } tv?.geometry.dispose(); tv?.material.dispose(); display.geometry.dispose(); display.material.dispose(); displayTexture.dispose(); videoTexture?.dispose(); particles.dispose(); airflow.material.dispose(); renderer.dispose(); host.replaceChildren(); };
  }, [room, tvOn, acOn, isVisible, bounds]);
  return <div ref={hostRef} className="smart-appliance-renderer" aria-hidden="true" />;
}
*/

export default function SmartHomeExperience() {
  const [room, setRoom] = useState("hall");
  const [devices, setDevices] = useState(defaultDevices);
  const [isVisible, setIsVisible] = useState(true);
  const [sceneBounds, setSceneBounds] = useState({ width: 0, height: 0 });
  const experienceRef = useRef(null);
  const sceneRef = useRef(null);
  const roomOption = roomOptions[room];
  const fanTarget = devices.fan ? FAN_DEGREES_PER_SECOND[devices.fanSpeed] : 0;
  const fanActive = devices.fan && devices.fanSpeed > 0;
  const activeCount = useMemo(() => [devices.mainLight, devices.ledStrip, fanActive, devices.tv, devices.ac].filter(Boolean).length, [devices, fanActive]);

  useEffect(() => {
    const target = sceneRef.current;
    if (!target || !("ResizeObserver" in window)) return undefined;
    const observer = new ResizeObserver(([entry]) => setSceneBounds({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = experienceRef.current;
    if (!target || !("IntersectionObserver" in window)) return undefined;
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.12 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  function toggle(key) {
    setDevices((current) => {
      if (key === "fan") {
        const fan = !current.fan;
        return { ...current, fan, fanSpeed: fan ? Math.max(current.fanSpeed, 3) : 0 };
      }
      return { ...current, [key]: !current[key] };
    });
  }

  function setFanSpeed(value) {
    const fanSpeed = Number(value);
    setDevices((current) => ({ ...current, fanSpeed, fan: fanSpeed > 0 }));
  }

  function setAll(active) {
    setDevices({ mainLight: active, ledStrip: active, fan: active, fanSpeed: active ? 3 : 0, tv: active, ac: active });
  }

  return (
    <section ref={experienceRef} className="smart-home-experience" aria-label="Interactive smart home visual simulation">
      <div ref={sceneRef} className={`smart-room-canvas smart-room--${room}${devices.mainLight ? " is-main-on" : " is-main-off"}${devices.ledStrip ? " is-strip-on" : ""}${devices.tv ? " is-tv-on" : ""}${devices.ac ? " is-ac-on" : ""}`}>
        <img className="smart-room-base" src={roomOption.image} alt={`${roomOption.label} smart room visual`} loading="lazy" />
        <div className="smart-room-night" aria-hidden="true" />
        <div className="smart-main-light" aria-hidden="true"><i /><i /><i /></div>
        <div className="smart-led-strip" aria-hidden="true"><i /><i /><i /></div>
        {room === "hall" && <HallTV tvOn={devices.tv} isVisible={isVisible} bounds={sceneBounds} />}
        {room === "bedroom" && <BedroomTV tvOn={devices.tv} isVisible={isVisible} bounds={sceneBounds} />}
        <SmartAC room={room} active={devices.ac} isVisible={isVisible} bounds={sceneBounds} lightOn={devices.mainLight} />
        <SmartCeilingFan room={room} degreesPerSecond={fanTarget} isVisible={isVisible} />
        <div className="smart-room-badge"><roomOption.Icon size={15} aria-hidden="true" /><span>{roomOption.label} · {activeCount} active</span></div>
        <div className="smart-room-status" aria-live="polite"><span className={devices.mainLight ? "is-on" : ""}>Light</span><span className={devices.ledStrip ? "is-on" : ""}>LED</span><span className={fanActive ? "is-on" : ""}>Fan {devices.fanSpeed}/5</span><span className={devices.tv ? "is-on" : ""}>TV</span><span className={devices.ac ? "is-on" : ""}>AC</span></div>
      </div>
      <div className="smart-control-board">
        <div className="smart-control-heading"><div><span>SMART HOME</span><strong>Choose your room ambience</strong></div><div className="smart-room-tabs" role="group" aria-label="Select room">{Object.entries(roomOptions).map(([key, option]) => { const Icon = option.Icon; return <button key={key} type="button" className={room === key ? "is-selected" : ""} onClick={() => setRoom(key)} aria-pressed={room === key}><Icon size={15} /> {option.label}</button>; })}</div></div>
        <div className="smart-switches">{switches.map(({ key, label, Icon }) => { const active = key === "fan" ? fanActive : devices[key]; return <button key={key} type="button" role="switch" aria-checked={active} className={`smart-switch${active ? " is-on" : ""}`} onClick={() => toggle(key)} aria-label={`${label}: ${active ? "on" : "off"}`}><Icon size={18} aria-hidden="true" /><span>{label}</span><b>{active ? "On" : "Off"}</b></button>; })}</div>
        <div className="smart-control-footer"><label className="smart-fan-speed"><span><Wind size={16} aria-hidden="true" /> Fan speed <b>{devices.fanSpeed}</b></span><input type="range" min="0" max="5" step="1" value={devices.fanSpeed} onChange={(event) => setFanSpeed(event.target.value)} aria-label="Ceiling fan speed from zero to five" /><em aria-hidden="true">0 1 2 3 4 5</em></label><div className="smart-all-actions"><button type="button" onClick={() => setAll(true)}><Power size={16} /> All on</button><button type="button" onClick={() => setAll(false)}>All off</button></div></div>
      </div>
    </section>
  );
}
