import time, threading, numpy as np, onnxruntime as ort, os, platform, subprocess
print(subprocess.run("lscpu | grep 'Model name'", shell=True, capture_output=True, text=True).stdout.strip(), os.cpu_count())
def rate(files, workers, threads, spin, batch=3, secs=5):
    o = ort.SessionOptions(); o.intra_op_num_threads = threads
    if not spin: o.add_session_config_entry("session.intra_op.allow_spinning", "0")
    S = [ort.InferenceSession(f, o, providers=["CPUExecutionProvider"]) for f in files]; x = np.random.rand(batch, 3, 224, 224).astype(np.float32); n = [0]; end = time.time() + secs
    def go():
        while time.time() < end:
            for s in S: s.run(None, {s.get_inputs()[0].name: x})
            n[0] += 1
    T = [threading.Thread(target=go) for _ in range(workers)]; t = time.time(); [a.start() for a in T]; [a.join() for a in T]
    return round((time.time() - t) / n[0] * 1000)
for f in (["m/clip32.onnx"], ["m/dinos.onnx"], ["m/clip32.onnx", "m/dinos.onnx"], ["m/clip32q.onnx"], ["m/dinosq.onnx"]):
    print([g[2:] for g in f], {f"{w}x{t}{'' if s else ' no spin'}": rate(f, w, t, s) for w, t, s in ((2, 2, True), (2, 2, False), (4, 1, True))}, "ms per picture", flush=True)
