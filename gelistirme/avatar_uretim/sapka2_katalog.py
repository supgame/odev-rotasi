"""Second hat batch. Each drawing shares one layer across its variants."""

from faz2_katalog import COLORS as PHASE2_COLORS

COLORS = {**PHASE2_COLORS, "white": ("Beyaz", "efebe4"),
          "gray": ("Gri", "91939d"), "yellow": ("Sarı", "e6bb49")}

HATS = (
    ("beret", "Fransız beresi", 15, ("red", "navy", "black")),
    ("straw", "Hasır güneş şapkası", 20, ("cream", "pink")),
    ("bow_band", "Fiyonklu saç bandı", 10, ("pink", "red", "purple", "turquoise")),
    ("flower_crown", "Çiçek taç", 30, ()),
    ("party", "Parti külahı", 20, ("blue", "pink", "yellow")),
    ("chef", "Aşçı şapkası", 35, ()),
    ("fire", "İtfaiyeci kaskı", 45, ()),
    ("grad", "Mezuniyet kepi", 40, ("black", "navy")),
    ("viking", "Boynuzlu miğfer", 50, ()),
    ("bunny", "Tavşan kulaklı bere", 30, ("white", "pink", "gray")),
    ("bike", "Bisiklet kaskı", 25, ("red", "blue", "green")),
    ("sailor", "Denizci şapkası", 30, ()),
)


def variant_name(stem, name, color_id):
    color = COLORS[color_id][0]
    return f"{name} ({color.lower()} kurdeleli)" if stem == "straw" else f"{name} ({color.lower()})"
