# Sextant: Lab

Shows how well [Sextant](https://github.com/davidcoulson/sextant) is doing, and
what would make it better. Sextant shows where people, pets and things are in
the house, in Home Assistant.

You do not need it for everyday use: it is for setting a house up and for
checking whether a change helped.

## What it needs

- Sextant 2026.12.28.2 or later, installed and set up. If it is missing or too
  old, Sextant: Lab waits and Repairs says what to do.
- Home Assistant 2026.10.0 or later, with the recorder on (it is, unless you
  turned it off).

## Install

1. In the Home Assistant Marketplace, add
   `https://github.com/davidcoulson/sextant-lab` as a custom repository of the
   type Integration, and download it.
2. Restart Home Assistant.
3. Under Settings > Devices & services, add **Sextant: Lab**. There is nothing
   to fill in.
4. Refresh the browser.

It adds two pages to Sextant, behind Setup and for administrators only.

## The Lab page

- **Stability**: how often each thing changes room, how many of those changes
  are flips, and how long it stays, from Home Assistant's recorder. Save a
  window as a baseline, change something, and compare. Baselines saved before
  you installed Sextant: Lab are still there.
- **Accuracy**: your location pins, worked out again with the settings in force
  now: how far off each one lands, and how often the room is right.
- **Try a room setting**: what another value would have done to the last hours.
  It changes nothing. It needs Sextant's election log: turn on **Expert mode**
  in Sextant, set **Election log (hours)** above 0 on the Tuning page, and let
  it record first.
- **Proxy self-test**: each proxy located from what the others hear, against
  where you placed it. It works from the samples of
  [Sextant: Calibration](https://github.com/davidcoulson/sextant-calibration).
- **Proxies against real fixes**: which proxies read far too short or too long.
  It needs the election log too.

## The Advice page

It takes the place of Sextant's own.

- **Where a proxy would help**: the rooms the proxies serve worst, with spots
  for new ones that you can show on the plan, and a map of the error to expect.
- **Location pins**: pins that make their neighbours worse, and places where a
  thing rests with no pin near.

## Load an update without a restart

After downloading an update, run this action (admins only), then refresh the
browser:

```yaml
action: sextant.reload_code
data:
  integration: sextant_lab
```

A restart works too, and is needed when an update changes the config flow or
the requirements.

## Disabling and removing

Delete the **Sextant: Lab** entry under Settings > Devices & services, then
remove the download in the Marketplace and restart Home Assistant. Where people,
pets and things are shown does not depend on it. Your baselines stay in Home
Assistant's storage, and are there again if you install it again.

## Problems and source

Report problems at [Sextant's issues](https://github.com/davidcoulson/sextant/issues).
This repository is built from `addons/sextant_lab` in
[Sextant's](https://github.com/davidcoulson/sextant), so send changes there.
