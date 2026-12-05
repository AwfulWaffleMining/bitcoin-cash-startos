# assets/

Supplementary files that ship inside the `.s9pk` alongside the compiled code.

This directory is **required and must not be empty**: `start-cli s9pk
list-ingredients` lists `assets` as an ingredient, and git does not track empty
directories, so an empty one fails the build with:

    make[1]: *** No rule to make target 'assets', needed by 'ingredients'.

This package currently ships **no runtime assets**: `docker_entrypoint.sh` is
baked into the image by the `Dockerfile`, and `bitcoin.conf` is generated at
start rather than templated from a file here. This README exists only to keep
the directory tracked. Do not delete it unless you are adding real assets to
replace it.
