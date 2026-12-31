// Pure: no Lit and no import, so it loads in node tests and costs every page little.

/** The two tabs; "advice" takes the place of the core's own. The contract is the header of the core's pitterpatter-addons.js. */
export const tabs = [
  { id: "advice", label: "Advice", icon: "mdi:lightbulb-on-outline", admin: true, setup: true, floors: false,
    load: async (core) => (await import("./advice-tab.js")).define(core) },
  { id: "lab", label: "Lab", icon: "mdi:flask-outline", admin: true, setup: true, floors: false,
    load: async (core) => (await import("./lab-tab.js")).define(core) },
];

/** Offer a tab to PitterPatter's panel, in place of an earlier one with its id: a page can load this module twice.
 *  Anyone can write the global, so a broken one costs the tab, never the page. */
export function register(mine) {
  try {
    const all = ((globalThis.pitterpatterAddons ||= { interface: 1, pictures: [], tabs: [] }).tabs ||= []);
    if (!Array.isArray(all)) return;
    const at = all.findIndex((t) => t?.id === mine.id);
    at < 0 ? all.push(mine) : (all[at] = mine);
    window.dispatchEvent(new Event("pitterpatter-addons"));
  } catch (err) { console.warn("PitterPatter: Lab: could not offer its tabs", err); }
}

// The self-test and the advice take seconds to compute and are worth keeping:
// switching to another page tears this element down, so the last result is
// stored in the browser and restored when the page comes back (for a day),
// and flagged as stale with a Refresh prompt once it is over an hour old.
const REMEMBER_MS = 24 * 60 * 60 * 1000;
const STALE_MS = 60 * 60 * 1000;
export function remember(key, value) {
  try { localStorage.setItem(`pitterpatter.${key}`, JSON.stringify({ at: Date.now(), value })); } catch { /* private mode */ }
}
export function recall(key) {
  try {
    const raw = localStorage.getItem(`pitterpatter.${key}`);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw);
    return Date.now() - at <= REMEMBER_MS ? { ...value, at } : null;
  } catch { return null; }
}
// What the error map was drawn from on one floor: moving a proxy, a room or the scale makes it out of date.
export function planSig(floor) {
  return floor ? JSON.stringify([floor.scale, (floor.zones || []).map((z) => z.cords),
    (floor.receivers || []).map((r) => [r.entity_id, r.cords?.x, r.cords?.y])]) : null;
}

export function stale(result) {
  return !!(result && result.at && Date.now() - result.at > STALE_MS);
}
