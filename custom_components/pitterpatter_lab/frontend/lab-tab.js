/**
 * The Lab tab: how steady the rooms are, how well the pins are met, what another room setting would have done, and
 * what the proxies' own ranges say. Defined when the tab is first opened, with the panel's own Lit and widgets.
 */
import { recall, remember, stale } from "./lab-model.js";

const TAG = "pitterpatter-lab-tab";
// The room settings the core's replay takes.
const REPLAY_KEYS = ["zone_switch_secs", "zone_switch_margin", "zone_prob_smoothing", "stationary_speed", "stationary_secs", "zone_lock_warmup_secs",
  "zone_unlock_margin", "zone_unlock_secs", "far_move_margin", "far_move_secs", "zone_anchor_inset_m", "zone_clear_secs", "zone_clear_inset_m", "zone_agree_secs", "habit_margin_gain", "motion_settle_secs", "motion_hold_release_m", "motion_hold_release_secs"];
const FAR_MOVES_HELP = "Moves per day to a room on the same floor that is not a neighbour (outlines more than 2.5 m apart). Walked moves pass through a room in between; these did not, so they are the ones to watch.";

export function define({ lit, ui }) {
  if (customElements.get(TAG)) return TAG;
  const { LitElement, html, css, nothing } = lit;
  const { sharedStyles, widgetStyles, fmtAge, fmtNum, fmtLen, toast, callWS, confirmAsync, uiField, uiSelect, uiButton, thingName, proxyName } = ui;

  class PitterPatterLabTab extends LitElement {
    static properties = {
      hass: { attribute: false }, data: { attribute: false },
      _busy: { state: true }, _selftest: { state: true }, _report: { state: true }, _accuracy: { state: true },
      _kpi: { state: true }, _kpiHours: { state: true }, _baselines: { state: true }, _baseline: { state: true }, _baselineName: { state: true },
      _replay: { state: true }, _replayKey: { state: true }, _replayValue: { state: true }, _replayHours: { state: true },
    };

    constructor() {
      super();
      this._selftest = recall("selftest");
      this._kpiHours = 12;
      this._baselines = [];
      this._baseline = "";
      this._baselineName = "";
      this._replayKey = "zone_switch_secs";
      this._replayValue = "";
      this._replayHours = 6;
    }

    connectedCallback() {
      super.connectedCallback();
      if (this.hass) this._loadBaselines();
    }

    render() {
      return html`<div class="page"><div class="cols">${this._renderKpi()}${this._renderAccuracy()}${this._renderReplay()}${this._renderSelftest()}${this._renderReport()}</div></div>`;
    }

    _accPill(m) {
      return html`<span class="pill ${m < 2 ? "ok" : m < 4 ? "warn" : "bad"}">${fmtLen(m, this.hass, 2)}</span>`;
    }

    async _runKpi() {
      this._busy = "kpi";
      const msg = { type: "pitterpatter/kpi", hours: this._kpiHours };
      if (this._baseline) msg.baseline = this._baseline;
      const r = await callWS(this, this.hass, msg);
      this._busy = null;
      if (r) this._kpi = r;
    }

    async _loadBaselines() {
      const r = await this.hass.callWS({ type: "pitterpatter/kpi/baselines" }).catch(() => null);
      if (r) {
        this._baselines = r.baselines || [];
        if (this._baseline && !this._baselines.some((b) => b.name === this._baseline)) this._baseline = "";
      }
    }

    async _saveBaseline() {
      const name = (this._baselineName || "").trim();
      if (!name) return;
      this._busy = "baseline";
      const r = await callWS(this, this.hass, { type: "pitterpatter/kpi/baseline/save", name, hours: this._kpiHours });
      this._busy = null;
      if (r) {
        toast(this, `Saved baseline "${r.name}" (${r.things} things, ${this._kpiHours} h)`);
        this._baselineName = "";
        await this._loadBaselines();
        this._baseline = r.name;
      }
    }

    async _deleteBaseline(name) {
      if (!name || !(await confirmAsync(`Delete the KPI baseline "${name}"?`, { ok: "Delete", danger: true }))) return;
      const r = await callWS(this, this.hass, { type: "pitterpatter/kpi/baseline/delete", name });
      if (r) { toast(this, `Deleted baseline "${name}"`); this._baseline = ""; if (this._kpi) this._kpi = { ...this._kpi, baseline: undefined, deltas: undefined }; await this._loadBaselines(); }
    }

    _renderKpi() {
      const k = this._kpi;
      const s = k?.summary || {};
      const d = k?.deltas;
      const ents = Object.entries(k?.entities || {}).filter(([e]) => e.endsWith("_pitterpatter_room")).sort((a, b) => (b[1].changes_per_hour ?? 0) - (a[1].changes_per_hour ?? 0));
      // Fewer changes / flips is better (green); a longer dwell is better.
      const lessIsBetter = (v, digits = 1, scale = 1) => v == null ? "—" : html`<span class=${v < 0 ? "good" : v > 0 ? "bad" : ""}>${v > 0 ? "+" : ""}${fmtNum(v * scale, digits)}</span>`;
      const moreIsBetter = (v) => v == null ? "—" : html`<span class=${v > 0 ? "good" : v < 0 ? "bad" : ""}>${v > 0 ? "+" : "−"}${fmtAge(Math.abs(v))}</span>`;
      const sz = d?.summary?.pitterpatter_room;
      const baselineOptions = [{ value: "", label: "no baseline" }, ...this._baselines.map((b) => ({ value: b.name, label: `${b.name} · ${b.hours} h · ${(b.saved_at || "").slice(0, 10)}` }))];
      const name = (e) => thingName(this.data, e.replace(/^sensor\./, "").replace(/_pitterpatter_room$/, ""));
      return html`<section class="card wide">
        <h3>Stability</h3>
        <div class="row">
          ${uiSelect({ label: "Window", value: this._kpiHours, options: [1, 3, 6, 12, 24, 48].map((h) => ({ value: h, label: `${h} h` })), onChange: (v) => { this._kpiHours = Number(v); }, style: "min-width: 110px" })}
          ${uiSelect({ label: "Compare with", value: this._baseline, options: baselineOptions, onChange: (v) => { this._baseline = v; }, style: "min-width: 240px" })}
          ${uiButton({ label: this._busy === "kpi" ? "Computing…" : "Compute", kind: "primary", disabled: this._busy === "kpi", onClick: () => this._runKpi() })}
          ${s.pitterpatter_room ? html`<span class="pill">${s.pitterpatter_room.changes_per_thing_hour} room changes / thing-h</span>
            <span class="pill">flip ratio ${s.pitterpatter_room.flip_ratio}</span><span class="pill">median dwell ${fmtAge(s.pitterpatter_room.median_of_median_dwell_s)}</span>
            ${s.pitterpatter_room.far_moves_per_thing_day != null ? html`<span class="pill" title=${FAR_MOVES_HELP}>${fmtNum(s.pitterpatter_room.far_moves_per_thing_day, 1)} far moves / thing-day</span>` : nothing}` : nothing}
          ${sz ? html`<span class="pill" title="this window minus the baseline">vs ${k.baseline.name}: ${lessIsBetter(sz.changes_per_thing_hour, 2)} chg/thing-h · ${lessIsBetter(sz.flip_ratio, 0, 100)} flip pts · ${moreIsBetter(sz.median_of_median_dwell_s)} dwell${sz.far_moves_per_thing_day != null ? html` · ${lessIsBetter(sz.far_moves_per_thing_day, 1)} far/day` : nothing}</span>` : nothing}
        </div>
        <div class="row">
          ${uiField({ label: "Save this window as a baseline", value: this._baselineName, placeholder: "e.g. fused 2026-09-17", onChange: (v) => { this._baselineName = v; }, style: "width: 260px" })}
          ${uiButton({ label: this._busy === "baseline" ? "Saving…" : "Save baseline", disabled: this._busy === "baseline" || !(this._baselineName || "").trim(), onClick: () => this._saveBaseline(), title: "Computes the selected window now and keeps it for later comparison" })}
          ${this._baseline ? uiButton({ label: "Delete baseline", kind: "danger", onClick: () => this._deleteBaseline(this._baseline) }) : nothing}
        </div>
        ${ents.length ? html`<div class="wrap"><table>
          <tr><th>Thing</th><th class="num">chg/h</th><th class="num">flip %</th><th class="num">dwell</th><th class="num">&lt;60 s %</th><th class="num" title=${FAR_MOVES_HELP}>far/day</th><th class="num">dead</th>${d ? html`<th class="num">Δ chg/h</th><th class="num">Δ flip pts</th><th class="num">Δ dwell</th><th class="num" title=${FAR_MOVES_HELP}>Δ far/day</th>` : nothing}</tr>
          ${ents.map(([e, m]) => html`<tr><td>${name(e)}</td><td class="num">${fmtNum(m.changes_per_hour, 1)}</td><td class="num">${m.flip_ratio != null ? fmtNum(m.flip_ratio * 100, 0) : "—"}</td><td class="num">${fmtAge(m.median_dwell_s)}</td><td class="num">${m.short_dwell_ratio != null ? fmtNum(m.short_dwell_ratio * 100, 0) : "—"}</td><td class="num">${m.far_moves_per_day != null ? fmtNum(m.far_moves_per_day, 1) : "—"}</td><td class="num">${m.dead}</td>${d ? html`<td class="num">${lessIsBetter(d.entities?.[e]?.changes_per_hour, 1)}</td><td class="num">${lessIsBetter(d.entities?.[e]?.flip_ratio, 0, 100)}</td><td class="num">${moreIsBetter(d.entities?.[e]?.median_dwell_s)}</td><td class="num">${lessIsBetter(d.entities?.[e]?.far_moves_per_day, 1)}</td>` : nothing}</tr>`)}
        </table></div>` : k ? html`<div class="muted small">No room sensors in the recorder window.</div>` : nothing}
      </section>`;
    }

    async _runAccuracy() {
      this._busy = "accuracy";
      const r = await callWS(this, this.hass, { type: "pitterpatter/truth/evaluate" });
      this._busy = null;
      if (r) this._accuracy = r;
    }

    _renderAccuracy() {
      const a = this._accuracy;
      const rows = Object.entries(a?.things || {}).sort((x, y) => y[1].mean_m - x[1].mean_m);
      return html`<section class="card wide">
        <h3>Accuracy <span class="muted small">against your location pins</span></h3>
        <p class="small muted">Every pin (Live page, "That's wrong") re-solved under the settings in force now: how far each thing lands from where you said it was, and how often it gets the room right.</p>
        <div class="row">${uiButton({ label: this._busy === "accuracy" ? "Evaluating…" : "Evaluate pins", kind: "primary", disabled: this._busy === "accuracy", onClick: () => this._runAccuracy() })}
          ${a ? html`<span class="pill">${(a.marks || []).length} pin${(a.marks || []).length === 1 ? "" : "s"}</span>` : nothing}</div>
        ${rows.length ? html`<div class="wrap"><table>
          <tr><th>Thing</th><th class="num">Pins</th><th class="num">Mean error</th><th class="num">Right room</th></tr>
          ${rows.map(([e, m]) => html`<tr><td>${thingName(this.data, e)}</td><td class="num">${m.marks}</td><td class="num">${fmtLen(m.mean_m, this.hass)}</td><td class="num">${Math.round(m.room_ok * 100)}%</td></tr>`)}
        </table></div>` : a ? html`<div class="muted small">No pins yet.</div>` : nothing}
      </section>`;
    }

    async _runReplay() {
      const value = Number(this._replayValue);
      if (this._replayValue === "" || !Number.isFinite(value)) { toast(this, "Enter a value to try"); return; }
      this._busy = "replay";
      const r = await callWS(this, this.hass, { type: "pitterpatter/replay", tuning: { [this._replayKey]: value }, hours: this._replayHours });
      this._busy = null;
      if (r) this._replay = { ...r, key: this._replayKey, value };
    }

    /** Try one room setting against the election log before applying it. */
    _renderReplay() {
      const spec = this.data?.tuning_spec || {};
      const keys = REPLAY_KEYS.filter((k) => spec[k]);
      const r = this._replay;
      const now = this.data?.layout?.tuning?.[this._replayKey] ?? spec[this._replayKey]?.default;
      const delta = (a, b) => html`<span class=${a < b ? "good" : a > b ? "bad" : ""}>${a} (${a > b ? "+" : ""}${a - b})</span>`;
      return html`<section class="card wide">
        <h3>Try a room setting <span class="muted small">replays the election log, changes nothing</span></h3>
        <div class="row">
          ${uiSelect({ label: "Setting", value: this._replayKey, options: keys.map((k) => ({ value: k, label: spec[k].label || k })), onChange: (v) => { this._replayKey = v; this._replay = null; }, style: "min-width: 240px" })}
          ${uiField({ label: `Value to try (now ${now ?? "default"})`, value: this._replayValue, onChange: (v) => { this._replayValue = v; }, style: "width: 180px" })}
          ${uiSelect({ label: "Window", value: this._replayHours, options: [1, 3, 6, 12, 24, 48].map((h) => ({ value: h, label: `${h} h` })), onChange: (v) => { this._replayHours = Number(v); }, style: "min-width: 110px" })}
          ${uiButton({ label: this._busy === "replay" ? "Replaying…" : "Replay", kind: "primary", disabled: !!this._busy, onClick: () => this._runReplay() })}
        </div>
        ${r?.note ? html`<p class="small">${r.note}</p>` : nothing}
        ${r ? html`<div class="wrap"><table>
          <tr><th></th><th class="num">Room switches</th><th class="num">Bounces</th></tr>
          <tr><td>As it is now</td><td class="num">${r.base.switches}</td><td class="num">${r.base.bounces}</td></tr>
          <tr><td><code>${r.key}</code> = ${r.value}</td><td class="num">${delta(r.trial.switches, r.base.switches)}</td><td class="num">${delta(r.trial.bounces, r.base.bounces)}</td></tr>
          ${Object.entries(r.things_changed || {}).map(([e, v]) => html`<tr><td style="padding-left: 22px" class="muted">${thingName(this.data, e)}</td><td class="num">${delta(v.trial.switches, v.base.switches)}</td><td class="num">${delta(v.trial.bounces, v.base.bounces)}</td></tr>`)}
        </table></div>
        <p class="small muted">${r.things} things over ${r.hours} h. A bounce is a switch undone within two minutes. The replay at today's settings matches ${fmtNum((r.base.agree ?? 0) * 100, 0)}% of what was published (${r.logged.switches} switches, ${r.logged.bounces} bounces): it is an estimate, so trust the difference more than the totals${(r.base.agree ?? 0) < 0.85 ? html`, <span class="bad">and not much at this match</span>` : nothing}.</p>` : html`<p class="small muted">Needs the election log: set <code>election_log_hours</code> above 0 on the Tuning page, under History and display, and let it record first.</p>`}
      </section>`;
    }

    async _runSelftest() {
      this._busy = "selftest";
      const r = await callWS(this, this.hass, { type: "pitterpatter/selftest" });
      this._busy = null;
      if (r) { this._selftest = { ...r, at: Date.now() }; remember("selftest", r); }
    }

    /** Move a proxy the self-test calls misplaced to where the others hear it.
     * Reads the stored plan fresh, so nothing saved since this page loaded is
     * undone; the server keeps the plan it replaces under Edit's History. */
    async _moveProxy(v) {
      const name = proxyName(this.data, v.entity);
      if (!(await confirmAsync(`Move ${name} ${fmtLen(v.error_m, this.hass, 1)} on the plan, to where the other proxies hear it${v.est_room ? ` (${v.est_room})` : ""}?\n\nDo this only if it really is there: a proxy behind a thick wall or inside a metal box can read far away while drawn in the right place. The plan as it is now is kept under History on the Edit page.`, { ok: "Move it" }))) return;
      this._busy = "selftest";
      const d = await callWS(this, this.hass, { type: "pitterpatter/layout/get" });
      const rec = (d?.layout?.floor || []).find((f) => f.name === v.floor)?.receivers?.find((r) => String(r.entity_id) === v.entity);
      // Moved since the test ran: its answer is about the old place.
      const stale = rec && (Math.abs(rec.cords?.x - v.known[0]) > 0.06 || Math.abs(rec.cords?.y - v.known[1]) > 0.06);
      const saved = rec && !stale && (rec.cords = { ...rec.cords, x: v.est[0], y: v.est[1] })
        && await callWS(this, this.hass, { type: "pitterpatter/layout/save", layout: d.layout });
      this._busy = null;
      if (!saved) {
        if (d && !rec) toast(this, `${name} is no longer on ${v.floor}`);
        else if (stale) { toast(this, `${name} was moved since this test; running it again`); this._runSelftest(); }
        return;
      }
      toast(this, `${name} moved`);
      this.dispatchEvent(new CustomEvent("layout-changed", { bubbles: true, composed: true }));
      this._runSelftest();
    }

    _renderSelftest() {
      const st = this._selftest;
      const bd = st?.breakdown;
      const solved = st?.result?.receivers || [];
      const unsolved = st?.result?.unsolved || [];
      const cell = (m) => (m != null ? fmtLen(m, this.hass, 2) : "—");
      // A floor whose every proxy is unsolved with nobody hearing it has no
      // calibration samples at all (PitterPatter: Calibration is not installed, or its
      // window holds the last manual run's floor), which is a different message
      // from "the geometry did not converge".
      const noSamples = new Set((bd?.floors || []).filter((f) => !f.solved && f.unsolved
        && unsolved.filter((u) => u.floor === f.floor).every((u) => !u.heard_by)).map((f) => f.floor));
      const count = (r) => (r.solved || r.unsolved
        ? html`${r.solved}${r.unsolved ? html` <span class="muted small">+${r.unsolved} unsolved</span>` : nothing}`
        : html`<span class="muted small">no proxy</span>`);
      return html`<section class="card">
        <h3>Proxy self-test</h3>
        <p class="small muted">Leave-one-out: each proxy is located from the others' ranges to it and compared with where it is placed. Read it by room: a whole-house figure hides which rooms the proxies place well and which they do not. It works from the samples of the add-on <a href="https://github.com/davidcoulson/pitterpatter-calibration" target="_blank" rel="noopener">PitterPatter: Calibration</a>, so a floor only has figures once that has sampled it: turn on <b>Auto calibration</b> on its Calibration page to keep every floor sampled.</p>
        <div class="row">${uiButton({ label: this._busy === "selftest" ? "Running…" : st ? "Refresh" : "Run self-test", kind: stale(st) || !st ? "primary" : "outline", disabled: this._busy === "selftest", onClick: () => this._runSelftest() })}
          ${stale(st) ? html`<span class="pill warn">over an hour old</span>` : nothing}
          ${st && st.state != null ? html`<span class="muted small">${st.at ? `run ${fmtAge((Date.now() - st.at) / 1000)} ago · ` : ""}whole house</span> ${this._accPill(Number(st.state))}` : nothing}</div>
        ${bd ? html`<div class="wrap"><table>
          <tr><th>Floor / room</th><th class="num">Proxies</th><th class="num">Median</th><th class="num">CEP95</th><th>Worst proxy</th></tr>
          ${bd.floors.map((f) => html`
            <tr class="grouphead"><td><b>${f.floor}</b></td><td class="num">${count(f)}</td><td class="num">${cell(f.cep50_m)}</td><td class="num">${f.cep95_m != null ? this._accPill(f.cep95_m) : "—"}</td><td>${noSamples.has(f.floor) ? html`<span class="muted small">no calibration samples for this floor yet</span>` : f.worst ? proxyName(this.data, f.worst) : ""}</td></tr>
            ${bd.rooms.filter((r) => r.floor === f.floor).map((r) => html`<tr><td style="padding-left: 22px">${r.room ?? html`<span class="muted">outside any room</span>`}</td><td class="num">${count(r)}</td><td class="num">${cell(r.cep50_m)}</td><td class="num">${r.cep95_m != null ? this._accPill(r.cep95_m) : "—"}</td><td>${r.worst ? proxyName(this.data, r.worst) : ""}</td></tr>`)}`)}
        </table></div>
        ${solved.filter((v) => v.misplaced).map((v) => html`<div class="row"><span class="pill warn">placement?</span>
          <span><b>${proxyName(this.data, v.entity)}</b> is drawn in ${v.room ?? v.floor}, but ${v.heard_by} proxies agree it is ${fmtLen(v.error_m, this.hass, 1)} away${v.est_room && v.est_room !== v.room ? html`, in ${v.est_room}` : nothing}. <span class="muted small">Their ranges miss that spot by ${fmtLen(v.fit_m, this.hass, 1)} and the drawn one by ${fmtLen(v.placed_fit_m, this.hass, 1)}.</span></span>
          ${uiButton({ label: "Move it there", kind: "outline", disabled: !!this._busy, onClick: () => this._moveProxy(v) })}</div>`)}
        <details><summary>Every proxy (${solved.length} solved${unsolved.length ? `, ${unsolved.length} unsolved` : ""})</summary>
          <div class="wrap"><table><tr><th>Proxy</th><th>Room</th><th class="num">Error</th><th class="num">Heard by</th></tr>
            ${[...solved].sort((a, b) => (b.error_m ?? -1) - (a.error_m ?? -1)).map((v) => html`<tr><td>${proxyName(this.data, v.entity)}</td><td class="muted">${v.floor}${v.room ? ` · ${v.room}` : ""}</td><td class="num">${fmtLen(v.error_m, this.hass, 2)}</td><td class="num">${v.heard_by}</td></tr>`)}
            ${unsolved.map((v) => html`<tr><td>${proxyName(this.data, v.entity)}</td><td class="muted">${v.floor}${v.room ? ` · ${v.room}` : ""}</td><td class="num"><span class="muted">unsolved${v.reason ? ` (${v.reason})` : ""}</span></td><td class="num">${v.heard_by}</td></tr>`)}
          </table></div>
        </details>` : nothing}
      </section>`;
    }

    async _runReport() {
      this._busy = "report";
      const r = await callWS(this, this.hass, { type: "pitterpatter/receiver_report", hours: 6 });
      this._busy = null;
      if (r) this._report = r;
    }

    _renderReport() {
      const r = this._report;
      // Worst first: the proxies whose ranges disagree most with the fixes.
      const rows = [...(r?.rows || [])].sort((a, b) => Math.abs(b.bias_m) - Math.abs(a.bias_m));
      const len = (m) => `${m > 0 ? "+" : ""}${fmtLen(m, this.hass, 1)}`;
      return html`<section class="card">
        <h3>Proxies against real fixes</h3>
        <p class="small muted">Each proxy's ranges set against the fixes they went into, from the election log: a proxy that reads far short or long of where things were placed is misplaced or needs calibrating. Unlike the self-test this uses the things you track, not the proxies hearing each other. It needs the election log (Tuning, Election log hours). A fix that came mostly from fingerprints can make a healthy proxy look off, so trust a proxy that is off across many readings.</p>
        <div class="row">${uiButton({ label: this._busy === "report" ? "Reading…" : r ? "Refresh" : "Read the last 6 hours", kind: r ? "outline" : "primary", disabled: !!this._busy, onClick: () => this._runReport() })}</div>
        ${r && !rows.length ? html`<p class="small muted">Nothing to read: the election log holds no range fixes for the last ${r.hours} hours.</p>` : nothing}
        ${rows.length ? html`<div class="wrap"><table>
          <tr><th>Proxy</th><th>Floor</th><th class="num">Heard</th><th class="num">Reads</th><th class="num">Off by</th></tr>
          ${rows.slice(0, 12).map((v) => html`<tr><td>${proxyName(this.data, v.receiver)}</td><td class="muted">${v.floor}</td><td class="num">${v.heard}</td>
            <td class="num">${Math.abs(v.bias_m) >= 2 ? html`<span class="pill warn">${len(v.bias_m)}</span>` : len(v.bias_m)}</td><td class="num">${fmtLen(v.off_m, this.hass, 1)}</td></tr>`)}
        </table></div>
        <p class="small muted">Reads: the usual gap between its range and the distance to the fix (minus is short). Off by: the typical size of that gap. ${rows.length > 12 ? `The worst 12 of ${rows.length}.` : ""}</p>` : nothing}
        ${r?.silent?.length ? html`<details><summary>${r.silent.length} placed prox${r.silent.length === 1 ? "y" : "ies"} in no fix</summary>
          <p class="small">${r.silent.map((v) => `${proxyName(this.data, v.receiver)} (${v.floor})`).join(", ")}</p></details>` : nothing}
      </section>`;
    }

    static styles = [sharedStyles, widgetStyles, css`
      :host { display: block; overflow: auto; }
      .cols { grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); }
      .card.wide { grid-column: 1 / -1; }
      details { margin-top: 8px; }
      summary { cursor: pointer; }
      h4 { margin-top: 12px; }
      .good { color: var(--success-color, #2e7d32); font-weight: 600; }
      .bad { color: var(--error-color, #c62828); font-weight: 600; }
      @media (max-width: 720px) { .cols { grid-template-columns: 1fr; } }
    `];
  }

  customElements.define(TAG, PitterPatterLabTab);
  return TAG;
}
