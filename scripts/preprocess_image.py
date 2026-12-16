import base64
import json
import sys
import cv2
import numpy as np


def enhance_image_bytes(raw_bytes: bytes) -> dict:
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image")

    h, w = img.shape[:2]

    # Upscale small/medium screenshots to at least ~1800px width so thin characters like '*' remain razor sharp
    target_min_width = 1800
    if w < target_min_width:
        scale = min(3.0, target_min_width / max(w, 1))
        img = cv2.resize(
            img,
            (int(w * scale), int(h * scale)),
            interpolation=cv2.INTER_CUBIC,
        )

    # Mild local contrast enhancement on luminance channel + gentle edge sharpening
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_chan)
    merged = cv2.merge((l_enhanced, a_chan, b_chan))
    enhanced = cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)

    # Gentle unsharp mask so small symbols (*, ;, 1-5) do not blur or vanish
    blurred = cv2.GaussianBlur(enhanced, (0, 0), sigmaX=1.2)
    sharpened = cv2.addWeighted(enhanced, 1.35, blurred, -0.35, 0)

    ok, png_buf = cv2.imencode(".png", sharpened, [cv2.IMWRITE_PNG_COMPRESSION, 3])
    if not ok:
        raise ValueError("Unable to encode enhanced PNG")

    new_h, new_w = sharpened.shape[:2]
    return {
        "ok": True,
        "base64": base64.b64encode(png_buf.tobytes()).decode("ascii"),
        "mimeType": "image/png",
        "width": new_w,
        "height": new_h,
    }


def main():
    try:
        payload = json.loads(sys.stdin.read())
        raw = base64.b64decode(payload["base64"])
        result = enhance_image_bytes(raw)
        sys.stdout.write(json.dumps(result))
    except Exception as exc:
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}))


if __name__ == "__main__":
    main()
