"""Names and versions; imports nothing, so the config flow loads quickly."""
DOMAIN = "sextant_lab"

# The integration this one adds to, and the oldest release and the interface versions (its api.py) it works with.
PARENT = "sextant"
PARENT_NAME = "Sextant"
PARENT_URL = "https://github.com/davidcoulson/sextant"
# shortcut: a placeholder, set it to the first release whose interface has all of link.NEEDS before this is published
MIN_SEXTANT = "2026.12.28.2"
INTERFACES = (1,)
# The baselines keep the file they have in the core.
STORE_KEY = "sextant_kpi_baselines"
