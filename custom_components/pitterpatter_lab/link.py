"""All that PitterPatter: Lab asks of PitterPatter, in one place.

It is asked through the object in hass.data["pitterpatter"]["api"], fetched anew each time, so a reload of PitterPatter's
code never leaves the add-on holding the old one.
"""
from .const import PARENT

# The parts of the interface this add-on calls. A core without one of them is too old, whatever its release says.
NEEDS = ("register_command", "proxies", "room_polygons", "thing_heights", "log_rows", "placement_evidence")


def core(hass):
    """PitterPatter's interface while it is set up, else None."""
    return (hass.data.get(PARENT) or {}).get("api")


def missing(api) -> list[str]:
    """What this add-on needs and the running core does not have."""
    return [name for name in NEEDS if not callable(getattr(api, name, None))]


def running(hass):
    """PitterPatter's interface, or a refusal while it is not there (it is reloading, say)."""
    api = core(hass)
    if api is None:
        raise ValueError("PitterPatter is not running")
    return api


def _corners(outline) -> list[dict]:
    """shortcut: one that crosses itself comes as several shapes, and only the largest is kept, as the core's own advice
    does; hand the shapes themselves on when the copied modules no longer have a twin in the core."""
    largest = max(getattr(outline, "geoms", [outline]), key=lambda shape: shape.area)
    return [{"x": x, "y": y} for x, y in largest.exterior.coords[:-1]]


def plan(hass) -> dict:
    """Rooms and placed proxies, in the shape of the core's layout that the copied modules read. It has nothing else."""
    api = running(hass)
    heights = api.thing_heights()
    return {
        "floor": [{
            "name": name, "scale": floor["scale"],
            "zones": [{"entity_id": room, "no_go": no_go, "cords": _corners(outline)}
                      for room, outline, no_go in api.room_polygons(name) if outline.area],   # one drawn as a line has none
            "receivers": [{"entity_id": slug, "height": p["height"],
                           "cords": {} if p["x"] is None or p["y"] is None else {"x": p["x"], "y": p["y"]}}
                          for slug, p in floor["proxies"].items()],
        } for name, floor in api.proxies()["floors"].items()],
        "thing_heights": heights["things"], "thing_height": heights["other"],
    }


def log_rows(hass, since: float):
    """The election log's rows from this time on. Reading them reads files: that is for the executor."""
    return running(hass).log_rows(since)


async def placement_evidence(hass) -> dict:
    """What the advice is worked out from: the self-test, the pins, the tracks and the ranges between the proxies."""
    return await running(hass).placement_evidence()
