import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js";

const API = "/api";
const ROWS = 8;
const COLS = 10;
const STANDARD_PRICE = 350;
const VIP_PRICE = 500;
const selected = new Set();
let seatStatus = new Map();
let currentShowtime = document.querySelector("#showtime").value;
let scene, camera, renderer, controls, seatMeshes = new Map(), raycaster, pointer;
let viewMode = "3d";
let resizeObserver;

const wrap = document.querySelector("#scene-wrap");
const tooltip = document.querySelector("#tooltip");
const loading = document.querySelector("#scene-loading");

function seatPrice(code) {
  return /^[AB]/.test(code) ? VIP_PRICE : STANDARD_PRICE;
}
function formatMoney(value) {
  return `Rs. ${value.toLocaleString("en-IN")}`;
}
function selectedTotal() {
  return [...selected].reduce((sum, code) => sum + seatPrice(code), 0);
}

function initScene() {
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x101725, 17, 34);
  camera = new THREE.PerspectiveCamera(43, wrap.clientWidth / wrap.clientHeight, 0.1, 100);
  camera.position.set(10, 10, 14);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(wrap.clientWidth, wrap.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  wrap.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.3, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 7;
  controls.maxDistance = 24;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minPolarAngle = 0.15;

  scene.add(new THREE.HemisphereLight(0xb8d2ff, 0x25202a, 2.0));
  const keyLight = new THREE.DirectionalLight(0xffe3c0, 2.4);
  keyLight.position.set(-5, 12, 8);
  keyLight.castShadow = true;
  scene.add(keyLight);
  const screenGlow = new THREE.PointLight(0x8eb5ff, 30, 18);
  screenGlow.position.set(0, 5, -8);
  scene.add(screenGlow);

  buildRoom();
  buildSeats();
  raycaster = new THREE.Raycaster();
  pointer = new THREE.Vector2();
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("click", onSceneClick);
  resizeObserver = new ResizeObserver(onResize);
  resizeObserver.observe(wrap);
  loading.style.display = "none";
  animate();
}

function material(color, roughness = 0.7, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function addBox(parent, x, y, z, sx, sy, sz, mat, cast = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildRoom() {
  const floorMat = material(0x252b39);
  addBox(scene, 0, -0.3, 0, 13.5, 0.5, 15, floorMat, false);

  const wallMat = material(0x171e2b);
  addBox(scene, -6.8, 3.3, 0, 0.35, 7, 15, wallMat, false);
  addBox(scene, 6.8, 3.3, 0, 0.35, 7, 15, wallMat, false);
  addBox(scene, 0, 3.3, 7.4, 13.5, 7, 0.35, wallMat, false);
  addBox(scene, 0, 6.8, 0, 13.5, 0.25, 15, material(0x111722), false);

  // Front stage and cinema screen.
  addBox(scene, 0, 0.05, -7.0, 11.8, 0.35, 0.55, material(0x3a4050), false);
  addBox(scene, 0, 4.25, -7.05, 10.4, 5.0, 0.12, material(0x080d18, 0.35), false);
  addBox(scene, 0, 4.25, -6.96, 9.9, 4.5, 0.025, new THREE.MeshBasicMaterial({ color: 0x9bbcff }), false);
  addBox(scene, 0, 1.95, -6.65, 10.7, 0.08, 0.35, material(0x68758e), false);

  // Side wall light strips.
  for (let z = -5.5; z <= 5.5; z += 2.2) {
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x9db9ff });
    addBox(scene, -6.58, 1.5, z, 0.025, 0.7, 0.06, glowMat, false);
    addBox(scene, 6.58, 1.5, z, 0.025, 0.7, 0.06, glowMat, false);
  }

  // Aisle lights.
  for (let row = 0; row < ROWS; row++) {
    const z = 4.5 - row * 1.55;
    for (const x of [-1.05, 1.05]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: 0xb5f36b }));
      lamp.position.set(x, 0.06, z);
      scene.add(lamp);
    }
  }

  // Subtle acoustic wall panels.
  for (let z = -5.8; z < 6; z += 1.25) {
    addBox(scene, -6.59, 3.8, z, 0.035, 1.4, 0.65, material(0x242d3d), false);
    addBox(scene, 6.59, 3.8, z, 0.035, 1.4, 0.65, material(0x242d3d), false);
  }
}

