# PitterPatter: Lab

Shows how well [PitterPatter](https://github.com/davidcoulson/pitterpatter) is doing, and
what would make it better. PitterPatter shows where people, pets and things are in
the house, in Home Assistant. It works that out from what your Bluetooth
proxies hear. PitterPatter: Lab tells you how steady and how accurate the positions
are, what another setting would have done, and where one more proxy would help.

You do not need it for everyday use: it is for setting a house up and for
checking whether a change helped.

## What it needs

- PitterPatter 2026.12.28.2 or later, installed and set up, with a floor plan and
  proxies placed on it. If PitterPatter is missing or too old, PitterPatter: Lab waits
  and Repairs says what to do.
- Home Assistant 2026.10.0 or later, with the recorder on (it is, unless you
  turned it off).

Some parts need more:

| Part | Also needs |
|---|---|
| Proxy self-test, and the measured half of the Advice page | the samples of the add-on [PitterPatter: Calibration](https://github.com/davidcoulson/pitterpatter-calibration) |
| Accuracy, Location pins | location pins made on PitterPatter's [Live page](https://github.com/davidcoulson/pitterpatter/blob/main/docs/live.md#location-pins) |
| Try a room setting, Proxies against real fixes | PitterPatter's election log, see below |

The **election log** is PitterPatter's record of each floor decision. It is off to
start with. Turn on **Expert mode** in PitterPatter, set **Election log (hours)**
above 0 on the [Tuning page](https://github.com/davidcoulson/pitterpatter/blob/main/docs/tuning.md),
and let it record for a while.

## Install

1. In the Home Assistant Marketplace, add
   `https://github.com/davidcoulson/pitterpatter-lab` as a custom repository of the
   type Integration, and download it.
2. Restart Home Assistant.
3. Under Settings > Devices & services, add **PitterPatter: Lab**. There is nothing
   to fill in.
4. Refresh the browser.

It adds two pages to PitterPatter, **Lab** and **Advice**, under Settings → Expert tools and for
administrators only.

## The Lab page

### Stability

For each thing, from Home Assistant's recorder, over the last 1, 3, 6, 12, 24
or 48 hours. Press **Compute**.

| Column | What it is |
|---|---|
| chg/h | room changes per hour |
| flip % | share of changes that were there and back (A, B, A) |
| dwell | how long it typically stays in a room (the median) |
| <60 s % | share of stays shorter than a minute |
| far/day | far moves a day: changes to a room on the same floor whose outline is more than 2.5 m from the previous room's |
| dead | times the sensor went unavailable or unknown |

A walk between two rooms that far apart passes through a room in between, so a
far move with no room in between is usually a position that jumped. Some far
moves are normal, pets' included. The level matters less than a rise after you
change something.

To compare before and after a change, type a name under **Save this window as a
baseline** and press **Save baseline**. Later, choose it under **Compare with**:
the differences turn green where the new window is better. **Delete baseline**
removes it. Baselines saved before you installed PitterPatter: Lab are still there.

### Accuracy

Press **Evaluate pins**. Every location pin is worked out again with the
settings in force now. For each thing you get the number of pins, how far off
they land on average, and how often the room is right. The stability figures
cannot tell you that.

### Try a room setting

Shows what another value would have done, before you use it. Pick one of the
room election's settings, a value and a window (1 to 48 hours, 6 to start
with). PitterPatter goes through the election log twice, once with your settings as
they are and once with the new value, and shows the room switches and bounces
(a switch undone within two minutes) for each, with the things that change
most. It changes nothing.

The result is an estimate, because the log does not hold everything PitterPatter
knew at the time: how unsure each position was is only approximated, and floor
changes that were being held back are not known, so room switches they delayed
are counted as made. The card says how much of what was really published it
reproduces with today's settings. Trust the difference between the two rows
more than the totals.

### Proxy self-test

Press **Run self-test**. It takes each proxy in turn, hides it, locates it from
what the other proxies hear of its beacon, and measures how far that lands from
where you placed it. The result is broken down by floor and by room: the number
of proxies, the median error, CEP95 (19 out of 20 proxies land closer than
this) and the worst proxy. Rooms with no proxy are listed as such, because one
figure for the whole house hides which rooms the proxies place well. **Every
proxy** lists each one, with the reason where one could not be worked out.

A proxy the others agree is somewhere else is called out above the table: at
least five proxies hear it, their readings meet at a spot 3 m or more from
where it is drawn, and they fit that spot to within 2 m (median) and at least
twice as well as the drawn one. That is
usually a proxy placed in the wrong room or on the wrong side of one. **Move it
there** draws it at that spot. Check first, because a proxy behind a thick wall
or in a metal box can read far away while it is drawn right. The plan it
replaces is kept under **History** on the Edit page (with Expert on).

A floor has figures once PitterPatter: Calibration has sampled it. Keep its **Auto
calibration** on to cover the whole house.

### Proxies against real fixes

Press **Read the last 6 hours**. From the election log, it lists up to twelve
proxies that read most consistently long or short against the positions they
went into (the typical difference, counting long as plus and short as minus),
with how often each was heard. A proxy that is as often long as short ranks low,
however far off its single readings are. A proxy that is always off the
same way is probably drawn in the wrong place or needs calibrating. Proxies
that are placed but took part in no position are listed too.

## The Advice page

It opens in the Advice tab of PitterPatter's panel.

![The Advice page: one change plan per floor, worst floor first, each with its own tally and a button that marks every suggested spot on the plan](https://raw.githubusercontent.com/davidcoulson/pitterpatter/main/img/screenshots/pitterpatter-advice.png)

### Where a proxy would help

Press **Analyse the house**, and every room on every floor is judged two ways:

- **measured**: in the self-test, how far the proxies placed in the room land
  from where they are placed (median, and the worst one);
- **geometric**: for points all over the room, how far away the third-nearest
  proxy on the floor is (a position needs three) and whether the three nearest
  all sit to one side of the point.

Without the samples of PitterPatter: Calibration the rooms are judged on where the
proxies are alone. Keep its **Auto calibration** on for the analysis to see
every floor.

Each room also shows how much it is used, from PitterPatter's person log (the last
48 hours, unless the `person_log_hours` setting says otherwise):

- **Time here**: the room's share of the time people spent in the rooms listed.
  Pets that are tracked as persons count too. Time away, Outside, or at home
  with no room known, is left out.
- **Bounces**: how many times someone was put into this room, or out of it, and
  straight back within two minutes. A person rarely does that; a position that
  cannot settle between two rooms does. A bounce counts for both rooms, because
  the log cannot say which of the two the person was in.

A dash means the log never names the room: nobody was placed there, the log is
off, or it has only just started. A dash is not a zero.

The rooms are grouped into one change plan per floor. The rooms that need
something are listed most used first, so poor coverage where people spend their
day comes before a closet with no proxy. Rooms with the same use, or none
recorded, are listed worst first. The floors follow the same order: the floor
whose flagged rooms are used most first, then the floor with the worst single
room. Each floor heading says how many rooms are flagged and how many proxies
to add, so you can take one floor at a time with one list.

Each room gets an issue:

| Issue | Meaning | What it suggests |
|---|---|---|
| no proxy | nothing placed in the room | a wall spot, unless the neighbours' proxies already reach all of it |
| weak proxy | one proxy lands far off while the rest of the room is fine | check that the proxy is where the plan shows; move it off metal and out of cupboards |
| coverage | more than 15 % of the room lacks a third proxy within 5 m or has its three nearest to one side, and the measured error is over 2 m or unknown | one or two wall spots, chosen one at a time to cover what is still uncovered |
| one-sided | the same, where the three nearest sit to one side for more than half the room | the same |
| noisy | covered, but the proxies in the room typically land more than 2 m off | check the floor's scale and each proxy's position, set mount heights; in a room with three proxies or fewer, one spot on the far wall |
| ok | nothing wrong found: the proxies land within 2 m, or there is nothing measured and the room is covered | nothing |

Suggested spots sit just inside a wall, where an outlet or a switch would be.
**Show on plan** opens the Edit page on that floor with one room's spots
marked, and **Show all N on this floor** marks every spot the floor needs at
once, each ring labelled with its room. The plan fades behind the rings while
they are shown, and the rings are numbered. Placing a proxy there is the usual
Place tool.

Proxies that are heard but sit on no floor are listed at the top, each with one
of the suggested spots, neediest first, for as long as there are spots left. If you leave one off the plan on purpose (a kiosk, a
test board, an outdoor proxy), press **Ignore** next to it, and **Un-ignore** to
list it again. That is PitterPatter's own list, which its
[Proxies page](https://github.com/davidcoulson/pitterpatter/blob/main/docs/proxies.md)
uses too.

### Error map

![The Advice page's error map for a basement: green near the proxies, red across the far end of the big room, three purple squares where things measured bad, and two numbered stars on the walls where a proxy would help most](https://raw.githubusercontent.com/davidcoulson/pitterpatter/main/img/screenshots/pitterpatter-advice-map.png)

Above the tables, each floor is drawn as a picture of how far off a position is
likely to be at each point: green where the proxies surround the spot and hear
well, red where they do not. It is predicted from where the proxies are placed
and how well they hear each other (once eight pairs of proxies have heard each
other; until then a default is used), so read the colours as a ranking of
places on the floor. The metres in the legend are rough. Anywhere with fewer
than three proxies within 15 m is red: PitterPatter will not place from two.

**Purple squares** are where it measured bad, whatever the prediction says.
Each is a 1 m square, and it turns purple for any of:

- a location pin that the current settings place 3 m or more from where it was
  pinned;
- a proxy the table calls **weak proxy**;
- a **floor flip**: something was put on another floor and was back on this one
  within three minutes, within 3 m of where it left;
- a **jump**: something was put 4 m or more away and was back within 1.5 m of
  where it started inside a minute.

Flips and jumps count only when one square has three of them, spread over at
least two different hours, so one bad moment does not paint a square. People
and pets count the same, and pets find the problems sooner: they move around
more. Flips and jumps come from the position history, so a longer
`history_hours` on the
[Tuning page](https://github.com/davidcoulson/pitterpatter/blob/main/docs/tuning.md)
finds more.

**Stars** are where one more proxy would shrink the error most, at most two a
floor and at least 2 m apart, numbered in the order to add them. Like the
table's spots they sit on a wall, and they favour the rooms where people and
pets spend their time (every room counts for at least ten minutes, so an unused
room is not ignored). A star that would improve the floor by less than 3 % is
left out, so a floor that is already fine gets none. A floor with one proxy or
none, where one more still would not make three, says so instead.

**With the suggested proxies** redraws the floor as if the starred proxies were
already placed, so you can see what you would get before you drill. Click a
room to see its row from the table, or a purple square to see what went wrong
there, how often, and for which things.

The map is drawn from the plan as it was when you pressed **Analyse the
house**. Move a proxy, a room or the scale afterwards and the map says so until
you press **Refresh**.

### Location pins

A location pin ("That's wrong" on the Live page) is the best help a
place can get: fixes within about 2 m of a pin land much closer. A pin in the
wrong place does the opposite and pulls everything near it the wrong way.
**Check pins** looks for both. (A pin only guides a thing whose position uses
the fingerprint match. **Apply best fit** after pinning turns that on when it
lands closer.)

**Pins to look at again** lists a pin when:

- the pins it guides land further off with it than without it (half a metre or
  more on average, and more of them worse than better). One of the two may be
  in the wrong place, or the two places may look alike to Bluetooth; the row
  names the neighbour it disagrees with most, so check both;
- its own readings put the thing 6 m or more from the pin, and at least twice
  as far as your pins usually read, so the thing was probably not there for the
  whole time the pin was taken from;
- it is a copy of another pin, made from exactly the same readings.

**Forget** removes a pin for good. A pin the check lists is worth a look, not
proof: forget it if you are not sure the thing was there, and pin the place
again next time.

**Places without a pin** lists where a thing has spent two hours or more of the
history PitterPatter keeps with no pin within 2 m. **Show on plan** rings the place.
The ring is where PitterPatter put the thing, which is only roughly where it was, so
pin it at its real spot the next time it is there.

## Websocket commands

PitterPatter: Lab has no settings, entities or actions of its own. It answers these
websocket commands, for administrators: `pitterpatter/kpi`,
`pitterpatter/kpi/baselines`, `pitterpatter/kpi/baseline/save`,
`pitterpatter/kpi/baseline/delete`, `pitterpatter/receiver_report` and `pitterpatter/advice`.

## While it is not loaded

The Lab and Advice pages are not
there, and the websocket commands above answer with the error `pitterpatter_error`. Positions, rooms
and PitterPatter's sensors are not affected, including
`sensor.pitterpatter_position_accuracy`.

## Load an update without a restart

After downloading an update, run this action (admins only), then refresh the
browser:

```yaml
action: pitterpatter.reload_code
data:
  integration: pitterpatter_lab
```

A restart works too, and is needed when an update changes the config flow or
the requirements.

## Disabling and removing

Delete the **PitterPatter: Lab** entry under Settings > Devices & services, then
remove the download in the Marketplace and restart Home Assistant. Where people,
pets and things are shown does not depend on it. Your baselines stay in Home
Assistant's storage, and are there again if you install it again.

## Problems and source

Report problems at [PitterPatter's issues](https://github.com/davidcoulson/pitterpatter/issues).
This repository is built from `addons/pitterpatter_lab` in
[PitterPatter's](https://github.com/davidcoulson/pitterpatter), so send changes there.
