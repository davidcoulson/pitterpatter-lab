"""Names and versions; imports nothing, so the config flow loads quickly."""
DOMAIN = "pitterpatter_lab"

# The integration this one adds to, and the oldest release and the interface versions (its api.py) it works with.
PARENT = "pitterpatter"
PARENT_NAME = "PitterPatter"
PARENT_URL = "https://github.com/davidcoulson/pitterpatter"
# shortcut: a placeholder, set it to the first release whose interface has all of link.NEEDS before this is published
MIN_PITTERPATTER = "2026.12.28.2"
INTERFACES = (1,)
# The baselines keep the file they have in the core.
STORE_KEY = "pitterpatter_kpi_baselines"
