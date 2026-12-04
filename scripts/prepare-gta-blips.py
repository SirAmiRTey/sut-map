#!/usr/bin/env python3
"""
Download official Rockstar/FiveM GTA radar blip sprites and generate
high-res (128x128) dual-layer (outline + tintable fill mask) PNG assets
for authentic GTA map blips on dark Leonida surfaces.
"""

from __future__ import annotations

import io
import os
import urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter

ROOT = Path(__file__).resolve().parent.parent
OUT_FILL = ROOT / "public" / "blips" / "fill"
OUT_OUTLINE = ROOT / "public" / "blips" / "outline"
CACHE_DIR = Path("/tmp/gta_blips")

# Canonical app key -> (official FiveM blip sprite name, default preview color)
GTA_BLIP_SPRITES: dict[str, tuple[str, str]] = {
    "admin_star": ("radar_community_series", "#FF4D97"),
    "wanted_star": ("radar_crim_wanted", "#FFD166"),
    "briefcase_work": ("radar_capture_the_flag", "#FFD166"),
    "lab_tech": ("radar_laptop", "#00E5FF"),
    "auditorium": ("radar_cinema", "#B678FF"),
    "print_copy": ("radar_reg_papers", "#B678FF"),
    "wifi_hub": ("radar_signal_jammer", "#00E5FF"),
    "safehouse": ("radar_safehouse", "#34E89E"),
    "shoe_store": ("radar_strip_club", "#FF4D97"),
    "clothing_hanger": ("radar_clothes_store", "#B678FF"),
    "shop_bag": ("radar_heist", "#FF4D97"),
    "store_247": ("radar_business", "#FF9E44"),
    "barber_scissors": ("radar_barber", "#FF4D97"),
    "wrench_garage": ("radar_bennys", "#FF9E44"),
    "repair_wrench": ("radar_repair", "#FF9E44"),
    "car_spray": ("radar_car_mod_shop", "#00E5FF"),
    "bank_atm": ("radar_production_money", "#FFD166"),
    "dollar_coin": ("radar_temp_3", "#FFD166"),
    "food_burger": ("radar_pizza_this", "#FF9E44"),
    "coffee": ("radar_bar", "#FF9E44"),
    "biker_drink": ("radar_biker_bar", "#FF9E44"),
    "park_palm": ("radar_cayo_series", "#34E89E"),
    "gym_barbell": ("radar_arm_wrestling", "#4DA6FF"),
    "sports_field": ("radar_tennis", "#34E89E"),
    "golf_flag": ("radar_golf", "#34E89E"),
    "runner_track": ("radar_triathlon", "#34E89E"),
    "trophy_award": ("radar_trophy", "#FFD166"),
    "target_range": ("radar_shooting_range", "#FF6B6B"),
    "gun_shop": ("radar_gun_shop", "#FF6B6B"),
    "music_vinyl": ("radar_music_venue", "#FF4D97"),
    "camera_view": ("radar_camera", "#00E5FF"),
    "medical_cross": ("radar_hospital", "#FF6B6B"),
    "health_plus": ("radar_weapon_health", "#34E89E"),
    "shield_security": ("radar_police_station", "#4DA6FF"),
    "securoserv": ("radar_securoserv", "#00E5FF"),
    "landmark_monument": ("radar_agency", "#B678FF"),
    "gate_checkpoint": ("radar_raceflag", "#FFD166"),
    "waypoint_cross": ("radar_waypoint", "#00E5FF"),
    "parking_car": ("radar_property", "#4DA6FF"),
    "sports_car": ("radar_sports_car", "#4DA6FF"),
    "garage_building": ("radar_multistorey_garage", "#4DA6FF"),
    "bike_scooter": ("radar_bicycle", "#34E89E"),
    "bus_transit": ("radar_bus", "#00E5FF"),
    "subway_metro": ("radar_train_subway", "#00E5FF"),
    "taxi_cab": ("radar_taxi", "#FFD166"),
    "info_point": ("radar_info_icon", "#00E5FF"),
    "keycard_pass": ("radar_keycard", "#FFD166"),
    "phone_booth": ("radar_mobile_phone", "#00E5FF"),
}


def fetch_sprite(sprite_name: str) -> Image.Image:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cached = CACHE_DIR / f"{sprite_name}.png"
    if cached.exists() and cached.stat().st_size > 200:
        return Image.open(cached).convert("RGBA")
    url = f"https://docs-backend.fivem.net/blips/{sprite_name}.png"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0", "Referer": "https://docs.fivem.net/"},
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = resp.read()
    im = Image.open(io.BytesIO(data)).convert("RGBA")
    im.save(cached)
    return im


