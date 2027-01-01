mkdir -p m; H=https://huggingface.co
d(){ curl -sSfL --retry 3 -o "$1" "$2" && ls -l "$1" && sha256sum "$1"; }
d m/clip32.onnx $H/Xenova/clip-vit-base-patch32/resolve/main/onnx/vision_model.onnx &
d m/siglip.onnx $H/onnx-community/siglip2-base-patch16-224-ONNX/resolve/main/onnx/vision_model.onnx &
d m/dinos.onnx $H/Xenova/dinov2-small/resolve/main/onnx/model.onnx &
d m/siglipq.onnx $H/onnx-community/siglip2-base-patch16-224-ONNX/resolve/main/onnx/vision_model_int8.onnx &
d m/dinosq.onnx $H/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx &
d m/clip32q.onnx $H/Xenova/clip-vit-base-patch32/resolve/main/onnx/vision_model_quantized.onnx &
wait
for r in onnx-community/siglip2-base-patch16-224-ONNX Xenova/dinov2-small Xenova/clip-vit-base-patch32; do curl -sSL $H/api/models/$r | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['id'],d['sha'],d.get('cardData',{}).get('license'),[t for t in d['tags'] if 'license' in t or 'base_model' in t])"; done
