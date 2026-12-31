"""Room switches and the ones undone at once, as the core's replay.py counts them."""
BOUNCE_WINDOW_S = 120.0


def switches(series) -> list:
    """(thing, t, from, to) for each room change on one floor."""
    return [(e, t1, z0, z1) for e, s in series.items()
            for (_t0, f0, z0), (t1, f1, z1) in zip(s, s[1:]) if f0 == f1 and z0 != z1 and z0 and z1]


def bounce_pairs(sw) -> list:
    """(A, B) for each switch undone within BOUNCE_WINDOW_S: A to B and straight back."""
    by = {}
    for e, t, a, b in sw:
        by.setdefault(e, []).append((t, a, b))
    return [(a0, b0) for lst in by.values() for (t0, a0, b0), (t1, a1, b1) in zip(lst, lst[1:])
            if b1 == a0 and a1 == b0 and t1 - t0 <= BOUNCE_WINDOW_S]
