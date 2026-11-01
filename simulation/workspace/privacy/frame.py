"""Memory-only pixel processing. Raw pixels and OCR never receive filenames."""
import base64, csv, hashlib, io, json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageGrab


def recognize(png):
    # Keep the same English model and sparse-text mode, with a warm engine.
    # Failures/timeouts remain local to the current tile and are never cached.
    global warm_reader
    if warm_reader is None:
        from warm_ocr import WarmOCR
        warm_reader = WarmOCR()
    return warm_reader.read(png)


warm_reader = None


def recognize_cli(png):
    try:
        result = subprocess.run(
            ['tesseract', 'stdin', 'stdout', '-l', 'eng', '--psm', '11', 'tsv'],
            input=png, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=6, env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
    except subprocess.TimeoutExpired:
        return None, 'ocr_timeout'
    if result.returncode:
        return None, 'ocr_failed'
    words = []
    try:
        for row in csv.DictReader(io.StringIO(result.stdout.decode()), delimiter='\t', quoting=csv.QUOTE_NONE):
            if row.get('level') == '5' and row.get('text', '').strip():
                words.append({'text': row['text'], 'box': [int(row[k]) for k in ['left', 'top', 'width', 'height']],
                              'line': [row[k] for k in ['block_num', 'par_num', 'line_num']]})
    except (ValueError, KeyError, UnicodeError):
        return None, 'ocr_invalid_output'
    return words, None


def inspect_tiles(im, cached_keys, reader=recognize):
    # Overlap preserves ordinary text lines at band boundaries. DOM geometry
    # remains the primary protection; OCR is secondary, not perfect recognition.
    tiles = []
    for top in range(0, im.height, 360):
        y, bottom = max(0, top - 64), min(im.height, top + 360 + 64)
        box = [0, y, im.width, bottom - y]
        tile = im.crop((0, y, im.width, bottom))
        key = hashlib.sha256(json.dumps(box).encode() + tile.tobytes()).hexdigest()
        if key in cached_keys:
            tiles.append({'key': key, 'box': box, 'reused': True})
            continue
        data = io.BytesIO()
        tile.save(data, format='PNG')
        words, error = reader(data.getvalue())
        if error:
            # A failed region is explicitly masked; it is NEVER cached as a
            # successful read, so the next capture retries immediately.
            tiles.append({'key': key, 'box': box, 'error': error})
            continue
        for word in words:
            word['box'][1] += y
        tiles.append({'key': key, 'box': box, 'words': words, 'reused': False})
    return tiles


def process(request):
    if request['mode'] == 'capture':
        # XCB reads the current desktop synchronously into memory. No external
        # screenshot utility, subprocess startup, raw file or prior frame.
        im = ImageGrab.grab(xdisplay=':99').convert('RGB')
        if im.size != (1920, 1080):
            raise ValueError('size')
    elif request['mode'] == 'placeholder':
        im = Image.new('RGB', (1920, 1080), (24, 25, 28))
        ImageDraw.Draw(im).text((60, 80), 'Capture protection unavailable - this moment was not recorded.', fill='white')
    else:
        im = Image.open(io.BytesIO(base64.b64decode(request['png']))).convert('RGB')
        if im.size != (1920, 1080):
            raise ValueError('size')
        draw = ImageDraw.Draw(im)
        for x, y, w, h in request.get('rects', []):
            left, top, right, bottom = max(0, int(x)), max(0, int(y)), min(1919, int(x+w+1)), min(1079, int(y+h+1))
            if w > 0 and h > 0 and right >= left and bottom >= top:
                draw.rectangle((left, top, right, bottom), fill=(0, 0, 0))
    if request['mode'] == 'ocr':
        return {'tiles': inspect_tiles(im, set(request.get('cachedTileKeys', [])))}
    out = io.BytesIO()
    im.save(out, format='PNG', compress_level=1)
    return {'png': base64.b64encode(out.getvalue()).decode()}


if __name__ == '__main__':
    # One bounded request/response per line; caches contain no screenshots.
    # The worker keeps imports warm, not captured desktop buffers.
    for line in sys.stdin:
        try:
            request = json.loads(line)
            response = process(request)
            print(json.dumps(response), flush=True)
            del request, response
        except Exception:
            # Never expose process stderr, OCR, URLs or pixels on errors.
            print(json.dumps({'error': 'pixel_worker_failed'}), flush=True)