def process_sprite(im: Image.Image) -> tuple[Image.Image, Image.Image]:
    # Classify bright vs dark channels on RAW sprite BEFORE resizing so LANCZOS never washes out edges
    w, h = im.size
    side = max(w, h) + 8
    padded = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    padded.paste(im, ((side - w) // 2, (side - h) // 2), im)

    raw_arr = np.array(padded, dtype=np.float32)
    r, g, b, a = raw_arr[:, :, 0], raw_arr[:, :, 1], raw_arr[:, :, 2], raw_arr[:, :, 3]
    lum = 0.299 * r + 0.587 * g + 0.114 * b

    opaque = a > 100
    bright_count = int(np.sum(opaque & (lum > 170)))
    dark_count = int(np.sum(opaque & (lum < 95)))

    if bright_count > 10 and bright_count > dark_count * 0.9:
        # Type 1: White-interior + dark-outline GTA sprite (safehouse, trophy, bus, repair, pizza, etc.)
        raw_fill_alpha = np.clip(a * np.clip((lum - 110.0) / 100.0, 0.0, 1.0), 0, 255)
        raw_outline_alpha = a
        halo_size = 7
    else:
        # Type 2: Solid dark-silhouette GTA sprite (strip_club shoe, clothes, barber, bennys, hospital, police shield)
        # Note: Raw FiveM sprites of this type have a thin white outer glow on light gray docs; ignore that outer white
        # glow and use the dark silhouette as the tintable GTA foreground + crisp #07090F outer border!
        raw_fill_alpha = np.clip(a * np.clip((160.0 - lum) / 70.0, 0.0, 1.0), 0, 255)
        raw_outline_alpha = np.maximum(raw_fill_alpha, a * 0.85)
        halo_size = 11

    fill_raw_im = Image.fromarray(raw_fill_alpha.astype(np.uint8), "L")
    fill_hi = fill_raw_im.resize((128, 128), Image.Resampling.LANCZOS)
    fill_arr_a = np.array(fill_hi, dtype=np.float32)
    # Sharpen slightly to remove upscale haze while keeping smooth AA
    fill_arr_a = np.clip((fill_arr_a - 25.0) * 1.18, 0, 255)

    out_raw_im = Image.fromarray(raw_outline_alpha.astype(np.uint8), "L")
    out_hi = out_raw_im.resize((128, 128), Image.Resampling.LANCZOS)
    out_arr_a = np.array(out_hi, dtype=np.float32)
    halo_alpha = maximum_filter(out_arr_a, size=halo_size)
    halo_alpha = gaussian_filter(halo_alpha, sigma=0.7)
    outline_alpha = np.maximum(out_arr_a, halo_alpha)

    outline_arr = np.zeros((128, 128, 4), dtype=np.uint8)
    outline_arr[:, :, 0] = 7
    outline_arr[:, :, 1] = 9
    outline_arr[:, :, 2] = 15
    outline_arr[:, :, 3] = np.clip(outline_alpha, 0, 255).astype(np.uint8)

    fill_arr = np.zeros((128, 128, 4), dtype=np.uint8)
    fill_arr[:, :, 0] = 255
    fill_arr[:, :, 1] = 255
    fill_arr[:, :, 2] = 255
    fill_arr[:, :, 3] = fill_arr_a.astype(np.uint8)

    return Image.fromarray(outline_arr, "RGBA"), Image.fromarray(fill_arr, "RGBA")


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def main() -> None:
    OUT_FILL.mkdir(parents=True, exist_ok=True)
    OUT_OUTLINE.mkdir(parents=True, exist_ok=True)

    from PIL import ImageDraw
    cols = 8
    cell = 96
    rows = (len(GTA_BLIP_SPRITES) + cols - 1) // cols
    preview = Image.new("RGBA", (cols * cell, rows * cell), (14, 19, 31, 255))
    draw = ImageDraw.Draw(preview)

    for idx, (key, (sprite_name, hex_color)) in enumerate(GTA_BLIP_SPRITES.items()):
        raw = fetch_sprite(sprite_name)
        outline_im, fill_im = process_sprite(raw)
        outline_im.save(OUT_OUTLINE / f"{key}.png", optimize=True)
        fill_im.save(OUT_FILL / f"{key}.png", optimize=True)

        # Render composite preview on dark Leonida bg
        rgb = hex_to_rgb(hex_color)
        tinted = Image.new("RGBA", fill_im.size, (*rgb, 255))
        tinted.putalpha(fill_im.split()[3])
        comp = outline_im.copy()
        comp.alpha_composite(tinted)
        comp_sm = comp.resize((44, 44), Image.Resampling.LANCZOS)

        r, c = divmod(idx, cols)
        x0, y0 = c * cell, r * cell
        preview.paste(comp_sm, (x0 + (cell - 44) // 2, y0 + 12), comp_sm)
        draw.text((x0 + 6, y0 + 68), key[:13], fill=(196, 206, 227, 255))

    preview.save("/tmp/gta_blips_dark_preview.png")
    print(f"Generated {len(GTA_BLIP_SPRITES)} official GTA blip layers in public/blips/")


if __name__ == "__main__":
    main()
