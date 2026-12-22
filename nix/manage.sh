#!/usr/bin/env bash
# Run as the Steam user, with GNU coreutils. The visible link is never replaced.
set -euo pipefail
die() { printf 'steam-pa-belarusku: %s\n' "$1" >&2; exit 1; }
[[ $# == 1 ]] || die 'Expected a store path or --remove.'
name=by.dzedahey.steam-be.star
base=${XDG_DATA_HOME:-${HOME:?}/.local/share}
[[ $base == /* ]] || die 'Expected an absolute data directory.'
dir=$base/millennium
plugins=$dir/plugins
link=$plugins/$name
state=$dir/.steam-pa-belarusku-nix
current=$state/current
for path in "$dir" "$plugins" "$state"; do
    [[ ! -L $path ]] || die "Symlinked directory, skipping: $path"
done
valid() { [[ $1 =~ ^/nix/store/[0-9a-df-np-sv-z]{32}-by\.dzedahey\.steam-be\.star$ ]]; }
# NUL-delimited readlink also distinguishes paths with a trailing newline.
target() { IFS= read -r -d '' "$2" < <(readlink -z -- "$1"); }
present() { [[ -L $1 || -e $1 ]]; }
if [[ $1 != --remove ]]; then
    valid "$1" && [[ -f $1 && ! -L $1 ]] || die 'Invalid plugin store file.'
fi
if present "$link"; then
    target "$link" dest && [[ $dest == "$current" ]] ||
        die "Existing file or foreign link left intact: $link. Move it aside manually to switch to Nix."
    [[ -d $state && -O $state && $(stat -c %a -- "$state") == 700 ]] &&
        target "$current" old && valid "$old" || die "Unexpected module state, skipping: $state"
    if [[ $1 == --remove ]]; then
        unlink -- "$link"
        unlink -- "$current"
        rmdir -- "$state" || die "Other files left intact in $state"
    elif [[ $old != "$1" ]]; then
        # Only the private pointer changes, even if the old package has been collected.
        ln -sfnT -- "$1" "$current"
    fi
elif [[ $1 != --remove ]]; then
    mkdir -p -- "$plugins"
    mkdir -m 700 -- "$state" || die "Existing module state left intact: $state"
    ln -sT -- "$1" "$current"
    ln -sT -- "$current" "$link"
fi
