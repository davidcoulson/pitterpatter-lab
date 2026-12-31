/**
 * The Advice tab: where a proxy would help, the predicted error on the plan, and the health of the location pins.
 * Defined when the tab is first opened, with the panel's own Lit, widgets and map.
 */
import { planSig, recall, remember, stale } from "./lab-model.js";

const TAG = "pitterpatter-lab-advice";

export function define({ lit, ui, map }) {
  if (customElements.get(TAG)) return TAG;
  if (!map) throw new Error("this page is from an older PitterPatter: reload it");
  const { LitElement, html, css, nothing } = lit;
  const { sharedStyles, widgetStyles, fmtAge, fmtNum, fmtLen, toast, callWS, confirmAsync, uiSwitch, uiButton, thingName, proxyName, mapUrlFor } = ui;
  const { PitterPatterMap, errorRgb, pointInPolygon } = map;

  class PitterPatterLabAdvice extends LitElement {
    static properties = {
      hass: { attribute: false }, data: { attribute: false },
      _busy: { state: true }, _advice: { state: true }, _pinHealth: { state: true },
      _errFloorSel: { state: true }, _errAfter: { state: true }, _errPick: { state: true },
    };

    constructor() {
      super();
      this._advice = recall("advice");
    }

    connectedCallback() {
      super.connectedCallback();
      this.requestUpdate();   // put back on the page: its map was dropped when it left
    }

    disconnectedCallback() {
      super.disconnectedCallback();
      this._errMap?.destroy();
      this._errMap = null;
    }

    updated() { if (this.isConnected) this._syncErrorMap(); }   // an answer can come after the page was left

    render() {
      return html`<div class="page"><div class="cols">${this._renderAdvice()}${this._renderPinHealth()}</div></div>`;
    }

    /** The Advice page's error map: made once its canvas is on the page, dropped
     * with the canvas (another section, no analysis yet), and fed again only
     * when the analysis, the floor, the toggle or the layout changes - hass
     * changes many times a second and none of it is drawn here. */
    _syncErrorMap() {
      const canvas = this.renderRoot?.querySelector("canvas.errmap") || null;
      if (this._errMap && this._errMap.canvas !== canvas) { this._errMap.destroy(); this._errMap = null; }
      if (!canvas) return;
      const name = this._errFloor(), key = [this._advice, name, !!this._errAfter, this.data];
      if (this._errMap && this._errKey?.every((v, i) => v === key[i])) return;
      this._errMap = this._errMap || new PitterPatterMap(canvas, { fetch: (url) => this.hass.fetchWithAuth(url), onPlanClick: (pt) => this._errClick(pt) });
      this._errKey = key;
      const floor = (this.data?.layout?.floor || []).find((f) => f.name === name) || null;
      this._errMap.setFloor(floor, mapUrlFor(name, this.data?.maps, floor?.map_sha));
      this._errMap.setOptions({ labels: true });
      const m = this._advice?.maps?.[name];
      this._errMap.setErrorMap(m ? { ...m, after: !!this._errAfter } : null);
    }

    /** The floor the error map shows: the one picked, else the first in the Advice order. */
    _errFloor() {
      const maps = this._advice?.maps || {};
      if (this._errFloorSel && maps[this._errFloorSel]) return this._errFloorSel;
      return this._adviceByFloor(this._advice?.rooms).map((f) => f.floor).find((f) => maps[f]) || Object.keys(maps)[0] || null;
    }

    /** A click on the error map: a purple square says what went wrong there,
     * anywhere else in a room shows that room's row. */
    _errClick(pt) {
      const a = this._advice, name = this._errFloor(), m = a?.maps?.[name];
      if (!m) return;
      const square = (m.bad || []).find((b) => pt.x >= b.x && pt.x < b.x + b.size && pt.y >= b.y && pt.y < b.y + b.size);
      const floor = (this.data?.layout?.floor || []).find((f) => f.name === name);
      const zone = (floor?.zones || []).find((z) => !z.no_go && (z.cords || []).length >= 3 && pointInPolygon(pt, z.cords));
      const key = zone ? String(zone.entity_id || zone.zone_id) : null;
      const row = key ? (a.rooms || []).find((r) => r.floor === name && r.room === key) : null;
      this._errPick = square || row ? { adv: a, floor: name, square, row } : null;
    }

    async _runAdvice() {
      this._busy = "advice";
      const r = await callWS(this, this.hass, { type: "pitterpatter/advice" });
      this._busy = null;
      if (!r) return;
      const plans = Object.fromEntries((this.data?.layout?.floor || []).map((f) => [f.name, planSig(f)]));
      this._advice = { ...r, plans, at: Date.now() };
      remember("advice", { ...r, plans });
    }

    async _ignoreScanner(address, ignored) {
      const r = await callWS(this, this.hass, { type: "pitterpatter/scanner/ignore", address, ignored });
      if (!r || !this._advice) return;
      // Keep the cached report in step without re-running the analysis.
      const a = this._advice;
      const moving = ignored ? (a.unplaced || []).find((u) => u.address === address) : (a.ignored || []).find((u) => u.address === address);
      const unplaced = ignored ? (a.unplaced || []).filter((u) => u.address !== address) : [...(a.unplaced || []), ...(moving ? [moving] : [])];
      this._advice = { ...a, unplaced, ignored: r.ignored };
      const { at, ...report } = this._advice;
      remember("advice", report);
    }

    _showSpots(floor, spots) {
      // pitterpatter-edit labels each ring "add a proxy here · <room>" itself, so
      // several rooms' spots read fine together on one floor's plan.
      this.dispatchEvent(new CustomEvent("show-spots", { detail: { floor, spots: spots.map((s) => ({ floor, room: s.room, x: s.x, y: s.y, label: s.label })) }, bubbles: true, composed: true }));
    }

    /** advice rows grouped into one change plan per floor: the floor whose
     * flagged rooms are used most first, then worst floor first (a floor's
     * rank is its single worst room; ties broken by how many proxies it
     * needs). Each floor keeps the server's order among its own rooms. */
    _adviceByFloor(rooms) {
      const rank = { "no proxy": 0, "weak proxy": 1, "one-sided": 2, "coverage": 2, "noisy": 3, "ok": 4 };
      const byFloor = new Map();
      for (const r of rooms || []) {
        if (!byFloor.has(r.floor)) byFloor.set(r.floor, []);
        byFloor.get(r.floor).push(r);
      }
      return [...byFloor.entries()]
        .map(([floor, rows]) => ({
          floor, rows,
          use: Math.max(0, ...rows.filter((r) => r.issue !== "ok").map((r) => r.time_share || 0)),
          worst: Math.min(...rows.map((r) => rank[r.issue] ?? 9)),
          toAdd: rows.reduce((n, r) => n + (r.add || 0), 0),
          flagged: rows.filter((r) => r.issue !== "ok").length,
        }))
        .sort((a, b) => b.use - a.use || a.worst - b.worst || b.toAdd - a.toAdd || a.floor.localeCompare(b.floor));
    }

    _renderAdvice() {
      const a = this._advice;
      const issuePill = (issue) => html`<span class="pill ${issue === "ok" ? "ok" : issue === "noisy" || issue === "coverage" || issue === "one-sided" ? "warn" : "bad"}">${issue}</span>`;
      const floors = a ? this._adviceByFloor(a.rooms) : [];
      return html`<section class="card wide">
        <h3>Where a proxy would help</h3>
        <p class="small muted">Every room is judged two ways: how far its proxies land from where they are placed in the self-test, and whether any point in the room has three proxies near enough and around it. <b>Time here</b> is the room's share of the time people spent in these rooms, and <b>Bounces</b> how often someone was put into or out of it and straight back within two minutes, both from the person log; a dash is a room the log never names. Grouped into one change plan per floor, and the rooms that need something are listed most used first; a suggested spot is on a wall, where an outlet or a switch is. <b>Show on plan</b> pins one room's spots on the Edit page, <b>Show all on this floor</b> pins every spot on the floor at once.</p>
        <div class="row">${uiButton({ label: this._busy === "advice" ? "Analysing…" : a ? "Refresh" : "Analyse the house", kind: stale(a) || !a ? "primary" : "outline", disabled: this._busy === "advice", onClick: () => this._runAdvice() })}
          ${stale(a) ? html`<span class="pill warn" title="Auto calibration has sampled a lot since; refresh for a current picture">over an hour old</span>` : nothing}
          ${a ? html`<span class="muted small">${a.at ? `analysed ${fmtAge((Date.now() - a.at) / 1000)} ago · ` : ""}${a.summary.rooms} rooms · ${a.summary.to_add ? `${a.summary.to_add} proxies to add` : "nothing to add"}${Object.entries(a.summary.issues || {}).filter(([k]) => k !== "ok").map(([k, n]) => ` · ${n} ${k}`).join("")}${a.usage_hours ? ` · room use over ${a.usage_hours} h` : ""}</span>` : nothing}</div>
        ${a?.unplaced?.length ? html`<div class="row"><b>Heard but not placed:</b>
          ${a.unplaced.map((u) => html`<span class="chips">${u.name}${u.suggest ? html` <span class="muted small">→ ${u.suggest.room} (${u.suggest.floor})</span> ${uiButton({ label: "Show on plan", kind: "text", onClick: () => this._showSpots(u.suggest.floor, [{ room: u.suggest.room, x: u.suggest.x, y: u.suggest.y }]) })}` : nothing} ${uiButton({ label: "Ignore", kind: "text", title: "Leave this scanner out of the unplaced lists (a kiosk, a test board, an outdoor proxy)", onClick: () => this._ignoreScanner(u.address, true) })}</span>`)}</div>` : nothing}
        ${a?.ignored?.length ? html`<div class="row muted small">Ignored: ${a.ignored.map((u) => html`<span class="chips">${u.name} ${uiButton({ label: "Un-ignore", kind: "text", onClick: () => this._ignoreScanner(u.address, false) })}</span>`)}</div>` : nothing}
        ${a?.maps ? this._renderErrorMap(a, floors) : nothing}
        ${a ? floors.map(({ floor, rows, toAdd, flagged }) => {
          const allSpots = rows.flatMap((r) => (r.spots || []).map((s) => ({ ...s, room: r.room })));
          return html`<div class="floorplan">
            <h4>${floor} <span class="muted small">${flagged ? `${flagged} room${flagged === 1 ? "" : "s"} flagged` : "every room fine"}${toAdd ? ` · ${toAdd} to add` : ""}</span>
              ${allSpots.length ? uiButton({ label: `Show all ${allSpots.length} on this floor`, kind: "outline", onClick: () => this._showSpots(floor, allSpots) }) : nothing}
            </h4>
            <div class="wrap"><table>
              <tr><th>Room</th><th>Issue</th><th class="num">Proxies</th><th class="num">Median</th><th class="num">Time here</th><th class="num">Bounces</th><th class="num">Add</th><th>What to do</th><th></th></tr>
              ${rows.map((r) => html`<tr>
                <td>${r.room}</td><td>${issuePill(r.issue)}</td>
                <td class="num">${r.proxies}${r.solved < r.proxies ? html` <span class="muted small">(${r.solved} solved)</span>` : nothing}</td>
                <td class="num">${r.median_m != null ? fmtLen(r.median_m, this.hass, 2) : "—"}</td>
                <td class="num">${r.time_share != null ? `${fmtNum(r.time_share * 100, 1)}%` : "—"}</td>
                <td class="num">${r.bounces ?? "—"}</td>
                <td class="num">${r.add || ""}</td>
                <td class="small">${r.note ? r.note.replace(/[a-z0-9_]+_(rrn00|s2224|eth|shelly)[a-z0-9_]*/g, (m) => proxyName(this.data, m)) : html`<span class="muted">fine</span>`}</td>
                <td>${r.spots?.length ? uiButton({ label: "Show on plan", kind: "text", onClick: () => this._showSpots(r.floor, r.spots.map((s) => ({ ...s, room: r.room }))) }) : nothing}</td>
              </tr>`)}
            </table></div>
          </div>`;
        }) : html`<p class="muted small">Runs the self-test (a few seconds) and reads the plan.</p>`}
      </section>`;
    }

    _renderErrorMap(a, floors) {
      const name = this._errFloor(), m = a.maps[name];
      if (!m || !m.grid) return html`<div class="muted small">No error map for ${name || "this floor"}: it needs rooms drawn and a scale set.</div>`;
      const order = [...floors.map((f) => f.floor), ...Object.keys(a.maps)].filter((f, i, all) => a.maps[f] && all.indexOf(f) === i);
      const rgb = (v) => `rgb(${errorRgb(v).join(",")})`;
      const swatch = (bg, text) => html`<span class="chips"><span class="swatch" style="background:${bg}"></span>${text}</span>`;
      const pick = this._errPick?.adv === a && this._errPick.floor === name ? this._errPick : null;
      return html`<div class="floorplan errmap-wrap">
        <h4>Predicted error</h4>
        <div class="row">${order.map((f) => {
          const fm = a.maps[f], stars = fm.stars?.length || 0, bad = fm.bad?.length || 0;
          const label = `${f}${stars ? ` · ${stars} to add` : ""}${bad ? ` · ${bad} bad spot${bad === 1 ? "" : "s"}` : ""}`;
          return uiButton({ label, kind: f === name ? "primary" : "outline", onClick: () => { this._errFloorSel = f; this._errPick = null; } });
        })}
          <span class="chips">${uiSwitch({ label: "With the suggested proxies", checked: !!this._errAfter, onChange: (v) => { this._errAfter = v; } })}</span></div>
        ${m?.note ? html`<p class="small muted">${name}: ${m.note}.</p>` : nothing}
        ${a.plans && a.plans[name] !== planSig((this.data?.layout?.floor || []).find((f) => f.name === name)) ? html`<p class="small warn">The plan of ${name} has changed since this analysis: press Refresh to redraw it.</p>` : nothing}
        <canvas class="errmap"></canvas>
        <div class="row small">${swatch(rgb(0.5), "<1 m")}${swatch(rgb(2), "2 m")}${swatch(rgb(3), "3 m")}${swatch(rgb(4), "4 m+")}${swatch("rgba(127,119,221,0.7)", "measured bad")}${swatch("#EF9F27", "suggested proxy")}</div>
        <p class="small muted">Predicted from where the proxies are: the colours rank places, the metres are rough. ${a.model?.calibrated ? `Ranging noise fitted from ${a.model.pairs} proxy pairs.` : "Ranging noise is the default: fewer than 8 proxy pairs to fit from."} Click a room for its numbers, or a purple square for what went wrong there.</p>
        ${pick?.square ? this._renderSquareCard(pick.square) : pick?.row ? this._renderRoomCard(pick.row) : nothing}
      </div>`;
    }

    _renderSquareCard(sq) {
      const words = { pin: ["pin placed 3 m or more off", "pins placed 3 m or more off"], proxy: ["weak proxy", "weak proxies"],
                      flip: ["floor flip (another floor and straight back)", "floor flips (another floor and straight back)"],
                      jump: ["jump (4 m out and straight back)", "jumps (4 m out and straight back)"] };
      const who = (e) => { const p = proxyName(this.data, e); return p !== e ? p : thingName(this.data, e); };
      const kinds = Object.entries(sq.kinds || {}).map(([k, n]) => `${n} ${(words[k] || [k, k])[n === 1 ? 0 : 1]}`);
      return html`<div class="errcard"><b>Measured bad here</b>: ${kinds.join(", ")}${sq.hours ? ` across ${sq.hours} hour${sq.hours === 1 ? "" : "s"}` : ""}.
        ${sq.things?.length ? html`<div class="small muted">${sq.things.map(who).join(", ")}</div>` : nothing}</div>`;
    }

    _renderRoomCard(r) {
      const bits = [
        r.median_m != null ? `median ${fmtLen(r.median_m, this.hass, 2)}` : null,
        r.third_proxy_m != null ? `third-nearest proxy ${fmtLen(r.third_proxy_m, this.hass, 1)}` : null,
        r.time_share != null ? `time here ${fmtNum(r.time_share * 100, 1)}%` : null,
        r.bounces != null ? `${r.bounces} bounce${r.bounces === 1 ? "" : "s"}` : null,
      ].filter(Boolean);
      return html`<div class="errcard"><b>${r.room}</b> <span class="pill ${r.issue === "ok" ? "ok" : r.issue === "noisy" || r.issue === "coverage" || r.issue === "one-sided" ? "warn" : "bad"}">${r.issue}</span>
        <span class="small muted">${bits.join(" · ")}</span>
        ${r.note ? html`<div class="small">${r.note.replace(/[a-z0-9_]+_(rrn00|s2224|eth|shelly)[a-z0-9_]*/g, (x) => proxyName(this.data, x))}</div>` : nothing}
        ${r.spots?.length ? uiButton({ label: "Show on plan", kind: "text", onClick: () => this._showSpots(r.floor, r.spots.map((s) => ({ ...s, room: r.room }))) }) : nothing}</div>`;
    }

    async _runPinHealth() {
      this._busy = "pins";
      const r = await callWS(this, this.hass, { type: "pitterpatter/truth/health" });
      this._busy = null;
      if (r) this._pinHealth = r;
    }

    /** Forget the given flagged pins (after one confirmation), then check again:
     * every other row was worked out with those pins in place. */
    async _forgetPins(ids, what) {
      if (!(await confirmAsync(`Forget ${what}? This cannot be undone.`, { ok: "Forget", danger: true }))) return;
      this._busy = "pins";
      const gone = [];
      for (const id of ids) if (await callWS(this, this.hass, { type: "pitterpatter/truth/delete", mark_id: id })) gone.push(id);
      if (gone.length) toast(this, `${gone.length} pin${gone.length === 1 ? "" : "s"} forgotten`);
      // Off the card now: the check below can fail, and a forgotten pin must not stay listed.
      if (this._pinHealth) this._pinHealth = { ...this._pinHealth, pins: (this._pinHealth.pins || []).filter((p) => !gone.includes(p.id)) };
      await this._runPinHealth();
    }

    _renderPinHealth() {
      const h = this._pinHealth;
      const why = (p) => [
        p.reasons.includes("hurts") ? `${p.hurts} of the ${p.used_by} pin${p.used_by === 1 ? "" : "s"} it guides land${p.hurts === 1 ? "s" : ""} further off with it, ${fmtLen(p.net_m, this.hass, 1)} on average${p.worst ? ` (pin ${p.worst.id} by ${fmtLen(p.worst.m, this.hass, 1)})` : ""}. One of them may be in the wrong place, or the two places look alike to Bluetooth: check both.` : "",
        p.reasons.includes("far") ? `Its own readings put it ${fmtLen(p.own_m, this.hass, 1)} from the pin, far more than your other pins: it was probably not there the whole time.` : "",
        p.reasons.includes("duplicate") ? `A copy of pin ${p.duplicate_of}, from the same readings.` : "",
      ].filter(Boolean).join(" ");
      const copies = (h?.pins || []).filter((p) => p.reasons.length === 1 && p.reasons[0] === "duplicate").map((p) => p.id);
      const where = (g) => `${g.room || "outside every room"} (${g.floor})`;
      return html`<section class="card wide">
        <h3>Location pins</h3>
        <p class="small muted">A pin (Live page, "That's wrong") is the best help a place can get: fixes within about ${fmtLen(2, this.hass, 0)} of one land much closer. A pin in the wrong place does the opposite and pulls everything near it the wrong way. (A pin only guides a thing whose position uses the fingerprint match: "Apply best fit" after pinning turns that on when it lands closer.) The check looks for both: pins that make their neighbours land worse, and places where a thing rests with no pin near.</p>
        <div class="row">${uiButton({ label: this._busy === "pins" ? "Checking…" : h ? "Check again" : "Check pins", kind: h ? "outline" : "primary", disabled: this._busy === "pins", onClick: () => this._runPinHealth() })}
          ${h ? html`<span class="muted small">${h.checked} pin${h.checked === 1 ? "" : "s"} checked · ${h.pins.length ? `${h.pins.length} to look at again` : "none to look at again"} · ${h.gaps.length ? `${h.gaps.length} place${h.gaps.length === 1 ? "" : "s"} without a pin` : "no resting place without a pin"}</span>` : nothing}</div>
        ${h?.pins.length ? html`<h4>Pins to look at again</h4><div class="wrap"><table>
          <tr><th class="num">Pin</th><th>Thing</th><th>Floor</th><th>Placed</th><th>Why</th><th></th></tr>
          ${h.pins.map((p) => html`<tr><td class="num">${p.id}</td><td>${thingName(this.data, p.entity)}</td><td>${p.floor}</td><td>${p.t ? new Date(p.t * 1000).toLocaleDateString() : "—"}</td>
            <td class="small">${why(p)}</td><td>${uiButton({ label: "Forget", kind: "text", disabled: this._busy === "pins", onClick: () => this._forgetPins([p.id], `pin ${p.id}`) })}</td></tr>`)}
        </table></div>
        ${copies.length > 1 ? html`<div class="row">${uiButton({ label: `Forget the ${copies.length} copies`, kind: "outline", disabled: this._busy === "pins", onClick: () => this._forgetPins(copies, `the ${copies.length} copies`) })}</div>` : nothing}` : nothing}
        ${h?.gaps.length ? html`<h4>Places without a pin <span class="muted small">from the last ${fmtAge(h.history_hours * 3600)} of history</span></h4>
        <p class="small muted">The ring on the plan is where PitterPatter put the thing, which is only roughly where it was. Next time it is there, pin it at its real spot on the Live page.</p>
        <div class="wrap"><table>
          <tr><th>Thing</th><th>Rests in</th><th class="num">Time there</th><th class="num">Nearest pin</th><th></th></tr>
          ${h.gaps.map((g) => html`<tr><td>${thingName(this.data, g.entity)}</td><td>${where(g)}</td><td class="num">${fmtAge(g.hours * 3600)}</td>
            <td class="num">${g.nearest_pin_m != null ? fmtLen(g.nearest_pin_m, this.hass, 1) : "none on this floor"}</td>
            <td>${uiButton({ label: "Show on plan", kind: "text", onClick: () => this._showSpots(g.floor, [{ x: g.x, y: g.y, room: g.room, label: `pin ${thingName(this.data, g.entity)} when it is here` }]) })}</td></tr>`)}
        </table></div>` : nothing}
      </section>`;
    }

    static styles = [sharedStyles, widgetStyles, css`
      :host { display: block; overflow: auto; }
      .cols { grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); }
      .card.wide { grid-column: 1 / -1; }
      details { margin-top: 8px; }
      summary { cursor: pointer; }
      h4 { margin-top: 12px; }
      .floorplan { border-top: 1px solid var(--divider-color); margin-top: 10px; padding-top: 8px; }
      .floorplan h4 { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      canvas.errmap { width: 100%; height: 420px; display: block; border-radius: 8px; --pitterpatter-map-bg: var(--card-background-color, #fff); }
      .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 4px; vertical-align: -1px; }
      .errcard { border: 1px solid var(--divider-color); border-radius: 8px; padding: 8px 10px; margin-top: 6px; }
      p.warn { color: var(--warning-color, #c77800); font-weight: 600; }
      @media (max-width: 720px) { .cols { grid-template-columns: 1fr; } }
    `];
  }

  customElements.define(TAG, PitterPatterLabAdvice);
  return TAG;
}