function createSeat(code, rowIndex, colIndex) {
  const group = new THREE.Group();
  const x = (colIndex - (COLS - 1) / 2) * 1.02 + (colIndex >= 5 ? 0.45 : -0.45);
  const z = 4.4 - rowIndex * 1.55;
  group.position.set(x, 0, z);
  group.userData.seatCode = code;

  const isVip = rowIndex < 2;
  const baseColor = isVip ? 0xc49b4e : 0x477b68;
  const seatMat = material(baseColor, 0.52);
  seatMat.userData.isUpholstery = true;
  const darkMat = material(0x222a38, 0.75);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.72), seatMat);
  cushion.position.set(0, 0.72, 0.12);
  cushion.castShadow = true;
  group.add(cushion);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.92, 0.18), seatMat);
  back.position.set(0, 1.2, -0.22);
  back.castShadow = true;
  group.add(back);
  addBox(group, -0.39, 0.86, 0.05, 0.12, 0.42, 0.75, darkMat);
  addBox(group, 0.39, 0.86, 0.05, 0.12, 0.42, 0.75, darkMat);
  addBox(group, -0.23, 0.31, 0.08, 0.09, 0.58, 0.09, darkMat, false);
  addBox(group, 0.23, 0.31, 0.08, 0.09, 0.58, 0.09, darkMat, false);

  group.traverse(child => {
    if (child.isMesh) {
      child.userData.seatCode = code;
      child.userData.isSeatPart = true;
    }
  });
  group.userData.baseColor = baseColor;
  group.userData.isVip = isVip;
  scene.add(group);
  seatMeshes.set(code, group);
}

function buildSeats() {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const code = `${String.fromCharCode(65 + row)}${col + 1}`;
      createSeat(code, row, col);
    }
  }
}

