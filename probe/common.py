import json, sys, pathlib, numpy as np, cv2, onnxruntime as ort, time
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "cameras"))
CLIP = (np.float32([0.48145466, 0.4578275, 0.40821073]), np.float32([0.26862954, 0.26130258, 0.27577711]))
HALF = (np.float32([.5, .5, .5]), np.float32([.5, .5, .5]))
INET = (np.float32([0.485, 0.456, 0.406]), np.float32([0.229, 0.224, 0.225]))
MODELS = {"clip32": ("m/clip32.onnx", CLIP, 224), "siglip": ("m/siglip.onnx", HALF, 224), "dinos": ("m/dinos.onnx", INET, 224), "siglipq": ("m/siglipq.onnx", HALF, 224), "dinosq": ("m/dinosq.onnx", INET, 224), "clip32q": ("m/clip32q.onnx", CLIP, 224)}
def views(im):
    h, w = im.shape[:2]
    s = min(h, w)
    if w >= h: a, b = im[:, :s], im[:, w - s:]
    else: a, b = im[:s], im[h - s:]
    return [cv2.resize(v, (224, 224), interpolation=cv2.INTER_AREA if min(v.shape[:2]) > 224 else cv2.INTER_LINEAR) for v in (im, a, b)]
class Eyes:
    def __init__(self, names=None):
        o = ort.SessionOptions(); o.intra_op_num_threads = 4
        self.s = {}
        for n, (f, norm, _) in MODELS.items():
            if (names is None or n in names) and pathlib.Path(f).exists(): self.s[n] = (ort.InferenceSession(f, o, providers=["CPUExecutionProvider"]), norm)
        self.t = dict.fromkeys(self.s, 0.0)
    def __call__(self, im):
        vs = np.stack([cv2.cvtColor(v, cv2.COLOR_BGR2RGB) for v in views(im)]).astype(np.float32) / 255
        out = {}
        for n, (s, (m, d)) in self.s.items():
            t = time.time()
            x = ((vs - m) / d).transpose(0, 3, 1, 2)
            r = s.run(None, {s.get_inputs()[0].name: x})
            names = [o.name for o in s.get_outputs()]
            if "image_embeds" in names: f = r[names.index("image_embeds")]
            elif "pooler_output" in names and n.startswith("siglip"): f = r[names.index("pooler_output")]
            else: h = r[0]; f = np.concatenate([h[:, 0], h[:, 1:].mean(1)], 1)
            out[n] = f.astype(np.float32); self.t[n] += time.time() - t
        return out
def small(im, wide=720):
    h, w = im.shape[:2]
    return im if w <= wide else cv2.resize(im, (wide, round(h * wide / w)), interpolation=cv2.INTER_AREA)
class Keep:
    """pictures (for looking at by eye, once) and the numbers the models make of them"""
    def __init__(self, out): self.p = pathlib.Path(out); (self.p / "pic").mkdir(parents=True, exist_ok=True); self.meta = []; self.f = {}
    def add(self, name, im, feats, **meta):
        cv2.imwrite(str(self.p / "pic" / f"{name}.jpg"), small(im), [cv2.IMWRITE_JPEG_QUALITY, 82])
        self.meta.append({"name": name, "size": [im.shape[1], im.shape[0]], "light": float(im.mean()), **meta})
        for n, v in feats.items(): self.f.setdefault(n, []).append(v)
    def save(self):
        (self.p / "meta.json").write_text(json.dumps(self.meta))
        if self.f: np.savez_compressed(self.p / "feats.npz", **{n: np.stack(v).astype(np.float16) for n, v in self.f.items()})
