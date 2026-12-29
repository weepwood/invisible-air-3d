#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p cache
${CXX:-c++} -std=c++17 -O3 -ffp-contract=fast -pthread -Wall -Wextra bake/bake.cpp -o cache/baker
