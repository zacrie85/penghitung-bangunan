# Bangun app_parts/08_ai_data.js: runtime ORT (wasm+mjs) dan model YOLOv8 INT8 sebagai base64
import base64, os
P = '/home/z/my-project/scripts/app_parts'
def b64(path):
    with open(path, 'rb') as f:
        return base64.b64encode(f.read()).decode()

wasm = b64('/home/z/my-project/scripts/ai_models/ortweb/ort-wasm-simd-threaded.wasm')
mjs  = b64('/home/z/my-project/scripts/ai_models/ortweb/ort-wasm-simd-threaded.mjs')
model = b64('/home/z/my-project/scripts/ai_models/flkennedy_int8.onnx')

out = [
    '/* ================= Data AI: runtime ORT + model YOLOv8-seg INT8 (dihasilkan oleh make_ai_data.py) ================= */',
    '/* Model: flkennedy/YOLOv8s-building-segmentation-demo (lisensi MIT), kuantisasi INT8 dinamis.',
    '   Kelas: Building. Masukan 640x640, keluaran: output0 [1,37,8400] + proto [1,32,160,160]. */',
    'const AI_WASM_B64 = "%s";' % wasm,
    'const AI_MJS_B64 = "%s";' % mjs,
    'const AI_MODEL_B64 = "%s";' % model,
]
with open(os.path.join(P, '08_ai_data.js'), 'w') as f:
    f.write('\n'.join(out) + '\n')
print('08_ai_data.js:', os.path.getsize(os.path.join(P, '08_ai_data.js')) // 1024 // 1024, 'MB')
