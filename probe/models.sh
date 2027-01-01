mkdir -p m; H=https://huggingface.co
d(){ curl -sSfL --retry 3 -o "$1" "$2" && ls -l "$1"; }
d m/clip32.onnx $H/Xenova/clip-vit-base-patch32/resolve/main/onnx/vision_model.onnx &
d m/siglip.onnx $H/onnx-community/siglip2-base-patch16-224-ONNX/resolve/main/onnx/vision_model.onnx &
d m/dinos.onnx $H/Xenova/dinov2-small/resolve/main/onnx/model.onnx &
d m/dinob.onnx $H/Xenova/dinov2-base/resolve/main/onnx/model.onnx &
wait
