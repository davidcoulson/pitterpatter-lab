"""What the proxies' ranges and places say: the report against real fixes, and where another proxy would help.

As stability.py: each answers one of PitterPatter's websocket commands, and a ValueError is a refusal.
"""
import time

from . import advice as advisor
from . import error_map, link, receiver_report


async def report(hass, msg) -> dict:
    """pitterpatter/receiver_report: each placed proxy's ranges against the fixes they went into, from the election log."""
    plan, since = link.plan(hass), time.time() - msg["hours"] * 3600.0
    if not plan["floor"]:
        raise ValueError("No floor plan yet")

    rows = link.log_rows(hass, since)

    def work():
        lines = receiver_report.report(rows, plan)
        return lines, receiver_report.silent(lines, plan)

    lines, quiet = await hass.async_add_executor_job(work)
    return {
        "hours": msg["hours"],
        "rows": [{"floor": f, "receiver": slug, "heard": n, "bias_m": bias, "off_m": off} for f, slug, n, bias, off in lines],
        "silent": [{"floor": f, "receiver": slug} for f, slug in quiet] if lines else [],
    }


async def advice(hass, msg) -> dict:
    """pitterpatter/advice: the rooms the proxies serve worst, where one would help, and each floor's predicted error."""
    plan = link.plan(hass)
    if not plan["floor"]:
        raise ValueError("No floor plan yet: add a floor and place proxies first")
    found = await link.placement_evidence(hass)   # of the same plan: the core reads it before it waits for anything

    def work() -> dict:
        out = advisor.advise(plan, found["selftest"], found["unplaced"], advisor.room_usage(found["room_log"]))
        placed = {r["entity_id"]: (f["name"], r["cords"]) for f in plan["floor"] for r in f["receivers"] if r["cords"]}
        errs = {r.get("entity"): r.get("error_m") for r in found["selftest"].get("receivers", [])}
        weak = [{"entity": s, "floor": placed[s][0], "x": float(placed[s][1]["x"]), "y": float(placed[s][1]["y"]), "error_m": errs.get(s)}
                for row in out["rooms"] for s in row.get("weak") or [] if s in placed]
        out.update(error_map.floor_maps(plan, found["pairs"], found["tracks"], found["pins"], weak))
        out["ignored"] = found["ignored"]
        return out

    return await hass.async_add_executor_job(work)
