"""Reusable local Tesseract engine, with per-region timeout and process recovery."""
import ctypes, ctypes.util, io, multiprocessing, os, signal
from PIL import Image


def engine(pipe, parent):
    # A killed pixel worker must not leave its OCR process or pixels behind.
    libc = ctypes.CDLL(None)
    libc.prctl(1, signal.SIGKILL)
    if os.getppid() != parent:
        return
    os.environ['OMP_THREAD_LIMIT'] = '1'
    # A forked process can inherit an initialized OpenMP runtime. Environment
    # changes alone do not reset that runtime's thread settings.
    omp = ctypes.CDLL(ctypes.util.find_library('gomp'))
    omp.omp_set_num_threads.argtypes = [ctypes.c_int]
    omp.omp_set_num_threads(1)
    omp.omp_set_dynamic.argtypes = [ctypes.c_int]
    omp.omp_set_dynamic(0)
    lib = ctypes.CDLL(ctypes.util.find_library('tesseract'))
    pointer = ctypes.c_void_p
    signatures = {
        'TessBaseAPICreate': ([], pointer),
        'TessBaseAPIInit3': ([pointer, ctypes.c_char_p, ctypes.c_char_p], ctypes.c_int),
        'TessBaseAPISetPageSegMode': ([pointer, ctypes.c_int], None),
        'TessBaseAPISetImage': ([pointer, pointer, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int], None),
        'TessBaseAPIGetTsvText': ([pointer, ctypes.c_int], pointer),
        'TessDeleteText': ([pointer], None),
        'TessBaseAPIClear': ([pointer], None),
        'TessBaseAPIClearAdaptiveClassifier': ([pointer], None),
        'TessBaseAPIDelete': ([pointer], None),
    }
    for name, (args, result) in signatures.items():
        getattr(lib, name).argtypes = args
        getattr(lib, name).restype = result
    api = lib.TessBaseAPICreate()
    if lib.TessBaseAPIInit3(api, None, b'eng'):
        raise RuntimeError('ocr_init_failed')
    lib.TessBaseAPISetPageSegMode(api, 11)
    try:
        while True:
            png = pipe.recv()
            image = Image.open(io.BytesIO(png)).convert('RGB')
            data = ctypes.create_string_buffer(image.tobytes())
            text = None
            try:
                lib.TessBaseAPIClearAdaptiveClassifier(api)
                lib.TessBaseAPISetImage(api, data, image.width, image.height, 3, image.width * 3)
                text = lib.TessBaseAPIGetTsvText(api, 0)
                if not text:
                    raise RuntimeError('ocr_failed')
                words = []
                for line in ctypes.string_at(text).decode().splitlines():
                    row = line.split('\t', 11)
                    if len(row) == 12 and row[0] == '5' and row[11].strip():
                        words.append({'text': row[11], 'box': [int(v) for v in row[6:10]], 'line': row[2:5]})
            finally:
                if text:
                    lib.TessDeleteText(text)
                lib.TessBaseAPIClear(api)
                del png, image, data
            pipe.send(words)
            del words
    finally:
        lib.TessBaseAPIDelete(api)


class WarmOCR:
    def __init__(self, timeout=6):
        self.timeout, self.process, self.pipe = timeout, None, None

    def close(self):
        if self.process:
            self.process.kill()
            self.process.join(timeout=1)
            self.process.close()
            self.process = None
        if self.pipe:
            self.pipe.close()
            self.pipe = None

    def read(self, png):
        try:
            if self.process is None:
                self.pipe, child = multiprocessing.Pipe()
                self.process = multiprocessing.Process(target=engine, args=(child, os.getpid()), daemon=True)
                self.process.start()
                child.close()
            self.pipe.send(png)
            if not self.pipe.poll(self.timeout):
                self.close()
                return None, 'ocr_timeout'
            return self.pipe.recv(), None
        except Exception:
            self.close()
            return None, 'ocr_failed'
