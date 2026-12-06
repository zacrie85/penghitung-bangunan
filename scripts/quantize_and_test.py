# Kuantisasi dinamis INT8 model YOLOv8-seg ONNX + uji kualitas pada gambar uji
import os, sys
import numpy as np
from PIL import Image, ImageDraw
import onnxruntime as ort
from onnxruntime.quantization import quantize_dynamic, QuantType

SRC = 'scripts/ai_models/flkennedy_best.onnx'
DST = 'scripts/ai_models/flkennedy_int8.onnx'

if not os.path.exists(DST):
    quantize_dynamic(SRC, DST, weight_type=QuantType.QUInt8)
    print('quantized ->', DST, os.path.getsize(DST)//1024//1024, 'MB (asal', os.path.getsize(SRC)//1024//1024, 'MB)')

import json
meta = json.load(open('scripts/ai_models/flkennedy.onnx.json'))
names = meta['names']; task = meta['task']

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
    order = scores.argsort()[::-1]; keep = []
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

def run(sess, im_path, conf=0.25):
    im = Image.open(im_path).convert('RGB')
    W, H = im.size
    lb, r, dx, dy = letterbox(im)
    x = (lb.astype(np.float32) / 255.0).transpose(2, 0, 1)[None]
    outs = sess.run(None, {sess.get_inputs()[0].name: x})
    pred = outs[0][0].T
    proto = outs[1] if len(outs) > 1 and outs[1] is not None else None
    nc = len(names)
    boxes, scores = pred[:, :4], pred[:, 4:4+nc].max(axis=1)
    msk = scores > conf
    boxes, scores = boxes[msk], scores[msk]
    coefs = pred[msk, 4+nc:] if (task=='segment' and proto is not None) else None
    xy = boxes[:, :2]; wh = boxes[:, 2:4]
    xyxy = np.concatenate([xy - wh/2, xy + wh/2], axis=1)
    keep = nms(xyxy, scores)
    xyxy, scores = xyxy[keep], scores[keep]
    if coefs is not None: coefs = coefs[keep]
    xyxy[:, [0,2]] -= dx; xyxy[:, [1,3]] -= dy; xyxy /= r
    nmask = 0
    if coefs is not None and proto is not None and len(coefs):
        pm = proto[0]
        mfull = sigmoid((coefs @ pm.reshape(pm.shape[0], -1)).reshape(-1, pm.shape[1], pm.shape[2]))
        for i in range(len(xyxy)):
            m = Image.fromarray((mfull[i]*255).astype(np.uint8)).resize((W, H))
            arr = np.array(m) > 0.5
            x1, y1, x2, y2 = [int(v) for v in xyxy[i]]
            cut = np.zeros((H, W), bool)
            cut[max(0,y1):min(H,y2), max(0,x1):min(W,x2)] = arr[max(0,y1):min(H,y2), max(0,x1):min(W,x2)]
            if cut.sum() > 30: nmask += 1
    return len(xyxy), nmask, float(scores.max()) if len(scores) else 0.0

imgs = ['scripts/test_aerial.png', 'scripts/ai_models/esri_tile.png']
for path, label in [(SRC, 'fp32'), (DST, 'int8')]:
    sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    for im_path in imgs:
        n, nm, s = run(sess, im_path)
        print(f'{label}: {os.path.basename(im_path)} -> {n} box / {nm} mask / skor {s:.2f}')