function seatColor(code) {
  if (selected.has(code)) return 0x7295ff;
  if (seatStatus.get(code) === "booked") return 0x8a3d4a;
  return /^[AB]/.test(code) ? 0xc49b4e : 0x477b68;
}
function refreshSeatAppearance() {
  for (const [code, group] of seatMeshes) {
    const color = seatColor(code);
    group.traverse(child => {
      if (child.isMesh && child.material && child.material.color && child.material.userData.isUpholstery) {
        child.material.color.setHex(color);
        child.material.emissive = new THREE.Color(selected.has(code) ? 0x233c86 : 0x000000);
        child.material.emissiveIntensity = selected.has(code) ? 0.5 : 0;
      }
    });
    group.scale.setScalar(selected.has(code) ? 1.06 : 1);
  }
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
function onResize() {
  if (!renderer) return;
  camera.aspect = wrap.clientWidth / wrap.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(wrap.clientWidth, wrap.clientHeight);
}
function getIntersections(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects([...seatMeshes.values()].flatMap(group => group.children), true);
}
function onPointerMove(event) {
  const hit = getIntersections(event).find(item => item.object.userData.seatCode);
  if (!hit) {
    tooltip.style.display = "none";
    return;
  }
  const code = hit.object.userData.seatCode;
  const status = seatStatus.get(code) || "available";
  tooltip.textContent = `${code} · ${status === "booked" ? "Booked" : seatPrice(code) === VIP_PRICE ? "VIP · Rs. 500" : "Available · Rs. 350"}`;
  tooltip.style.display = "block";
  const bounds = wrap.getBoundingClientRect();
  tooltip.style.left = `${event.clientX - bounds.left + 12}px`;
  tooltip.style.top = `${event.clientY - bounds.top + 12}px`;
}
function onSceneClick(event) {
  const hit = getIntersections(event).find(item => item.object.userData.seatCode);
  if (!hit) return;
  const code = hit.object.userData.seatCode;
  if (seatStatus.get(code) === "booked") return;
  if (selected.has(code)) selected.delete(code);
  else {
    if (selected.size >= 8) {
      alert("You can select up to 8 seats per booking.");
      return;
    }
    selected.add(code);
  }
  refreshSeatAppearance();
  renderSummary();
}

function setView(mode) {
  viewMode = mode;
  document.querySelector("#view3d").classList.toggle("active", mode === "3d");
  document.querySelector("#viewtop").classList.toggle("active", mode === "top");
  if (mode === "top") {
    camera.position.set(0, 20, 0.01);
    controls.target.set(0, 0, 0);
    controls.maxPolarAngle = Math.PI / 2;
    controls.minPolarAngle = 0;
  } else {
    camera.position.set(10, 10, 14);
    controls.target.set(0, 1.3, 0);
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.15;
  }
  controls.update();
}
document.querySelector("#view3d").addEventListener("click", () => setView("3d"));
document.querySelector("#viewtop").addEventListener("click", () => setView("top"));
document.querySelector("#zoomIn").addEventListener("click", () => { camera.position.multiplyScalar(0.88); });
document.querySelector("#zoomOut").addEventListener("click", () => { camera.position.multiplyScalar(1.12); });
document.querySelector("#resetView").addEventListener("click", () => setView("3d"));

function renderSummary() {
  const list = document.querySelector("#selected-list");
  list.classList.toggle("empty", selected.size === 0);
  list.innerHTML = "";
  if (!selected.size) {
    list.textContent = "No seats selected yet";
  } else {
    [...selected].sort().forEach(code => {
      const chip = document.createElement("span");
      chip.className = "seat-chip";
      chip.textContent = code;
      list.appendChild(chip);
    });
  }
  document.querySelector("#total").textContent = formatMoney(selectedTotal());
  document.querySelector("#continueBtn").disabled = selected.size === 0;
}

async function loadSeats() {
  const response = await fetch(`${API}/seats?showtime=${encodeURIComponent(currentShowtime)}`);
  if (!response.ok) throw new Error("Could not load seat availability.");
  const data = await response.json();
  seatStatus = new Map(data.seats.map(seat => [seat.seatCode, seat.status]));
  for (const code of [...selected]) {
    if (seatStatus.get(code) !== "available") selected.delete(code);
  }
  refreshSeatAppearance();
  renderSummary();
}

document.querySelector("#showtime").addEventListener("change", async event => {
  currentShowtime = event.target.value;
  selected.clear();
  renderSummary();
  try { await loadSeats(); }
  catch (error) { alert(error.message); }
});

document.querySelector("#continueBtn").addEventListener("click", () => {
  document.querySelector("#modalSeats").textContent = `Seats: ${[...selected].sort().join(", ")} · ${currentShowtime}`;
  document.querySelector("#modalTotal").textContent = formatMoney(selectedTotal());
  document.querySelector("#bookingModal").classList.add("open");
});
document.querySelector("#closeModal").addEventListener("click", () => document.querySelector("#bookingModal").classList.remove("open"));
document.querySelector("#bookingModal").addEventListener("click", event => {
  if (event.target.id === "bookingModal") event.currentTarget.classList.remove("open");
});

document.querySelector("#bookingForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.querySelector("#confirmBtn");
  button.disabled = true;
  button.textContent = "Confirming…";
  const customerName = document.querySelector("#customerName").value.trim();
  const email = document.querySelector("#email").value.trim();
  try {
    const response = await fetch(`${API}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerName, email, showtime: currentShowtime, seats: [...selected] })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Booking failed.");
    document.querySelector("#bookingModal").classList.remove("open");
    document.querySelector("#ticketRef").textContent = result.bookingRef;
    document.querySelector("#ticketTime").textContent = result.showtime;
    document.querySelector("#ticketSeats").textContent = result.seats.join(", ");
    document.querySelector("#ticketTotal").textContent = formatMoney(result.totalAmount);
    document.querySelector("#ticketCode").textContent = `CINEBOOK-${result.bookingRef}`;
    document.querySelector("#successModal").classList.add("open");
    selected.clear();
    await loadSeats();
  } catch (error) {
    alert(error.message);
    await loadSeats();
  } finally {
    button.disabled = false;
    button.innerHTML = 'Confirm demo booking <span>→</span>';
  }
});
document.querySelector("#doneBtn").addEventListener("click", () => document.querySelector("#successModal").classList.remove("open"));
document.querySelector("#successModal").addEventListener("click", event => {
  if (event.target.id === "successModal") event.currentTarget.classList.remove("open");
});

// Refresh the selected show's availability periodically so newly booked seats appear.
setInterval(() => loadSeats().catch(() => {}), 15000);

initScene();
loadSeats().catch(error => {
  loading.style.display = "grid";
  loading.textContent = error.message;
});
