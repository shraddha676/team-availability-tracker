"use strict";

const REQUEST_TIMEOUT_MS = 10000;
const REFRESH_INTERVAL_MS = 15000;

const ROLE_ICONS = {
  "UI/UX Designer": "pen",
  "Frontend Developer": "code",
  "Backend Developer": "server",
  "Full Stack Developer": "layers",
  "Project Manager": "clipboard",
  "Python Developer": "terminal",
  "Graphic Designer": "image",
  "Database Administrator": "database",
};

const AVATAR_COLOURS = [
  ["#8b5cf6", "#d16ce8"],
  ["#2f7bea", "#35b6e6"],
  ["#e0528f", "#fb8b7a"],
  ["#0e9488", "#3cc487"],
  ["#e0692a", "#f5ab3d"],
  ["#4f5fe8", "#8b7bff"],
  ["#c645b8", "#f277a8"],
  ["#1385a8", "#4d9cf5"],
];

const $ = (id) => document.getElementById(id);
const grid = $("grid");
const searchInput = $("search");
const filterButtons = [...document.querySelectorAll("[data-filter]")];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// `members` only ever holds values the server has confirmed.
const members = new Map();
const cards = new Map();
const pending = new Set();
const counters = new Map();
let activeFilter = "all";
let updateVersion = 0;

/* ---------- API ---------- */

async function api(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(path, { ...options, cache: "no-store", signal: controller.signal });
    const data = await response.json().catch(() => null);
    setConnection("online");
    if (!response.ok) throw new Error(data?.error || `The server returned error ${response.status}.`);
    if (data === null) throw new Error("The server sent an invalid response.");
    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      setConnection("offline");
      throw new Error("The server took too long to respond.");
    }
    if (err instanceof TypeError) {
      setConnection("offline");
      throw new Error("The server could not be reached.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function setConnection(state) {
  if ($("connection").dataset.state === state) return;
  $("connection").dataset.state = state;
  $("connection-text").textContent = state === "online" ? "Online" : "Offline";
}

/* ---------- Statistics ---------- */

function animateNumber(id, target) {
  const el = $(id);
  const previous = counters.get(id);
  if (previous?.target === target) return;
  if (previous) cancelAnimationFrame(previous.frame);

  const counter = { target, frame: 0 };
  counters.set(id, counter);
  // Background tabs pause animation frames, so set the value directly there.
  if (document.hidden || reducedMotion.matches) {
    el.textContent = target;
    return;
  }

  const from = Number(el.textContent);
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(Math.max((now - start) / 500, 0), 1);
    el.textContent = Math.round(from + (target - from) * (1 - (1 - progress) ** 3));
    if (progress < 1) counter.frame = requestAnimationFrame(step);
  };
  counter.frame = requestAnimationFrame(step);
}

function updateStats() {
  const available = [...members.values()].filter((m) => m.available).length;
  animateNumber("stat-total", members.size);
  animateNumber("stat-available", available);
  animateNumber("stat-unavailable", members.size - available);
}

/* ---------- Cards ---------- */

function createCard(member) {
  const card = $("card-template").content.firstElementChild.cloneNode(true);
  const [from, to] = AVATAR_COLOURS[(member.id - 1) % AVATAR_COLOURS.length];
  card.dataset.id = member.id;
  card.style.setProperty("--from", from);
  card.style.setProperty("--to", to);
  card.style.animationDelay = `${cards.size * 50}ms`;
  card.classList.add("enter");
  card.addEventListener("animationend", (event) => {
    if (event.target === card) card.classList.remove("enter", "confirmed");
  });
  card.querySelector(".avatar").textContent = member.name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  card.querySelector(".name").textContent = member.name;
  card.querySelector(".role span").textContent = member.role;
  card.querySelector(".role use").setAttribute("href", `#i-${ROLE_ICONS[member.role] || "users"}`);

  const input = card.querySelector("input");
  input.setAttribute("aria-label", `${member.name} is available`);
  input.addEventListener("change", () => changeAvailability(member.id, input.checked));
  return card;
}

function paintCard(id) {
  const { available } = members.get(id);
  const card = cards.get(id);
  card.classList.toggle("available", available);
  card.querySelector("input").checked = available;
  card.querySelector(".badge").textContent = available ? "● Active" : "○ Away";
  card.querySelector(".state").textContent = available ? "Available" : "Unavailable";
}

function applyFilters() {
  const query = searchInput.value.trim().toLowerCase();
  let visible = 0;
  for (const [id, member] of members) {
    const matchesFilter = activeFilter === "all" || member.available === (activeFilter === "available");
    const show = matchesFilter && member.name.toLowerCase().includes(query);
    cards.get(id).hidden = !show;
    if (show) visible += 1;
  }
  $("clear-search").hidden = searchInput.value === "";
  if (cards.size === 0) return;
  $("empty").hidden = visible > 0;
  $("result-count").textContent = `${visible} ${visible === 1 ? "result" : "results"}`;
}

