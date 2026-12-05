# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "pymupdf>=1.24",
#   "pillow>=10.0",
#   "numpy>=1.26",
#   "scipy>=1.12",
#   "opencv-python-headless>=4.9",
# ]
# ///
"""
Milestone M0 map preparation pipeline for map-che.

Extracts the canonical 1814x2871 raster and vector perimeter streets/labels
from /home/amir/Downloads/temp/map.pdf, auto-detects and removes all 68
#a01830 code badges, 42 [P] boxes, 5 miniature photos, and baked facility icons
using hybrid flat-fill + edge-aware Telea + structural repair, applies the
13-anchor Gaussian RBF Leonida dark restyle with courtyard separation and crisp
building rims, generates 2x 512x512 WebP LOD tiles (1px bleed) + base-1024.webp
+ outer-streets.svg + map-meta.json + strict PDF-only data/official-map-seed.json,
and optionally saves 2x PNG QA crops.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import tempfile
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import cv2
import numpy as np
import pymupdf
from PIL import Image
from scipy import ndimage
from scipy.optimize import linear_sum_assignment

VALID_ICON_KEYS = {
    "mission_letter",
    "admin_star",
    "wanted_star",
    "briefcase_work",
    "lab_tech",
    "auditorium",
    "print_copy",
    "wifi_hub",
    "safehouse",
    "shoe_store",
    "clothing_hanger",
    "shop_bag",
    "store_247",
    "barber_scissors",
    "wrench_garage",
    "repair_wrench",
    "car_spray",
    "bank_atm",
    "dollar_coin",
    "food_burger",
    "coffee",
    "biker_drink",
    "park_palm",
    "gym_barbell",
    "sports_field",
    "pool_swim",
    "golf_flag",
    "runner_track",
    "trophy_award",
    "target_range",
    "gun_shop",
    "music_vinyl",
    "camera_view",
    "medical_cross",
    "health_plus",
    "shield_security",
    "securoserv",
    "landmark_monument",
    "gate_checkpoint",
    "waypoint_cross",
    "parking_car",
    "sports_car",
    "garage_building",
    "bike_scooter",
    "bus_transit",
    "subway_metro",
    "taxi_cab",
    "info_point",
    "keycard_pass",
    "phone_booth",
}

VALID_SWATCHES = {
    "#FFD166",
    "#FF4D97",
    "#00E5FF",
    "#B678FF",
    "#34E89E",
    "#FF9E44",
    "#4DA6FF",
    "#FF6B6B",
}


def normalize_persian(raw: str) -> str:
    s = unicodedata.normalize("NFKC", raw)
    s = s.replace("\u064a", "\u06cc").replace("\u0649", "\u06cc").replace("\u06d2", "\u06cc")
    s = s.replace("\u0643", "\u06a9")
    if ")" in s and "(" in s and s.index(")") < s.index("("):
        s = s.replace(")", "\x00").replace("(", ")").replace("\x00", "(")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_canonical_raster(pdf_path: Path, doc: pymupdf.Document, width: int, height: int) -> np.ndarray:
    """Extract xref 62 at canonical 1814x2871 sRGB using Poppler pdfimages (ICC-accurate) with PyMuPDF fallback."""
    pdfimages_bin = shutil.which("pdfimages")
    if pdfimages_bin:
        with tempfile.TemporaryDirectory() as tmpdir:
            prefix = Path(tmpdir) / "emb"
            subprocess.run(
                [pdfimages_bin, "-png", str(pdf_path), str(prefix)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            png_files = sorted(Path(tmpdir).glob("emb-*.png"))
            for p in png_files:
                with Image.open(p) as im:
                    if im.size == (width, height):
                        return np.array(im.convert("RGB"), dtype=np.uint8)

    page = doc[0]
    for info in page.get_image_info(xrefs=True):
        xref = info.get("xref")
        if xref:
            pix = pymupdf.Pixmap(doc, xref)
            if pix.w == width and pix.h == height:
                rgb_pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
                return np.frombuffer(rgb_pix.samples, dtype=np.uint8).reshape(height, width, 3).copy()
    raise RuntimeError(f"Could not extract {width}x{height} canonical raster from {pdf_path}")


def extract_legend_entries(page: pymupdf.Page) -> dict[str, str]:
    """Dynamically extract top-50 legend (pdf_code -> cleaned Persian name) from PDF header columns."""
    td = page.get_text("dict")
    spans = []
    for block in td["blocks"]:
        if block.get("type") != 0:
            continue
        for line in block["lines"]:
            for sp in line["spans"]:
                x0, y0, x1, y1 = sp["bbox"]
                if 33.0 < y0 < 135.0:
                    spans.append((sp["font"], x0, y0, x1, y1, sp["text"]))

    col_ranges = [(407.7, 520.0), (298.3, 407.7), (188.8, 298.3), (80.0, 188.8)]
    legend: dict[str, str] = {}
    for cx0, cx1 in col_ranges:
        col_spans = [s for s in spans if cx0 <= s[1] <= cx1]
        codes = sorted([s for s in col_spans if "Arial" in s[0]], key=lambda s: s[2])
        names = [s for s in col_spans if "Arial" not in s[0]]
        for code_sp in codes:
            ym = 0.5 * (code_sp[2] + code_sp[4])
            best_name = min(names, key=lambda n: abs(0.5 * (n[2] + n[4]) - ym))
            if abs(0.5 * (best_name[2] + best_name[4]) - ym) > 1.0:
                raise RuntimeError(f"Legend span mismatch for {code_sp[5]}")
            code = code_sp[5].strip()
            legend[code] = normalize_persian(best_name[5])

    if len(legend) != 50:
        raise RuntimeError(f"Expected 50 legend entries, got {len(legend)}")
    return legend


def grid_ref_for_pixel(cx: float, cy: float, sector_grid: dict) -> str:
    cols = sector_grid["cols"]
    rows = sector_grid["rows"]

    col_label = cols[-1]["label"]
    for c in cols:
        if cx <= c["x1"]:
            col_label = c["label"]
            break
    if cx < cols[0]["x0"]:
        col_label = cols[0]["label"]

    row_label = rows[-1]["label"]
    for r in rows:
        if cy <= r["y1"]:
            row_label = r["label"]
            break
    if cy < rows[0]["y0"]:
        row_label = rows[0]["label"]

    return f"{row_label}{col_label}"


def detect_and_match_badges(rgb: np.ndarray, anchors: list[dict]) -> list[dict]:
    """Detect all 68 #a01830 badges using 5x5 close + binary_fill_holes and match 1-to-1 to code anchors."""
    R = rgb[:, :, 0].astype(np.int32)
    G = rgb[:, :, 1].astype(np.int32)
    B = rgb[:, :, 2].astype(np.int32)

    badge_raw = (R > 120) & (R < 210) & (G < 65) & (B > G) & (B < 95) & ((R - G) > 85)
    k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    badge_closed = cv2.morphologyEx(badge_raw.astype(np.uint8), cv2.MORPH_CLOSE, k5)
    badge_filled = ndimage.binary_fill_holes(badge_closed).astype(np.uint8)

    num, labels, stats, centroids = cv2.connectedComponentsWithStats(badge_filled)
    detected = []
    for i in range(1, num):
        x, y, w, h, area = stats[i]
        cx, cy = float(centroids[i][0]), float(centroids[i][1])
        if cx < 200 and y > 2000:
            continue
        if area < 150:
            continue
        comp_mask = (labels == i).astype(np.uint8)
        cnts, _ = cv2.findContours(comp_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        perim = cv2.arcLength(cnts[0], True) if cnts else 1.0
        circ = (4.0 * math.pi * area) / (perim * perim) if perim > 0 else 0.0
        if circ >= 0.78:
            detected.append({
                "comp_id": i,
                "cx": cx,
                "cy": cy,
                "area": int(area),
                "bbox": (int(x), int(y), int(x + w), int(y + h)),
                "mask": comp_mask,
            })

    if len(detected) != len(anchors):
        raise RuntimeError(f"Expected {len(anchors)} badges, detected {len(detected)}")

    det_pts = np.array([[d["cx"], d["cy"]] for d in detected], dtype=np.float64)
    anc_pts = np.array([[a["x"], a["y"]] for a in anchors], dtype=np.float64)
    dist_matrix = np.linalg.norm(det_pts[:, None, :] - anc_pts[None, :, :], axis=2)
    row_ind, col_ind = linear_sum_assignment(dist_matrix)
    max_dist = float(dist_matrix[row_ind, col_ind].max())
    if max_dist > 5.0:
        raise RuntimeError(f"Badge assignment exceeded 5.0px threshold: max_dist={max_dist:.2f}")

    matched = []
    for r_i, c_i in zip(row_ind, col_ind):
        d = detected[r_i]
        d["code"] = anchors[c_i]["code"]
        matched.append(d)
    return matched


def detect_blue_boxes_and_atms(rgb: np.ndarray) -> tuple[list[dict], list[dict], list[dict]]:
    """Detect all 42 [P] boxes, 1 [WC] box, and 5 ATM icons dynamically."""
    R = rgb[:, :, 0].astype(np.int32)
    G = rgb[:, :, 1].astype(np.int32)
    B = rgb[:, :, 2].astype(np.int32)

    blue_mask = ((B > 90) & (R < 85) & (G < 105) & ((B - R) > 40) & ((B - G) > 20)).astype(np.uint8)
    k3 = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    blue_filled = ndimage.binary_fill_holes(cv2.morphologyEx(blue_mask, cv2.MORPH_CLOSE, k3)).astype(np.uint8)
    num_b, lab_b, st_b, cent_b = cv2.connectedComponentsWithStats(blue_filled)

    p_boxes = []
    wcs = []
    for i in range(1, num_b):
        x, y, w, h, area = st_b[i]
        if x < 160 and 1800 < y < 2200:
            continue
        if area < 150:
            continue
        comp = {
            "cx": float(cent_b[i][0]),
            "cy": float(cent_b[i][1]),
            "bbox": (int(x), int(y), int(x + w), int(y + h)),
            "mask": (lab_b == i).astype(np.uint8),
        }
        if w <= 22 and h <= 21 and area < 450:
            wcs.append(comp)
        elif 20 <= w <= 32 and 20 <= h <= 32 and area >= 450:
            p_boxes.append(comp)

    if len(p_boxes) != 42:
        raise RuntimeError(f"Expected 42 [P] boxes, detected {len(p_boxes)}")
    if len(wcs) != 1:
        raise RuntimeError(f"Expected 1 [WC] box, detected {len(wcs)}")

    k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    atm_mask = ((R > 185) & (G < 85) & (B < 65) & ((R - G) > 120)).astype(np.uint8)
    atm_closed = cv2.morphologyEx(atm_mask, cv2.MORPH_CLOSE, k5)
    num_a, lab_a, st_a, cent_a = cv2.connectedComponentsWithStats(atm_closed)
    atms = []
    for i in range(1, num_a):
        x, y, w, h, area = st_a[i]
        if x < 160 and 1800 < y < 2300:
            continue
        if area >= 100:
            atms.append({
                "cx": float(cent_a[i][0]),
                "cy": float(cent_a[i][1]),
                "bbox": (int(x), int(y), int(x + w), int(y + h)),
                "mask": (lab_a == i).astype(np.uint8),
            })

    if len(atms) != 5:
        raise RuntimeError(f"Expected 5 ATMs, detected {len(atms)}")

    return p_boxes, wcs, atms


def compute_nonwhite_centroid(rgb: np.ndarray, bbox: list[int], y_min_filter: int | None = None) -> tuple[float, float]:
    x0, y0, x1, y1 = bbox
    sub = rgb[y0:y1, x0:x1]
    non_white = (sub[:, :, 0] < 235) | (sub[:, :, 1] < 235) | (sub[:, :, 2] < 235)
    if y_min_filter is not None:
        ys_local = np.arange(y0, y1)[:, None]
        non_white = non_white & (ys_local >= y_min_filter)
    ys, xs = np.nonzero(non_white)
    if len(xs) == 0:
        return 0.5 * (x0 + x1), 0.5 * (y0 + y1)
    return float(x0 + xs.mean()), float(y0 + ys.mean())


def clean_and_inpaint_raster(
    rgb: np.ndarray,
    config: dict,
    badges: list[dict],
    p_boxes: list[dict],
    wcs: list[dict],
    atms: list[dict],
) -> np.ndarray:
    """Remove all baked overlays, badges, photos, and icons using hybrid flat-fill + Telea + structural repair."""
    out = rgb.copy()
    h, w = out.shape[:2]

    # 1. Static white masks: A-I/1-5 frame strips, bottom-left legend, North compass, Metro, BRT, Restaurants
    for x0, y0, x1, y1 in config["static_masks"]["frame_strips"]:
        out[y0:y1, x0:x1] = 255
    lx0, ly0, lx1, ly1 = config["static_masks"]["legend_block"]
    out[ly0:ly1, lx0:lx1] = 255
    nx0, ny0, nx1, ny1 = config["static_masks"]["north_compass"]["bbox"]
    out[ny0:ny1, nx0:nx1] = 255

    for fac in [config["facility_masks"]["metro"], config["facility_masks"]["brt"]] + config["facility_masks"]["restaurants"]:
        fx0, fy0, fx1, fy1 = fac["bbox"]
        out[fy0:fy1, fx0:fx1] = 255

    # 2. South gate fences: erase fence below erase_y0 while preserving perimeter line above
    for gf in config["facility_masks"]["gate_fences"]:
        gx0, gy0, gx1, gy1 = gf["bbox"]
        ey0 = gf["erase_y0"]
        out[ey0:gy1, gx0:gx1] = 255

    # 3. Five miniature photos: clean non-parent pixels + hole-fill while protecting exterior walls
    k3_el = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    for ph in config["photos"]:
        ph_id = ph["id"]
        px0, py0, px1, py1 = ph["bbox"]
        parent_rgb = np.array(ph["parent_rgb"], dtype=np.uint8)
        patch_u8 = out[py0:py1, px0:px1]
        patch_f = patch_u8.astype(np.float32)

        d_parent = np.linalg.norm(patch_f - parent_rgb.astype(np.float32), axis=2)
        d_wall = np.linalg.norm(patch_f - np.array([32, 28, 29], dtype=np.float32), axis=2)
        is_white = (patch_u8[:, :, 0] > 235) & (patch_u8[:, :, 1] > 235) & (patch_u8[:, :, 2] > 235)

        non_parent = (d_parent > 22.0).astype(np.uint8)
        # Protect bottom/exterior walls and courtyards per photo geometry
        yy, xx = np.mgrid[py0:py1, px0:px1]
        protect = np.zeros(patch_u8.shape[:2], dtype=bool)
        if ph_id == "photo_abn":
            protect = yy >= 1440
        elif ph_id == "photo_msq":
            protect = (yy >= 2777) | ((xx >= 1045) & (yy >= 2760))
        elif ph_id == "photo_elc":
            # Bottom wall line from (1024, 2343) to (1148, 2366)
            wall_y = 2343.0 + (2366.0 - 2343.0) * (xx - 1024.0) / (1148.0 - 1024.0)
            protect = (xx >= 1020) & (yy >= wall_y - 2.0)
        elif ph_id == "photo_mch":
            # Protect stepped bottom wall & white courtyard below y=1421
            protect = (yy >= 1420) & ((d_wall < 65.0) | is_white)

        photo_mask = (non_parent > 0) & (~protect)
        photo_mask = ndimage.binary_fill_holes(photo_mask).astype(np.uint8)
        photo_mask = cv2.dilate(photo_mask, k3_el) & (~protect.astype(np.uint8))
        patch_u8[photo_mask > 0] = parent_rgb

        repair = ph.get("repair")
        if repair:
            if "courtyard_clear_rect" in repair:
                cx0, cy0, cx1, cy1 = repair["courtyard_clear_rect"]
                out[cy0:cy1, cx0:cx1] = 255
            for ln in repair.get("lines", []):
                p0 = tuple(ln["p0"])
                p1 = tuple(ln["p1"])
                col_rgb = tuple(int(v) for v in ln["rgb"])
                cv2.line(out, p0, p1, col_rgb, int(ln["thickness"]), lineType=cv2.LINE_AA)

    # 4. 68 #a01830 badges + 5 ATMs: cover full white outer ring (5px) without eating dark walls
    k11_el = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
    k7_el = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    k5_el = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))

    def inpaint_or_flatfill(
        comp_mask: np.ndarray,
        dilate_k: np.ndarray,
        cluster_refs: np.ndarray,
        protect_dark_walls: bool = True,
    ) -> None:
        ys, xs = np.nonzero(comp_mask)
        y0 = max(0, int(ys.min()) - 14)
        y1 = min(h, int(ys.max()) + 15)
        x0 = max(0, int(xs.min()) - 14)
        x1 = min(w, int(xs.max()) + 15)

        sub_mask = comp_mask[y0:y1, x0:x1]
        sub_img = out[y0:y1, x0:x1]
        core = cv2.dilate(sub_mask, k5_el)
        dilated = cv2.dilate(sub_mask, dilate_k)
        if protect_dark_walls:
            is_dark_wall = np.linalg.norm(sub_img.astype(np.float32) - np.array([32, 28, 29], dtype=np.float32), axis=2) < 55.0
            dilated = (dilated > 0) & ((core > 0) | (~is_dark_wall))
            dilated = ndimage.binary_fill_holes(dilated).astype(np.uint8)

        ring = cv2.dilate(dilated, k5_el) - dilated
        ring_pixels = sub_img[ring > 0].astype(np.float32)

        if len(ring_pixels) > 0:
            med = np.median(ring_pixels, axis=0)
            frac_med = float((np.linalg.norm(ring_pixels - med[None, :], axis=1) < 28.0).mean())
            dist_to_refs = np.linalg.norm(med[None, :] - cluster_refs, axis=1).min()
            if frac_med >= 0.70 and dist_to_refs < 32.0:
                sub_img[dilated > 0] = np.clip(np.round(med), 0, 255).astype(np.uint8)
                return

        # Border-straddling flat regions: nearest-valid-pixel Voronoi fill (excluding dark walls as sources)
        d_wall = np.linalg.norm(sub_img.astype(np.float32) - np.array([32, 28, 29], dtype=np.float32), axis=2)
        edt_mask = (dilated > 0) | (d_wall < 75.0)
        if np.any(~edt_mask):
            _, (ny, nx) = ndimage.distance_transform_edt(edt_mask, return_indices=True)
            sub_img[dilated > 0] = sub_img[ny[dilated > 0], nx[dilated > 0]]
        else:
            bgr_sub = cv2.cvtColor(sub_img, cv2.COLOR_RGB2BGR)
            inpainted = cv2.inpaint(bgr_sub, (dilated * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
            out[y0:y1, x0:x1] = cv2.cvtColor(inpainted, cv2.COLOR_BGR2RGB)

    flat_cluster_refs = np.array(
        config["rbf_restyle"]["building_source_anchors"] + [[255, 255, 255], [173, 217, 134], [220, 216, 217], [99, 97, 96]],
        dtype=np.float32,
    )

    for b in badges:
        inpaint_or_flatfill(b["mask"], k11_el, flat_cluster_refs, protect_dark_walls=True)
    for a in atms:
        # Include red-orange ATM edge halo before dilation
        ys, xs = np.nonzero(a["mask"])
        ay0, ay1 = max(0, int(ys.min()) - 3), min(h, int(ys.max()) + 4)
        ax0, ax1 = max(0, int(xs.min()) - 3), min(w, int(xs.max()) + 4)
        sub_a = out[ay0:ay1, ax0:ax1].astype(np.int32)
        halo = (sub_a[:, :, 0] > 165) & (sub_a[:, :, 1] < 105) & (sub_a[:, :, 2] < 95) & ((sub_a[:, :, 0] - sub_a[:, :, 1]) > 75)
        expanded_mask = a["mask"].copy()
        expanded_mask[ay0:ay1, ax0:ax1] |= halo.astype(np.uint8)
        # Check if ATM sits primarily on white ground (e.g. ATM_1)
        ring_a = cv2.dilate(expanded_mask[ay0:ay1, ax0:ax1], k5_el) - expanded_mask[ay0:ay1, ax0:ax1]
        rp = out[ay0:ay1, ax0:ax1][ring_a > 0]
        if len(rp) > 0 and float(((rp[:, 0] > 230) & (rp[:, 1] > 230) & (rp[:, 2] > 230)).mean()) >= 0.55:
            dil_a = cv2.dilate(expanded_mask[ay0:ay1, ax0:ax1], k5_el)
            is_dark = np.linalg.norm(out[ay0:ay1, ax0:ax1].astype(np.float32) - np.array([32, 28, 29], dtype=np.float32), axis=2) < 55.0
            out[ay0:ay1, ax0:ax1][(dil_a > 0) & (~is_dark)] = 255
        else:
            inpaint_or_flatfill(expanded_mask, k7_el, flat_cluster_refs, protect_dark_walls=True)

    # 5. 42 [P] boxes & 1 [WC]: white fill (4px rect dilate) when >= 85% pure white ring, else tight 1px dilate + Telea(r=3)
    k9_rect = cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))
    for comp in p_boxes + wcs:
        ys, xs = np.nonzero(comp["mask"])
        y0 = max(0, int(ys.min()) - 10)
        y1 = min(h, int(ys.max()) + 11)
        x0 = max(0, int(xs.min()) - 10)
        x1 = min(w, int(xs.max()) + 11)

        sub_mask = comp["mask"][y0:y1, x0:x1]
        dilated_1 = cv2.dilate(sub_mask, k3_el)
        ring = cv2.dilate(dilated_1, k5_el) - dilated_1
        sub_img = out[y0:y1, x0:x1]
        ring_pixels = sub_img[ring > 0]

        if len(ring_pixels) > 0:
            white_frac = float(((ring_pixels[:, 0] > 230) & (ring_pixels[:, 1] > 230) & (ring_pixels[:, 2] > 230)).mean())
            if white_frac >= 0.85:
                dilated_4 = cv2.dilate(sub_mask, k9_rect)
                # Protect nearby dark lines if any
                is_dark = np.linalg.norm(sub_img.astype(np.float32) - np.array([32, 28, 29], dtype=np.float32), axis=2) < 55.0
                fill_m = (dilated_4 > 0) & (~is_dark)
                sub_img[fill_m] = 255
                continue

        bgr_sub = cv2.cvtColor(sub_img, cv2.COLOR_RGB2BGR)
        inpainted = cv2.inpaint(bgr_sub, (dilated_1 * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
        out[y0:y1, x0:x1] = cv2.cvtColor(inpainted, cv2.COLOR_BGR2RGB)

    return out


def restyle_leonida_rbf(cleaned: np.ndarray, config: dict) -> np.ndarray:
    """Apply flood-fill plaza separation, 13-anchor Gaussian RBF restyle, and 1.5px building edge rim."""
    rbf_cfg = config["rbf_restyle"]
    sigma = float(rbf_cfg["sigma"])
    anchors_src = np.array([a["src"] for a in rbf_cfg["anchors"]], dtype=np.float64)
    anchors_dst = np.array([a["dst"] for a in rbf_cfg["anchors"]], dtype=np.float64)

    h, w = cleaned.shape[:2]

    # 1. Flood-fill near-white pixels from off-campus corner (100, 100) to separate off-campus vs plazas
    near_white = ((cleaned[:, :, 0] > 230) & (cleaned[:, :, 1] > 230) & (cleaned[:, :, 2] > 230)).astype(np.uint8)
    ff_mask = np.zeros((h + 2, w + 2), dtype=np.uint8)
    ff_img = (near_white * 255).copy()
    for sx, sy in [(100, 100), (1700, 100), (100, 2750), (1700, 2750)]:
        if ff_img[sy, sx] == 255:
            cv2.floodFill(ff_img, ff_mask, (sx, sy), 128)
    off_campus_white = ff_img == 128
    plaza_white = near_white.astype(bool) & (~off_campus_white)

    # 2. Identify combined building mask for 1.5px #566794 perimeter edge enhancement
    bldg_refs = np.array(rbf_cfg["building_source_anchors"], dtype=np.float32)
    cleaned_f = cleaned.astype(np.float32)
    # Chunked building distance check with tight threshold to avoid false hits on garden anti-aliasing
    bldg_mask = np.zeros((h, w), dtype=np.uint8)
    for y_start in range(0, h, 512):
        y_end = min(h, y_start + 512)
        chunk = cleaned_f[y_start:y_end]
        d = np.linalg.norm(chunk[:, :, None, :] - bldg_refs[None, None, :, :], axis=3).min(axis=2)
        bldg_mask[y_start:y_end] = (d < 28.0).astype(np.uint8)

    k3 = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    bldg_mask = cv2.morphologyEx(bldg_mask, cv2.MORPH_CLOSE, k3)
    # Remove tiny noise components (area < 40) so garden/arrow anti-aliasing does not get rimmed
    num_bm, lab_bm, st_bm, _ = cv2.connectedComponentsWithStats(bldg_mask)
    keep_bm = np.zeros(num_bm, dtype=np.uint8)
    for i in range(1, num_bm):
        if st_bm[i, 4] >= 40:
            keep_bm[i] = 1
    bldg_mask = keep_bm[lab_bm]
    bldg_dil = cv2.dilate(bldg_mask, k3)
    outer_rim = (bldg_dil > 0) & (bldg_mask == 0)
    # Only enhance non-already-dark outlines so existing crisp borders keep anti-aliasing
    not_already_dark = np.linalg.norm(cleaned_f - np.array([32, 28, 29], dtype=np.float32), axis=2) >= 65.0
    enhance_rim = outer_rim & not_already_dark

    # 3. Exact vectorized Gaussian RBF on unique RGB triples
    flat = cleaned.reshape(-1, 3)
    uniq, inv = np.unique(flat, axis=0, return_inverse=True)
    uniq_f = uniq.astype(np.float64)

    mapped_uniq = np.empty_like(uniq)
    two_sig2 = 2.0 * sigma * sigma
    batch = 50000
    for i in range(0, len(uniq_f), batch):
        pts = uniq_f[i : i + batch]
        diff = pts[:, None, :] - anchors_src[None, :, :]
        d2 = np.sum(diff * diff, axis=2)
        weights = np.exp(-d2 / two_sig2)
        w_sum = weights.sum(axis=1, keepdims=True)
        low_mask = (w_sum[:, 0] < 1e-8)
        if np.any(low_mask):
            nearest_idx = np.argmin(d2[low_mask], axis=1)
            weights[low_mask] = 0.0
            weights[low_mask, nearest_idx] = 1.0
            w_sum[low_mask, 0] = 1.0
        norm_w = weights / w_sum
        out_pts = np.clip(np.round(norm_w @ anchors_dst), 0, 255).astype(np.uint8)
        mapped_uniq[i : i + batch] = out_pts

    restyled = mapped_uniq[inv].reshape(h, w, 3)

    # 4. Apply plaza/courtyard elevation (#151C2E) and crisp #566794 building rim
    restyled[plaza_white] = np.array(rbf_cfg["ground_plaza_rgb"], dtype=np.uint8)
    restyled[enhance_rim] = np.array(rbf_cfg["building_outline_rgb"], dtype=np.uint8)

    return restyled


def build_outer_streets_svg(page: pymupdf.Page, config: dict, out_path: Path) -> None:
    """Extract PDF perimeter vector drawings D[2..17], Persian street labels, and render #north-compass."""
    width = config["canonical"]["width"]
    height = config["canonical"]["height"]
    bx0, by0, bx1, by1 = config["canonical"]["pdf_bbox"]
    sx = width / (bx1 - bx0)
    sy = height / (by1 - by0)

    def pt2px(x: float, y: float) -> tuple[float, float]:
        return (x - bx0) * sx, (y - by0) * sy

    drawings = page.get_drawings()
    svg_paths = []
    for d in drawings[2:18]:
        cmds: list[str] = []
        last_pt: tuple[float, float] | None = None
        for item in d["items"]:
            op = item[0]
            if op == "l":
                p1 = pt2px(item[1].x, item[1].y)
                p2 = pt2px(item[2].x, item[2].y)
                if last_pt is None or math.hypot(p1[0] - last_pt[0], p1[1] - last_pt[1]) > 0.2:
                    cmds.append(f"M{p1[0]:.2f},{p1[1]:.2f}")
                cmds.append(f"L{p2[0]:.2f},{p2[1]:.2f}")
                last_pt = p2
            elif op == "c":
                p1 = pt2px(item[1].x, item[1].y)
                p2 = pt2px(item[2].x, item[2].y)
                p3 = pt2px(item[3].x, item[3].y)
                p4 = pt2px(item[4].x, item[4].y)
                if last_pt is None or math.hypot(p1[0] - last_pt[0], p1[1] - last_pt[1]) > 0.2:
                    cmds.append(f"M{p1[0]:.2f},{p1[1]:.2f}")
                cmds.append(f"C{p2[0]:.2f},{p2[1]:.2f} {p3[0]:.2f},{p3[1]:.2f} {p4[0]:.2f},{p4[1]:.2f}")
                last_pt = p4
        if cmds:
            svg_paths.append(f'    <path d="{" ".join(cmds)}" />')

    # Extract street labels (keep street names only; gate blips are rendered interactively)
    td = page.get_text("dict")
    street_labels = []
    for block in td["blocks"]:
        if block.get("type") != 0:
            continue
        for line in block["lines"]:
            x0, y0, x1, y1 = line["bbox"]
            if y0 < 135.0:
                continue
            if x0 < 165.0 and 550.0 < y0 < 800.0:
                continue
            raw_txt = "".join(sp["text"] for sp in line["spans"])
            txt = normalize_persian(raw_txt)
            if not txt or txt.startswith("ورودی") or txt.startswith("نقشه"):
                continue
            txt = txt.replace("غذیر", "غدیر")
            px0, py0 = pt2px(x0, y0)
            px1, py1 = pt2px(x1, y1)
            cx = 0.5 * (px0 + px1)
            cy = 0.5 * (py0 + py1)
            dx, dy = line["dir"]
            ang = math.degrees(math.atan2(dy, dx))
            escaped = (
                txt.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
            )
            transform = f' transform="rotate({ang:.2f} {cx:.2f} {cy:.2f})"' if abs(ang) > 0.5 else ""
            street_labels.append(
                f'    <text x="{cx:.2f}" y="{cy:.2f}"{transform}>{escaped}</text>'
            )

    nc_x, nc_y = config["static_masks"]["north_compass"]["center"]
    svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">
  <g id="outer-streets-paths" fill="none" stroke="#4C5E8F" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.92">
{chr(10).join(svg_paths)}
  </g>
  <g id="outer-streets-labels" font-family="Vazirmatn, system-ui, sans-serif" font-size="18" font-weight="600" fill="#9BB0E0" stroke="#0B101B" stroke-width="4.5" paint-order="stroke" stroke-linejoin="round" text-anchor="middle" dominant-baseline="central">
{chr(10).join(street_labels)}
  </g>
  <g id="north-compass" transform="translate({nc_x}, {nc_y})">
    <circle cx="0" cy="0" r="34" fill="#0B101B" fill-opacity="0.82" stroke="#34F5C5" stroke-width="2" />
    <circle cx="0" cy="0" r="27" fill="none" stroke="#566794" stroke-width="1" stroke-dasharray="4 4" />
    <polygon points="0,-24 8,4 0,-2 -8,4" fill="#34F5C5" stroke="#07090F" stroke-width="1.2" />
    <polygon points="0,24 6,4 0,8 -6,4" fill="#FF2E93" stroke="#07090F" stroke-width="1.2" />
    <text x="0" y="-44" font-family="Chakra Petch, sans-serif" font-size="18" font-weight="700" fill="#34F5C5" stroke="#07090F" stroke-width="3.5" paint-order="stroke" text-anchor="middle" dominant-baseline="central">N</text>
  </g>
</svg>
'''
    out_path.write_text(svg_content, encoding="utf-8")


def apply_love_garden_patch(upscaled_img: Image.Image, config: dict, scale_mult: int = 1) -> Image.Image:
    """Replace the demolished western bay of the workshop block (east of CMP) with Love Garden park at 2x (scale_mult=1) or 4x (scale_mult=2)."""
    arr = np.array(upscaled_img, dtype=np.uint8)
    plaza_rgb = tuple(int(v) for v in config["rbf_restyle"]["ground_plaza_rgb"])
    rim_rgb = tuple(int(v) for v in config["rbf_restyle"]["building_outline_rgb"])
    s = int(scale_mult)

    # Outer demolished western bay polygon in 2x (3628x5742) coordinates, scaled by s
    clear_poly = np.array([[2073, 3634], [2261, 3674], [2188, 4090], [2002, 4058]], dtype=np.int32) * s
    cv2.fillPoly(arr, [clear_poly], plaza_rgb, lineType=cv2.LINE_AA)

    # Park lawn & garden frame inset neatly from surrounding sidewalks/roads
    lawn_poly = np.array([[2088, 3654], [2242, 3682], [2174, 4078], [2020, 4050]], dtype=np.int32) * s
    cv2.fillPoly(arr, [lawn_poly], (16, 36, 40), lineType=cv2.LINE_AA)
    cv2.polylines(arr, [lawn_poly], isClosed=True, color=(26, 62, 58), thickness=3 * s, lineType=cv2.LINE_AA)

    # Curved walkway looping from north-west corner around the pond to south-west exit
    walkway_pts = np.array(
        [
            [2096, 3664],
            [2086, 3750],
            [2078, 3845],
            [2092, 3935],
            [2072, 4035],
        ],
        dtype=np.int32,
    ) * s
    cv2.polylines(arr, [walkway_pts], isClosed=False, color=(38, 48, 76), thickness=22 * s, lineType=cv2.LINE_AA)

    east_path_pts = np.array(
        [
            [2196, 3684],
            [2162, 3745],
            [2132, 3810],
            [2138, 3895],
            [2164, 3970],
            [2138, 4054],
        ],
        dtype=np.int32,
    ) * s
    cv2.polylines(arr, [east_path_pts], isClosed=False, color=(36, 46, 72), thickness=16 * s, lineType=cv2.LINE_AA)

    # Signature figure-8 / curved pond ("Computer Loop" / Love Garden)
    cv2.ellipse(arr, (2174 * s, 3792 * s), (24 * s, 36 * s), -10, 0, 360, (52, 108, 146), -1, lineType=cv2.LINE_AA)
    cv2.ellipse(arr, (2174 * s, 3792 * s), (21 * s, 33 * s), -10, 0, 360, (23, 75, 110), -1, lineType=cv2.LINE_AA)
    cv2.ellipse(arr, (2164 * s, 3846 * s), (26 * s, 34 * s), 12, 0, 360, (52, 108, 146), -1, lineType=cv2.LINE_AA)
    cv2.ellipse(arr, (2164 * s, 3846 * s), (23 * s, 31 * s), 12, 0, 360, (23, 75, 110), -1, lineType=cv2.LINE_AA)
    cv2.ellipse(arr, (2169 * s, 3819 * s), (16 * s, 22 * s), 0, 0, 360, (23, 75, 110), -1, lineType=cv2.LINE_AA)

    # Tree canopy circles matching existing Leonida campus parks
    trees = [
        (2122, 3696, 18),
        (2154, 3706, 15),
        (2124, 3748, 16),
        (2108, 3794, 15),
        (2106, 3868, 17),
        (2120, 3928, 19),
        (2066, 3905, 15),
        (2056, 3968, 17),
        (2098, 3992, 18),
        (2136, 4012, 16),
        (2052, 4022, 14),
        (2192, 3898, 15),
        (2176, 3952, 14),
    ]
    for tx, ty, tr in trees:
        cv2.circle(arr, (tx * s, ty * s), tr * s, (30, 72, 65), -1, lineType=cv2.LINE_AA)
        cv2.circle(arr, (tx * s, ty * s), max(4 * s, (tr - 3) * s), (22, 59, 54), -1, lineType=cv2.LINE_AA)

    # Crisp new western wall for surviving workshop building
    cv2.line(arr, (2261 * s, 3674 * s), (2190 * s, 4090 * s), rim_rgb, thickness=3 * s, lineType=cv2.LINE_AA)
    return Image.fromarray(arr, mode="RGB")


def apply_love_garden_patch_2x(upscaled_2x: Image.Image, config: dict) -> Image.Image:
    """Backward-compatible 2x wrapper for apply_love_garden_patch."""
    return apply_love_garden_patch(upscaled_2x, config, scale_mult=1)


def _build_rbf_lut_256(rbf_cfg: dict) -> np.ndarray:
    """Precompute an exact 256x256x256 uint8 RGB lookup table for the 13-anchor Gaussian RBF."""
    sigma = float(rbf_cfg["sigma"])
    two_sig2 = np.float32(2.0 * sigma * sigma)
    anchors_src = np.array([a["src"] for a in rbf_cfg["anchors"]], dtype=np.float32)
    anchors_dst = np.array([a["dst"] for a in rbf_cfg["anchors"]], dtype=np.float32)

    vals = np.arange(256, dtype=np.uint8)
    r_grid, g_grid, b_grid = np.meshgrid(vals, vals, vals, indexing="ij")
    all_pts = np.stack([r_grid, g_grid, b_grid], axis=-1).reshape(-1, 3)

    lut_flat = np.empty_like(all_pts)
    batch = 1048576
    for i in range(0, len(all_pts), batch):
        pts = all_pts[i : i + batch].astype(np.float32)
        diff = pts[:, None, :] - anchors_src[None, :, :]
        d2 = np.sum(diff * diff, axis=2)
        weights = np.exp(-d2 / two_sig2)
        w_sum = weights.sum(axis=1, keepdims=True)
        low_mask = w_sum[:, 0] < 1e-8
        if np.any(low_mask):
            nearest_idx = np.argmin(d2[low_mask], axis=1)
            weights[low_mask] = 0.0
            weights[low_mask, nearest_idx] = 1.0
            w_sum[low_mask, 0] = 1.0
        norm_w = weights / w_sum
        lut_flat[i : i + batch] = np.clip(np.round(norm_w @ anchors_dst), 0, 255).astype(np.uint8)

    return lut_flat.reshape(256, 256, 256, 3)


def build_crisp_4x_restyled(cleaned: np.ndarray, config: dict) -> Image.Image:
    """Upscale cleaned 1x raster to 4x with edge-preserving sharpening, smooth diagonal building rims, and Love Garden 4x patch."""
    rbf_cfg = config["rbf_restyle"]
    w_4x = config["canonical"]["width"] * 4
    h_4x = config["canonical"]["height"] * 4

    # 1. Bicubic 4x + bilateral edge-preserving denoise + clamped multi-scale unsharp mask (zero ringing halos)
    up_4x = cv2.resize(cleaned, (w_4x, h_4x), interpolation=cv2.INTER_CUBIC)
    bil_4x = cv2.bilateralFilter(up_4x, d=7, sigmaColor=24, sigmaSpace=5.0)
    del up_4x

    cleaned_4x = np.empty_like(bil_4x)
    k7 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    pad = 12
    for y0 in range(0, h_4x, 1024):
        y1 = min(h_4x, y0 + 1024)
        sy0 = max(0, y0 - pad)
        sy1 = min(h_4x, y1 + pad)
        f = bil_4x[sy0:sy1].astype(np.float32)
        g1 = cv2.GaussianBlur(f, (0, 0), 1.4)
        g2 = cv2.GaussianBlur(f, (0, 0), 3.2)
        sharp = f + 1.4 * (f - g1) + 0.7 * (f - g2)
        lo = cv2.erode(f, k7)
        hi = cv2.dilate(f, k7)
        clamped = np.clip(np.round(np.clip(sharp, lo, hi)), 0, 255).astype(np.uint8)
        top_off = y0 - sy0
        cleaned_4x[y0:y1] = clamped[top_off : top_off + (y1 - y0)]
    del bil_4x

    # 2. Plaza / off-campus separation at 4x
    near_white = (
        (cleaned_4x[:, :, 0] > 230) & (cleaned_4x[:, :, 1] > 230) & (cleaned_4x[:, :, 2] > 230)
    ).astype(np.uint8)
    ff_mask = np.zeros((h_4x + 2, w_4x + 2), dtype=np.uint8)
    ff_img = (near_white * 255).copy()
    for sx, sy in [(400, 400), (6800, 400), (400, 11000), (6800, 11000)]:
        if ff_img[sy, sx] == 255:
            cv2.floodFill(ff_img, ff_mask, (sx, sy), 128)
    plaza_white = near_white.astype(bool) & (ff_img != 128)
    del near_white, ff_mask, ff_img

    # 3. Smooth anti-aliased 4x building mask & crisp #566794 rim (eliminates 1x diagonal stair-steps)
    bldg_refs = np.array(rbf_cfg["building_source_anchors"], dtype=np.float32)
    bldg_raw = np.zeros((h_4x, w_4x), dtype=np.float32)
    not_dark = np.zeros((h_4x, w_4x), dtype=bool)
    dark_ref = np.array([32, 28, 29], dtype=np.float32)
    for y0 in range(0, h_4x, 512):
        y1 = min(h_4x, y0 + 512)
        cf = cleaned_4x[y0:y1].astype(np.float32)
        d_b = np.linalg.norm(cf[:, :, None, :] - bldg_refs[None, None, :, :], axis=3).min(axis=2)
        bldg_raw[y0:y1] = (d_b < 28.0).astype(np.float32)
        not_dark[y0:y1] = np.linalg.norm(cf - dark_ref, axis=2) >= 65.0

    bldg_smooth = (cv2.GaussianBlur(bldg_raw, (0, 0), 2.4) >= 0.5).astype(np.uint8)
    del bldg_raw
    num_bm, lab_bm, st_bm, _ = cv2.connectedComponentsWithStats(bldg_smooth)
    keep_bm = np.zeros(num_bm, dtype=np.uint8)
    for i in range(1, num_bm):
        if st_bm[i, 4] >= 40 * 16:
            keep_bm[i] = 1
    bldg_mask = keep_bm[lab_bm]
    del bldg_smooth, lab_bm

    bldg_dil = cv2.dilate(bldg_mask, k7)
    enhance_rim = (bldg_dil > 0) & (bldg_mask == 0) & not_dark
    del bldg_mask, bldg_dil, not_dark
    rim_alpha = cv2.GaussianBlur(enhance_rim.astype(np.float32), (0, 0), 0.9)
    del enhance_rim

    # 4. Exact 256^3 RBF mapping + plaza elevation + anti-aliased rim blend
    lut = _build_rbf_lut_256(rbf_cfg)
    restyled_4x = np.empty_like(cleaned_4x)
    plaza_col = np.array(rbf_cfg["ground_plaza_rgb"], dtype=np.uint8)
    rim_col = np.array(rbf_cfg["building_outline_rgb"], dtype=np.float32)

    for y0 in range(0, h_4x, 1024):
        y1 = min(h_4x, y0 + 1024)
        c_strip = cleaned_4x[y0:y1]
        mapped = lut[c_strip[:, :, 0], c_strip[:, :, 1], c_strip[:, :, 2]]
        mapped[plaza_white[y0:y1]] = plaza_col
        ra = rim_alpha[y0:y1, :, None]
        if np.any(ra > 0.002):
            blended = mapped.astype(np.float32) * (1.0 - ra) + rim_col[None, None, :] * ra
            mapped = np.clip(np.round(blended), 0, 255).astype(np.uint8)
        restyled_4x[y0:y1] = mapped

    del cleaned_4x, plaza_white, rim_alpha, lut
    return apply_love_garden_patch(Image.fromarray(restyled_4x, mode="RGB"), config, scale_mult=2)


def _slice_padded_webp_tiles(
    upscaled_img: Image.Image,
    padded_w: int,
    padded_h: int,
    tile_size: int,
    overlap: int,
    ground_rgb: tuple[int, ...],
    tiles_dir: Path,
    src_prefix: str,
    quality: int,
    version_query: str = "",
) -> tuple[list[dict], int, int]:
    """Pad image bottom-right with off-campus ground color and slice into WebP tiles with overlap."""
    tiles_dir.mkdir(parents=True, exist_ok=True)
    padded = Image.new("RGB", (padded_w, padded_h), ground_rgb)
    padded.paste(upscaled_img, (0, 0))

    cols = padded_w // tile_size
    rows = padded_h // tile_size
    tiles_meta = []
    for r in range(rows):
        y = r * tile_size
        h_tile = min(tile_size + overlap, padded_h - y)
        for c in range(cols):
            x = c * tile_size
            w_tile = min(tile_size + overlap, padded_w - x)
            tile = padded.crop((x, y, x + w_tile, y + h_tile))
            tile_name = f"r{r:02d}_c{c:02d}.webp"
            tile.save(tiles_dir / tile_name, format="WEBP", quality=quality, method=4)
            tiles_meta.append({
                "row": r,
                "col": c,
                "x": x,
                "y": y,
                "w": w_tile,
                "h": h_tile,
                "logicalW": tile_size,
                "logicalH": tile_size,
                "src": f"{src_prefix}/{tile_name}{version_query}",
            })
    return tiles_meta, cols, rows


def generate_tiles_and_meta(
    cleaned: np.ndarray,
    restyled: np.ndarray,
    config: dict,
    out_dir: Path,
    qa_dir: Path | None,
) -> None:
    """Generate 2x + crisp 4x tile pyramids, base-1024.webp, and map-meta.json."""
    out_dir.mkdir(parents=True, exist_ok=True)

    w_canon = config["canonical"]["width"]
    h_canon = config["canonical"]["height"]
    w_2x = w_canon * 2
    h_2x = h_canon * 2
    padded_w = 4096
    padded_h = 6144
    w_4x = w_canon * 4
    h_4x = h_canon * 4
    padded_4x_w = 8192
    padded_4x_h = 12288
    tile_size = 512
    overlap = 1

    pil_1x = Image.fromarray(restyled, mode="RGB")
    upscaled_2x = apply_love_garden_patch(pil_1x.resize((w_2x, h_2x), Image.Resampling.LANCZOS), config, scale_mult=1)
    base_1024 = upscaled_2x.resize((1024, 1620), Image.Resampling.LANCZOS)
    base_1024.save(out_dir / "base-1024.webp", format="WEBP", quality=90, method=4)

    upscaled_4x = build_crisp_4x_restyled(cleaned, config)

    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        for fname, (x0, y0, x1, y1) in config["qa_crops_1x"].items():
            crop = upscaled_2x.crop((x0 * 2, y0 * 2, x1 * 2, y1 * 2))
            crop.save(qa_dir / fname, format="PNG")
        love_4x_crop = upscaled_4x.crop((1950 * 2, 3600 * 2, 2320 * 2, 4120 * 2))
        love_4x_crop.save(qa_dir / "qa_love_garden_4x.png", format="PNG")

    asset_version = "20261205b"
    version_query = f"?v={asset_version}"

    ground_rgb = tuple(config["rbf_restyle"]["ground_offcampus_rgb"])
    tiles_meta, cols, rows = _slice_padded_webp_tiles(
        upscaled_2x,
        padded_w,
        padded_h,
        tile_size,
        overlap,
        ground_rgb,
        out_dir / "tiles",
        "/map-assets/tiles",
        quality=90,
        version_query=version_query,
    )
    tiles4x_meta, _, _ = _slice_padded_webp_tiles(
        upscaled_4x,
        padded_4x_w,
        padded_4x_h,
        tile_size,
        overlap,
        ground_rgb,
        out_dir / "tiles-4x",
        "/map-assets/tiles-4x",
        quality=84,
        version_query=version_query,
    )

    sector_grid = {
        "cols": [
            {
                "label": c["label"],
                "x0": c["x0"],
                "x1": c["x1"],
                "x0Norm": round(c["x0"] / w_canon, 6),
                "x1Norm": round(c["x1"] / w_canon, 6),
            }
            for c in config["sector_grid"]["cols"]
        ],
        "rows": [
            {
                "label": r["label"],
                "y0": r["y0"],
                "y1": r["y1"],
                "y0Norm": round(r["y0"] / h_canon, 6),
                "y1Norm": round(r["y1"] / h_canon, 6),
            }
            for r in config["sector_grid"]["rows"]
        ],
    }

    meta = {
        "canonicalWidth": w_canon,
        "canonicalHeight": h_canon,
        "aspectRatio": round(w_canon / h_canon, 7),
        "upscaledWidth": w_2x,
        "upscaledHeight": h_2x,
        "paddedWidth": padded_w,
        "paddedHeight": padded_h,
        "upscaled4xWidth": w_4x,
        "upscaled4xHeight": h_4x,
        "padded4xWidth": padded_4x_w,
        "padded4xHeight": padded_4x_h,
        "tileSize": tile_size,
        "tileOverlap": overlap,
        "cols": cols,
        "rows": rows,
        "baseImage": {
            "src": f"/map-assets/base-1024.webp{version_query}",
            "width": 1024,
            "height": 1620,
        },
        "outerStreetsSvg": {
            "src": "/map-assets/outer-streets.svg",
            "viewBox": f"0 0 {w_canon} {h_canon}",
        },
        "tiles": tiles_meta,
        "tiles4x": tiles4x_meta,
        "sectorGrid": sector_grid,
    }
    (out_dir / "map-meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def build_official_seed(
    page: pymupdf.Page,
    rgb_orig: np.ndarray,
    config: dict,
    legend: dict[str, str],
    badges: list[dict],
    p_boxes: list[dict],
    wcs: list[dict],
    atms: list[dict],
    seed_out: Path,
) -> None:
    """Build strict PDF-only data/official-map-seed.json and validate all schema invariants."""
    w_canon = config["canonical"]["width"]
    h_canon = config["canonical"]["height"]
    bx0, by0, bx1, by1 = config["canonical"]["pdf_bbox"]
    sx = w_canon / (bx1 - bx0)
    sy = h_canon / (by1 - by0)
    sector_grid = config["sector_grid"]
    code_styles = config["code_styles"]

    def make_norm(cx: float, cy: float) -> tuple[float, float]:
        return round(cx / w_canon, 6), round(cy / h_canon, 6)

    locations: list[dict] = []

    # 1. 68 #a01830 badge locations
    code_counts = Counter(b["code"] for b in badges)
    # Group multi-occurrence badges by (code, grid_ref) to assign -1/-2 tie-breakers
    by_code_grid: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for b in badges:
        gref = grid_ref_for_pixel(b["cx"], b["cy"], sector_grid)
        b["grid_ref"] = gref
        by_code_grid[(b["code"], gref)].append(b)

    for (code, gref), items in by_code_grid.items():
        items.sort(key=lambda it: (it["cy"], it["cx"]))
        for idx, b in enumerate(items, 1):
            code_lower = code.lower()
            if code_counts[code] == 1:
                slug = f"code-{code_lower}" if code.isdigit() else code_lower
            else:
                base_slug = f"{code_lower}-{gref.lower()}"
                slug = base_slug if len(items) == 1 else f"{base_slug}-{idx}"

            style = code_styles[code]
            is_pub = style.get("is_published", True)
            official_name = legend.get(code) or style["fallback_name"]
            xn, yn = make_norm(b["cx"], b["cy"])
            locations.append({
                "slug": slug,
                "official_name": official_name,
                "pdf_code": code,
                "grid_ref": gref,
                "category_slug": style["category_slug"],
                "x_norm": xn,
                "y_norm": yn,
                "icon_key": style["icon_key"],
                "blip_color": style["blip_color"],
                "min_zoom_tier": style["min_zoom_tier"],
                "priority": style["priority"],
                "description": None,
                "is_published": is_pub,
                "aliases": [],
            })

    # 2. 4 PDF-named gates (computed dynamically from PDF text label bboxes + entrance offset)
    td = page.get_text("dict")
    label_centers: dict[str, tuple[float, float]] = {}
    for block in td["blocks"]:
        if block.get("type") != 0:
            continue
        for line in block["lines"]:
            x0, y0, x1, y1 = line["bbox"]
            if y0 < 135.0:
                continue
            txt = normalize_persian("".join(sp["text"] for sp in line["spans"]))
            if txt.startswith("ورودی"):
                px0, py0 = (x0 - bx0) * sx, (y0 - by0) * sy
                px1, py1 = (x1 - bx0) * sx, (y1 - by0) * sy
                label_centers[txt] = (0.5 * (px0 + px1), 0.5 * (py0 + py1))

    for g in config["facility_masks"]["named_gates"]:
        lbl = g["pdf_label"]
        if lbl not in label_centers:
            raise RuntimeError(f"Could not find gate label {lbl!r} in PDF text")
        lcx, lcy = label_centers[lbl]
        cx = lcx + g["offset_px"][0]
        cy = lcy + g["offset_px"][1]
        xn, yn = make_norm(cx, cy)
        locations.append({
            "slug": g["slug"],
            "official_name": lbl,
            "pdf_code": None,
            "grid_ref": grid_ref_for_pixel(cx, cy, sector_grid),
            "category_slug": g["category_slug"],
            "x_norm": xn,
            "y_norm": yn,
            "icon_key": g["icon_key"],
            "blip_color": g["blip_color"],
            "min_zoom_tier": g["min_zoom_tier"],
            "priority": g["priority"],
            "description": None,
            "is_published": True,
            "aliases": [],
        })

    # 3. 2 Azadi South Fence gates (titled "درب ورودی")
    for gf in config["facility_masks"]["gate_fences"]:
        cx, cy = compute_nonwhite_centroid(rgb_orig, gf["bbox"], y_min_filter=gf["erase_y0"])
        xn, yn = make_norm(cx, cy)
        locations.append({
            "slug": gf["slug"],
            "official_name": gf["official_name"],
            "pdf_code": None,
            "grid_ref": grid_ref_for_pixel(cx, cy, sector_grid),
            "category_slug": gf["category_slug"],
            "x_norm": xn,
            "y_norm": yn,
            "icon_key": gf["icon_key"],
            "blip_color": gf["blip_color"],
            "min_zoom_tier": gf["min_zoom_tier"],
            "priority": gf["priority"],
            "description": None,
            "is_published": True,
            "aliases": [],
        })

    # 4. Metro, BRT, 2 Restaurants
    for fac in [config["facility_masks"]["metro"], config["facility_masks"]["brt"]] + config["facility_masks"]["restaurants"]:
        cx, cy = compute_nonwhite_centroid(rgb_orig, fac["bbox"])
        xn, yn = make_norm(cx, cy)
        locations.append({
            "slug": fac["slug"],
            "official_name": fac["official_name"],
            "pdf_code": None,
            "grid_ref": grid_ref_for_pixel(cx, cy, sector_grid),
            "category_slug": fac["category_slug"],
            "x_norm": xn,
            "y_norm": yn,
            "icon_key": fac["icon_key"],
            "blip_color": fac["blip_color"],
            "min_zoom_tier": fac["min_zoom_tier"],
            "priority": fac["priority"],
            "description": None,
            "is_published": True,
            "aliases": [],
        })

    # 5. 1 WC
    wc = wcs[0]
    xn, yn = make_norm(wc["cx"], wc["cy"])
    locations.append({
        "slug": "wc-abn",
        "official_name": "سرویس بهداشتی",
        "pdf_code": None,
        "grid_ref": grid_ref_for_pixel(wc["cx"], wc["cy"], sector_grid),
        "category_slug": "parking",
        "x_norm": xn,
        "y_norm": yn,
        "icon_key": "info_point",
        "blip_color": "#4DA6FF",
        "min_zoom_tier": 3,
        "priority": 35,
        "description": None,
        "is_published": True,
        "aliases": [],
    })

    # 6. 5 ATMs
    atms_sorted = sorted(atms, key=lambda a: (a["cy"], a["cx"]))
    atm_grid_counts: Counter[str] = Counter()
    for a in atms_sorted:
        gref = grid_ref_for_pixel(a["cx"], a["cy"], sector_grid)
        a["grid_ref"] = gref
        atm_grid_counts[gref] += 1

    atm_grid_idx: Counter[str] = Counter()
    for a in atms_sorted:
        gref = a["grid_ref"]
        atm_grid_idx[gref] += 1
        slug = f"atm-{gref.lower()}" if atm_grid_counts[gref] == 1 else f"atm-{gref.lower()}-{atm_grid_idx[gref]}"
        xn, yn = make_norm(a["cx"], a["cy"])
        locations.append({
            "slug": slug,
            "official_name": "دستگاه کارت‌خوان",
            "pdf_code": None,
            "grid_ref": gref,
            "category_slug": "public-services",
            "x_norm": xn,
            "y_norm": yn,
            "icon_key": "bank_atm",
            "blip_color": "#FFD166",
            "min_zoom_tier": 3,
            "priority": 35,
            "description": None,
            "is_published": True,
            "aliases": [],
        })

    # 7. 42 [P] parking symbols
    p_sorted = sorted(p_boxes, key=lambda p: (p["cy"], p["cx"]))
    p_grid_idx: Counter[str] = Counter()
    for p in p_sorted:
        gref = grid_ref_for_pixel(p["cx"], p["cy"], sector_grid)
        p_grid_idx[gref] += 1
        slug = f"p-{gref.lower()}-{p_grid_idx[gref]}"
        xn, yn = make_norm(p["cx"], p["cy"])
        locations.append({
            "slug": slug,
            "official_name": "پارکینگ",
            "pdf_code": None,
            "grid_ref": gref,
            "category_slug": "parking",
            "x_norm": xn,
            "y_norm": yn,
            "icon_key": "parking_car",
            "blip_color": "#4DA6FF",
            "min_zoom_tier": 3,
            "priority": 25,
            "description": None,
            "is_published": True,
            "aliases": [],
        })

    # Enforce strict invariants
    categories = config["categories"]
    cat_slugs = {c["slug"] for c in categories}
    assert len(categories) == 8, f"Expected 8 categories, got {len(categories)}"
    assert len(locations) == 126, f"Expected 126 locations, got {len(locations)}"

    seen_slugs = set()
    present_pdf_codes = set()
    for loc in locations:
        slug = loc["slug"]
        assert re.fullmatch(r"[a-z0-9-]+", slug), f"Invalid slug: {slug}"
        assert slug not in seen_slugs, f"Duplicate slug: {slug}"
        seen_slugs.add(slug)
        assert loc["category_slug"] in cat_slugs, f"Unknown category_slug: {loc['category_slug']}"
        assert loc["icon_key"] in VALID_ICON_KEYS, f"Invalid icon_key: {loc['icon_key']}"
        assert loc["blip_color"] in VALID_SWATCHES, f"Invalid blip_color: {loc['blip_color']}"
        assert loc["min_zoom_tier"] in (1, 2, 3), f"Invalid zoom tier: {loc['min_zoom_tier']}"
        assert 0 <= loc["priority"] <= 100, f"Invalid priority: {loc['priority']}"
        assert 0.0 <= loc["x_norm"] <= 1.0, f"x_norm out of bounds: {loc['x_norm']}"
        assert 0.0 <= loc["y_norm"] <= 1.0, f"y_norm out of bounds: {loc['y_norm']}"
        assert isinstance(loc["aliases"], list) and len(loc["aliases"]) == 0, f"Non-empty aliases on {slug}"
        if loc["pdf_code"] is not None:
            present_pdf_codes.add(loc["pdf_code"])

    assert set(legend.keys()).issubset(present_pdf_codes), "Missing legend codes in seed locations"
    by_slug = {loc["slug"]: loc for loc in locations}
    assert by_slug["lib"]["is_published"] is False
    assert by_slug["che"]["is_published"] is False

    seed_payload = {
        "meta": {
            "source": "map.pdf",
            "canonicalWidth": w_canon,
            "canonicalHeight": h_canon,
            "pdfBbox": config["canonical"]["pdf_bbox"],
            "generatedBy": "scripts/prepare-map.py",
            "totalCategories": len(categories),
            "totalLocations": len(locations),
            "strictZeroAliases": True,
        },
        "categories": categories,
        "locations": locations,
    }
    seed_out.parent.mkdir(parents=True, exist_ok=True)
    seed_out.write_text(json.dumps(seed_payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare map-che Leonida dark assets and official PDF seed JSON.")
    parser.add_argument("--pdf", type=Path, default=Path("/home/amir/Downloads/temp/map.pdf"))
    parser.add_argument("--masks", type=Path, default=Path(__file__).resolve().parent / "map-masks.json")
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent.parent / "public" / "map-assets")
    parser.add_argument("--seed-out", type=Path, default=Path(__file__).resolve().parent.parent / "data" / "official-map-seed.json")
    parser.add_argument("--qa-dir", type=Path, default=None)
    parser.add_argument("--assets-only", action="store_true", help="Regenerate map raster/tiles without overwriting official-map-seed.json")
    args = parser.parse_args()

    config = json.loads(args.masks.read_text(encoding="utf-8"))
    w_canon = config["canonical"]["width"]
    h_canon = config["canonical"]["height"]

    doc = pymupdf.open(str(args.pdf))
    page = doc[0]

    rgb_orig = extract_canonical_raster(args.pdf, doc, w_canon, h_canon)
    legend = extract_legend_entries(page)
    badges = detect_and_match_badges(rgb_orig, config["badge_code_anchors"])
    p_boxes, wcs, atms = detect_blue_boxes_and_atms(rgb_orig)

    cleaned = clean_and_inpaint_raster(rgb_orig, config, badges, p_boxes, wcs, atms)
    restyled = restyle_leonida_rbf(cleaned, config)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    build_outer_streets_svg(page, config, args.out_dir / "outer-streets.svg")
    generate_tiles_and_meta(cleaned, restyled, config, args.out_dir, args.qa_dir)
    if not args.assets_only:
        build_official_seed(page, rgb_orig, config, legend, badges, p_boxes, wcs, atms, args.seed_out)

    print(
        f"Prepared map-che assets successfully: "
        f"badges={len(badges)}, p_boxes={len(p_boxes)}, atms={len(atms)}, "
        f"legend={len(legend)}, out_dir={args.out_dir}, seed={args.seed_out}"
    )


if __name__ == "__main__":
    main()
