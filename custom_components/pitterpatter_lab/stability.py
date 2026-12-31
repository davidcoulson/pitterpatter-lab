"""How steady the rooms are, from the recorder, and the baselines a window can be compared with.

Each function answers one of PitterPatter's websocket commands; PitterPatter has checked the caller and the fields.
A ValueError is a refusal whose text the page shows.
"""
import asyncio
from datetime import UTC, datetime, timedelta

from homeassistant.helpers.storage import Store

from . import kpi as metrics
from . import link
from .const import STORE_KEY


def _lock(hass) -> asyncio.Lock:
    """Around each read, change and save of the baselines. Kept in hass.data, so a reload of this code has the same one."""
    return hass.data.setdefault(f"{STORE_KEY}_lock", asyncio.Lock())


def _hours(msg) -> float:
    return max(0.25, min(float(msg.get("hours") or 12.0), 24 * 14))


async def compute(hass, hours: float) -> dict:
    """Room and floor stability over the last ``hours``."""
    ids = sorted(s.entity_id for s in hass.states.async_all("sensor") if s.entity_id.endswith(metrics.SUFFIXES))
    end = datetime.now(UTC)
    out = {"hours": hours, "generated_at": end.isoformat(), "entities": {}, "summary": {}}
    if not ids:
        return out
    try:
        from homeassistant.components.recorder import get_instance, history  # noqa: PLC0415 - a house can run without it
    except Exception as err:  # noqa: BLE001
        raise ValueError("the recorder is not available") from err
    try:
        states = await get_instance(hass).async_add_executor_job(
            history.get_significant_states, hass, end - timedelta(hours=hours), end, ids, None, True, True, True, True)
    except Exception as err:  # noqa: BLE001
        raise ValueError(f"recorder query failed: {err}") from err
    plan = link.plan(hass)

    def work() -> None:
        neighbours = metrics.room_neighbours(plan)   # what a far move is counted against
        for eid in ids:
            is_room = metrics.canonical(eid).endswith("_pitterpatter_room")
            out["entities"][eid] = metrics.compute_metrics(
                metrics.rows_from_recorder(states.get(eid)), hours, neighbours if is_room else None)
        out["summary"] = metrics.summarise(out["entities"])

    await hass.async_add_executor_job(work)
    return out


def _renamed(data):
    """A baseline saved when things were still called trackers, under today's keys."""
    if isinstance(data, dict):
        old, new = "changes_per_tracker_hour", "changes_per_thing_hour"
        return {new if k == old else k: _renamed(v) for k, v in data.items() if k != old or new not in data}
    return [_renamed(v) for v in data] if isinstance(data, list) else data


def _store(hass) -> Store:
    return Store(hass, 1, STORE_KEY)


async def _load(hass) -> dict:
    """{name: {"saved_at", "hours", "entities", "summary"}}. One that cannot be read is a refusal, never an empty
    answer: a save would put its one baseline in place of all of them."""
    try:
        data = await _store(hass).async_load()
    except Exception as err:  # noqa: BLE001
        raise ValueError(f"the saved baselines could not be read: {err}") from err
    if data is not None and not isinstance(data, dict):
        raise ValueError("the saved baselines could not be read: the file holds something else")
    return {name: _renamed(base) for name, base in (data or {}).items()}


async def kpi(hass, msg) -> dict:
    """pitterpatter/kpi: the window, and with ``baseline`` what changed since that one was saved."""
    result = await compute(hass, _hours(msg))
    if name := (msg.get("baseline") or "").strip():
        base = (await _load(hass)).get(name)
        if not isinstance(base, dict):
            raise ValueError(f"no KPI baseline named {name!r}")
        result["baseline"] = {"name": name, **{k: base.get(k) for k in ("saved_at", "hours", "summary")}}
        result["deltas"] = metrics.deltas(result, base)
    return result


async def baselines(hass, msg) -> dict:
    """pitterpatter/kpi/baselines, oldest first."""
    rows = [{"name": name, **{k: b.get(k) for k in ("saved_at", "hours", "summary")}, "things": len(b.get("entities") or {})}
            for name, b in (await _load(hass)).items() if isinstance(b, dict)]
    return {"baselines": sorted(rows, key=lambda r: r["saved_at"] or "")}


async def save(hass, msg) -> dict:
    """pitterpatter/kpi/baseline/save: work the window out now and keep it under ``name``."""
    name = msg["name"].strip()
    if not name or len(name) > 60:
        raise ValueError("baseline name must be 1-60 characters")
    result = await compute(hass, _hours(msg))
    if not any(m["states"] for m in result["entities"].values()):   # an empty window must not replace a real one
        raise ValueError("no zone sensors in the recorder window; nothing to save")
    async with _lock(hass):
        kept = await _load(hass)
        kept[name] = {"saved_at": result["generated_at"], "hours": result["hours"],
                      "entities": result["entities"], "summary": result["summary"]}
        await _store(hass).async_save(kept)
    return {"name": name, "saved_at": result["generated_at"], "things": len(result["entities"])}


async def delete(hass, msg) -> dict:
    """pitterpatter/kpi/baseline/delete."""
    async with _lock(hass):
        kept = await _load(hass)
        if msg["name"] not in kept:
            raise ValueError(f"no KPI baseline named {msg['name']!r}")
        del kept[msg["name"]]
        await _store(hass).async_save(kept)
    return {"deleted": msg["name"]}
