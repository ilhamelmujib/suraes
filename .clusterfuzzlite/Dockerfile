FROM gcr.io/oss-fuzz-base/base-builder@sha256:537cfa3365da273fdf71647f1a3d88da11322020e234e3378a530f9f5ada1b36
COPY . $SRC/suraes
WORKDIR $SRC/suraes
COPY .clusterfuzzlite/build.sh $SRC/
