FROM gcr.io/oss-fuzz-base/base-builder@sha256:706278fb191c4ef13d1863380754356a7229a2dda98217a2f2cb75a8e930e977
COPY . $SRC/suraes
WORKDIR $SRC/suraes
COPY .clusterfuzzlite/build.sh $SRC/
