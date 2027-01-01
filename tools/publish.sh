#!/bin/sh
# Prepara el sitio para publicar. Uso: publish.sh web _site
# Código y datos van en carpetas con el hash de su contenido: la caché (31 días en el dominio)
# no puede mezclar versiones, y los datos solo se vuelven a descargar si cambian.
set -e
src=$1 out=$2
hash() { (cd "$src" && find "$@" -type f | LC_ALL=C sort | xargs sha256sum | sha256sum | cut -c1-10); }
code=v-$(hash js shaders style.css) data=data-$(hash data)
rm -rf "$out"
mkdir -p "$out/$code"
cp -r "$src/js" "$src/shaders" "$src/style.css" "$out/$code/"
cp -r "$src/data" "$out/$data"
sed -e "s#data-datos=\"data\"#data-datos=\"$data\"#" -e "s#href=\"style.css\"#href=\"$code/style.css\"#" -e "s#src=\"js/#src=\"$code/js/#" "$src/index.html" > "$out/index.html"
[ "$(grep -c -e "data-datos=\"$data\"" -e "\"$code/style.css\"" -e "\"$code/js/main.js\"" "$out/index.html")" = 3 ] || { echo "index.html: no se han reescrito las tres rutas" >&2; exit 1; }
echo "$out listo: $code, $data"
