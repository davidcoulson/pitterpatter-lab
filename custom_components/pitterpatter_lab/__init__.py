"""PitterPatter: Lab, an add-on to PitterPatter: how well it is doing, and what would help.

It imports nothing from PitterPatter; all it asks of it is in link.py.
"""
import asyncio
import json
from pathlib import Path

from homeassistant.config_entries import SIGNAL_CONFIG_ENTRY_CHANGED, ConfigEntryChange, ConfigEntryState
from homeassistant.core import callback
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from . import link, proxies, requires, resources, stability
from .const import DOMAIN, INTERFACES, MIN_PITTERPATTER, PARENT, PARENT_NAME, PARENT_URL

# The version this module's code is, read at import (which runs in the import executor).
_CODE_VERSION = json.loads((Path(__file__).parent / "manifest.json").read_text())["version"]

_HALFWAY = (ConfigEntryState.SETUP_IN_PROGRESS, ConfigEntryState.UNLOAD_IN_PROGRESS)

# PitterPatter's websocket commands this answers. It has checked the fields, and that the caller is an administrator.
_COMMANDS = {
    "pitterpatter/kpi": stability.kpi,
    "pitterpatter/kpi/baselines": stability.baselines,
    "pitterpatter/kpi/baseline/save": stability.save,
    "pitterpatter/kpi/baseline/delete": stability.delete,
    "pitterpatter/receiver_report": proxies.report,
    "pitterpatter/advice": proxies.advice,
}


def _parent_entries(hass) -> list:
    return hass.config_entries.async_entries(PARENT, include_ignore=False, include_disabled=False)


async def check_parent(hass) -> bool:
    """Whether a PitterPatter this add-on can use is running; when not, Repairs says what to do about it."""
    # Read first, so nothing changes between the verdict and what the caller does with it.
    on_disk = await hass.async_add_executor_job(
        requires.read_manifest_version, hass.config.path(f"custom_components/{PARENT}/manifest.json"))
    entries, api = _parent_entries(hass), link.core(hass)
    if not entries:
        state = "missing"
    # By its state, not the flag "pitterpatter_reloading": that is still set when hot_reload fires.
    elif not any(entry.state is ConfigEntryState.LOADED for entry in entries):
        return False   # starting, or failed, which Home Assistant shows itself: the notice stays as it is
    elif api is not None and api.interface > max(INTERFACES):
        state = "too_new"
    elif api is None or api.interface not in INTERFACES or requires.verdict(True, api.release, MIN_PITTERPATTER) != "ok":
        have = requires.parse_version(on_disk)
        # The update is there but the old code still runs: updating again would not help.
        state = "not_loaded" if have is not None and have >= requires.parse_version(MIN_PITTERPATTER) else "too_old"
    elif link.missing(api):
        state = "too_old"   # a build of that release from before it had them
    else:
        state = "ok"
    return requires.report(hass, domain=DOMAIN, needs=PARENT, name=PARENT_NAME, url=PARENT_URL, state=state,
                           installed=on_disk if api is None else api.release, minimum=MIN_PITTERPATTER)


def _clear_marketplace_restart(hass) -> None:
    """Drop Marketplace's "restart to finish the update" repair once that version runs: it cannot see reload_code."""
    # shortcut: no check for an update that changed only frontend files (the core's same_code case), add it if a stale notice is seen
    for (domain, issue_id), issue in list(ir.async_get(hass).issues.items()):
        if (domain == "marketplace" and issue_id.startswith("restart_required_")
                and issue.issue_domain == DOMAIN and issue_id.endswith(f"/{_CODE_VERSION}")):
            ir.async_delete_issue(hass, domain, issue_id)


async def async_setup_entry(hass, entry) -> bool:
    """Set up, or wait for PitterPatter: Home Assistant tries again by itself."""
    if not await check_parent(hass):
        raise ConfigEntryNotReady("Waiting for a PitterPatter that this version can use; if PitterPatter is running, see Repairs")
    await hass.data["pitterpatter"]["api"].take_over(DOMAIN, entry)   # an install from before the rename: its entry's devices and entities
    _clear_marketplace_restart(hass)

    async def _check_again() -> None:
        # Halfway through a setup or unload there is no verdict yet, and its end is another change.
        if not await check_parent(hass) and not any(e.state in _HALFWAY for e in _parent_entries(hass)):
            hass.config_entries.async_schedule_reload(entry.entry_id)   # and that setup waits

    @callback
    def _on_entry_change(change, changed) -> None:
        """Any integration's config entry was added, removed or changed state."""
        # An ordinary reload of PitterPatter passes through these states; a disabled one stays there.
        if changed.domain == PARENT and (change is not ConfigEntryChange.UPDATED or changed.disabled_by
                                         or changed.state not in (ConfigEntryState.NOT_LOADED, *_HALFWAY)):
            entry.async_create_background_task(hass, _check_again(), f"{DOMAIN} check {PARENT}")

    @callback
    def _on_hot_reload(event) -> None:
        if event.data.get("domain") == PARENT:
            entry.async_create_background_task(hass, _check_again(), f"{DOMAIN} check {PARENT}")

    removers = [async_dispatcher_connect(hass, SIGNAL_CONFIG_ENTRY_CHANGED, _on_entry_change),
                hass.bus.async_listen("hot_reload", _on_hot_reload)]
    try:
        try:
            for name, handler in _COMMANDS.items():
                removers.append(link.core(hass).register_command(name, handler))
        except ValueError as err:   # a core that does not hand this command out
            requires.report(hass, domain=DOMAIN, needs=PARENT, name=PARENT_NAME, url=PARENT_URL, state="too_old",
                            installed=link.core(hass).release, minimum=MIN_PITTERPATTER)
            raise ConfigEntryNotReady(f"This PitterPatter does not work with it yet: {err}") from err
        await resources.async_load(hass, entry, _CODE_VERSION)
    # A cancellation too. A failed setup is never unloaded, so nothing may be left.
    except (Exception, asyncio.CancelledError):
        for remove in removers:
            remove()
        raise
    for remove in removers:
        entry.async_on_unload(remove)
    return True


async def async_unload_entry(hass, entry) -> bool:
    """Nothing of its own to stop: what setup registered goes with the entry, and the static paths stay (resources.py)."""
    return True


async def async_remove_entry(hass, entry) -> None:
    """Drop its notice, which one removed while it waited would leave until a restart."""
    ir.async_delete_issue(hass, DOMAIN, f"needs_{PARENT}")
