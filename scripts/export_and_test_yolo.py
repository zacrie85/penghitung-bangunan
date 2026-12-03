# Ekspor bobot YOLOv8 (.pt) -> ONNX + uji inferensi dengan onnxruntime murni
# Pemakaian: python export_and_test_yolo.py <best.pt> <out.onnx> <img1> [<img2> ...]
import sys, os, shutil
import numpy as np
from PIL import Image, ImageDraw

pt_path, onnx_path = sys.argv[1], sys.argv[2]
imgs = sys.argv[3:]

# 1) Ekspor ONNX (imgsz 640, opset 12 agar kompatibel onnxruntime-web)
if not os.path.exists(onnx_path):
    from ultralytics import YOLO
    m = YOLO(pt_path)
    ok = m.export(format='onnx', imgsz=640, opset=12, simplify=True, half=False)
    print('export ->', ok)
    src = onnx_path if os.path.exists(onnx_path) else str(ok)
    if src != onnx_path:
        shutil.copy(src, onnx_path)
    # simpan metadata
    import json
    meta = {'names': m.model.names, 'task': m.task}
    json.dump(meta, open(onnx_path + '.json', 'w'))
    print('names:', meta)

import onnxruntime as ort
sess = ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider'])
print('inputs:', [(i.name, i.shape) for i in sess.get_inputs()])
print('outputs:', [(o.name, o.shape) for o in sess.get_outputs()])

import json
meta = {}
if os.path.exists(onnx_path + '.json'):
    meta = json.load(open(onnx_path + '.json'))
names = meta.get('names', {0: 'building'})
task = meta.get('task', 'segment')

def letterbox(im, new=640):
    w, h = im.size
    r = min(new / w, new / h)
    nw, nh = round(w * r), round(h * r)
    canvas = np.full((new, new, 3), 114, dtype=np.uint8)
    im2 = im.resize((nw, nh))
    canvas[(new - nh)//2:(new - nh)//2 + nh, (new - nw)//2:(new - nw)//2 + nw] = np.array(im2)
    return canvas, r, (new - nw)//2, (new - nh)//2

def sigmoid(x): return 1.0 / (1.0 + np.exp(-x))

def nms(boxes, scores, iou_thr=0.45):
    # boxes xyxy
    order = scores.argsort()[::-1]
    keep = []
    while order.size:
        i = order[0]; keep.append(i)
        xx1 = np.maximum(boxes[i,0], boxes[order[1:],0]); yy1 = np.maximum(boxes[i,1], boxes[order[1:],1])
        xx2 = np.minimum(boxes[i,2], boxes[order[1:],2]); yy2 = np.minimum(boxes[i,3], boxes[order[1:],3])
        w = np.maximum(0, xx2-xx1); h = np.maximum(0, yy2-yy1)
        inter = w*h
        a1 = (boxes[i,2]-boxes[i,0])*(boxes[i,3]-boxes[i,1])
        a2 = (boxes[order[1:],2]-boxes[order[1:],0])*(boxes[order[1:],3]-boxes[order[1:],1])
        iou = inter/(a1+a2-inter+1e-9)
        order = order[1:][iou < iou_thr]
    return keep

def run(im_path, conf=0.25):
    im = Image.open(im_path).convert('RGB')
    W, H = im.size
    lb, r, dx, dy = letterbox(im)
    x = lb.astype(np.float32) / 255.0
    x = x.transpose(2, 0, 1)[None]  # 1,3,640,640
    outs = sess.run(None, {sess.get_inputs()[0].name: x})
    pred = outs[0]  # [1, 4+nc(+32), 8400]
    proto = outs[1] if len(outs) > 1 and outs[1] is not None else None
    pred = pred[0].T  # [8400, C]
    nch = pred.shape[1]
    nc = len(names)
    boxes = pred[:, :4]
    scores = pred[:, 4:4+nc].max(axis=1)
    cls = pred[:, 4:4+nc].argmax(axis=1)
    coefs = pred[:, 4+nc:] if (task == 'segment' and proto is not None) else None
    msk = scores > conf
    boxes, scores, cls = boxes[msk], scores[msk], cls[msk]
    if coefs is not None: coefs = coefs[msk]
    # xywh (dalam ruang 640) -> xyxy
    xy = boxes[:, :2]; wh = boxes[:, 2:4]
    xyxy = np.concatenate([xy - wh/2, xy + wh/2], axis=1)
    keep = nms(xyxy, scores)
    xyxy, scores, cls = xyxy[keep], scores[keep], cls[keep]
    if coefs is not None: coefs = coefs[keep]
    # balik ke ruang gambar asli
    xyxy[:, [0,2]] -= dx; xyxy[:, [1,3]] -= dy
    xyxy /= r
    vis = im.copy(); d = ImageDraw.Draw(vis)
    nmask = 0
    masks = []
    if coefs is not None and proto is not None and len(coefs):
        pm = proto[0]  # [32,160,160]
        mfull = sigmoid((coefs @ pm.reshape(pm.shape[0], -1)).reshape(-1, pm.shape[1], pm.shape[2]))
        for i in range(len(xyxy)):
            m = mfull[i]
            mi = Image.fromarray((m*255).astype(np.uint8)).resize((W, H))
            arr = np.array(mi) > 0.5
            # potong ke bbox
            x1, y1, x2, y2 = [int(v) for v in xyxy[i]]
            x1, y1 = max(0,x1), max(0,y1); x2, y2 = min(W,x2), min(H,y2)
            cut = np.zeros((H, W), bool); cut[y1:y2, x1:x2] = arr[y1:y2, x1:x2]
            if cut.sum() > 30:
                masks.append(cut); nmask += 1
                ys, xs = np.where(cut)
                d.polygon(list(zip(xs[::7], ys[::7])), outline=(255,0,0), width=3)
    else:
        for i in range(len(xyxy)):
            d.rectangle(list(xyxy[i]), outline=(255,0,0), width=3)
    base = os.path.splitext(os.path.basename(im_path))[0]
    outp = f'/home/z/my-project/scripts/ai_models/vis_{base}.png'
    vis.save(outp)
    areas = [int(m.sum()) for m in masks]
    print(f'{os.path.basename(im_path)}: {len(xyxy)} box, {nmask} mask; skala gambar {W}x{H}; skor tertinggi={float(scores.max()):.2f}' if len(scores) else f'{os.path.basename(im_path)}: 0 deteksi')
    print('  simpan vis:', outp)

for p in imgs:
    run(p)
