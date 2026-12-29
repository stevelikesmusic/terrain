#!/bin/sh
# sheet.sh dir a b c d -> dir/m.jpg contact sheet
cd "$1"; shift; ffmpeg -v error -y -i $1.jpg -i $2.jpg -i $3.jpg -i $4.jpg -filter_complex "[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack,scale=2000:-1" ${5:-m}.jpg