/* ---------- Availability updates ---------- */

async function changeAvailability(id, requested) {
  if (pending.has(id)) return;
  const card = cards.get(id);
  const input = card.querySelector("input");
  const hadFocus = document.activeElement === input;
  const { name } = members.get(id);

  pending.add(id);
  updateVersion += 1;
  input.disabled = true;
  card.classList.remove("enter", "confirmed");
  card.classList.add("saving");
  card.setAttribute("aria-busy", "true");

  let failed = false;
  try {
    const updated = await api(`/members/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ available: requested }),
    });
    if (updated.id !== id || typeof updated.available !== "boolean") {
      throw new Error("The server sent an invalid response.");
    }
    members.set(id, updated);
    card.style.animationDelay = "0ms";
    card.classList.add("confirmed");
    showToast("success", "Availability updated", `${name} is now ${updated.available ? "available" : "unavailable"}.`);
  } catch (err) {
    failed = true;
    showToast("error", `Could not update ${name}`, `${err.message} The previous status was restored.`);
  } finally {
    pending.delete(id);
    updateVersion += 1;
    input.disabled = false;
    card.classList.remove("saving");
    card.removeAttribute("aria-busy");
    paintCard(id); // paints confirmed state, which also reverts a failed toggle
    updateStats();
    if (hadFocus && document.activeElement === document.body) input.focus();
    // Let the colour change finish before a filtered-out card leaves.
    setTimeout(applyFilters, activeFilter === "all" ? 0 : 600);
  }
  // A lost response may still have been saved, so check the real value.
  if (failed) refreshMembers();
}

/* ---------- Loading ---------- */

function storeMembers(list) {
  const ids = new Set(list.map((m) => m.id));
  for (const id of [...members.keys()]) {
    if (ids.has(id)) continue;
    members.delete(id);
    cards.get(id).remove();
    cards.delete(id);
  }
  for (const member of list) {
    members.set(member.id, member);
    if (!cards.has(member.id)) {
      const card = createCard(member);
      cards.set(member.id, card);
      grid.append(card);
    }
    paintCard(member.id);
  }
  updateStats();
  applyFilters();
}

async function loadMembers() {
  $("loading").hidden = false;
  $("load-error").hidden = true;
  $("result-count").textContent = "Loading members";
  try {
    storeMembers(await api("/members"));
  } catch (err) {
    $("load-error").hidden = false;
    $("result-count").textContent = "";
    showToast("error", "Could not load members", err.message);
  } finally {
    $("loading").hidden = true;
  }
}

async function refreshMembers() {
  if (pending.size > 0 || cards.size === 0) return;
  const version = updateVersion;
  try {
    const list = await api("/members");
    // Ignore this snapshot if a toggle was used while it was loading.
    if (version === updateVersion) storeMembers(list);
  } catch {
    // The connection indicator already shows the problem.
  }
}

/* ---------- Toasts ---------- */

function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const use = document.createElementNS(ns, "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

function showToast(type, title, message) {
  const toast = document.createElement("div");
  const text = document.createElement("div");
  const heading = document.createElement("strong");
  const close = document.createElement("button");
  toast.className = `toast ${type}`;
  heading.textContent = title;
  text.append(heading, message);
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss notification");
  close.append(icon("close"));
  close.addEventListener("click", () => toast.remove());
  toast.append(icon(type === "error" ? "alert" : "check"), text, close);

  $("toasts").append(toast);
  while ($("toasts").children.length > 3) $("toasts").firstElementChild.remove();
  setTimeout(() => toast.remove(), type === "error" ? 7000 : 3500);
}

/* ---------- Page controls ---------- */

function setFilter(filter) {
  activeFilter = filter;
  for (const button of filterButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
  }
  applyFilters();
}

function showDate() {
  const now = new Date();
  $("today").textContent = now.toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "long", year: "numeric",
  });
}

searchInput.addEventListener("input", applyFilters);
$("clear-search").addEventListener("click", () => {
  searchInput.value = "";
  applyFilters();
  searchInput.focus();
});
filterButtons.forEach((button) => button.addEventListener("click", () => setFilter(button.dataset.filter)));
$("reset").addEventListener("click", () => {
  searchInput.value = "";
  setFilter("all");
  searchInput.focus();
});
$("retry").addEventListener("click", loadMembers);
window.addEventListener("offline", () => setConnection("offline"));
window.addEventListener("online", refreshMembers);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshMembers();
});
setInterval(() => {
  showDate();
  if (!document.hidden) refreshMembers();
}, REFRESH_INTERVAL_MS);

showDate();
loadMembers();
