#!/usr/bin/env bash
# Run in the disposable nixos/nix test container, with the repository mounted read-only.
set -euo pipefail
cd "$(dirname "$0")/../../.."
for file in flake.nix nix/module.nix nix/star.nix; do
    nix-instantiate --parse "$file" >/dev/null
done
work=$(mktemp -d)
export HOME="$work/home without Steam"
export XDG_DATA_HOME="$work/custom data"
export XDG_CONFIG_HOME="$work/custom config"
name=by.dzedahey.steam-be.star
mkdir -p "$HOME" "$XDG_CONFIG_HOME/millennium"
config=$XDG_CONFIG_HOME/millennium/config.json
dir=$XDG_DATA_HOME/millennium
link=$dir/plugins/$name
state=$dir/.steam-pa-belarusku-nix
printf '%s\n' '{"enabledPlugins":["other-b","other-a"],"preserve":true}' > "$config"
before=$(sha256sum "$config")
# Real store paths, inert payloads. Do not use a network or build Steam.
printf 'first' > "$work/$name"
first=$(nix-store --add "$work/$name")
printf 'next' > "$work/$name"
next=$(nix-store --add "$work/$name")
manage() { bash nix/manage.sh "$1"; }
reject() { if manage "$1" 2>"$work/result"; then echo "expected refusal: $1"; exit 1; fi; }
reject "$work/$name"
manage "$first"
[[ -L $link && $(realpath "$link") == "$first" ]]
id=$(stat -c %i "$link")
printf 'other' > "$dir/plugins/other.star"
manage "$first"
manage "$next"
[[ $(stat -c %i "$link") == "$id" && $(realpath "$link") == "$next" ]]
manage --remove
manage --remove
[[ ! -L $link && ! -e $state && $(cat "$dir/plugins/other.star") == other ]]
echo 'OK install, restart, upgrade in place, remove, repeat remove'
printf 'manual' > "$link"
reject "$next"
reject --remove
[[ $(cat "$link") == manual ]]
unlink "$link"
for dest in "$first" "$work/nonexistent" "$state/current"$'\n'; do
    ln -sT "$dest" "$link"
    reject "$next"
    reject --remove
    [[ -L $link && $(readlink "$link"; printf .) == "$dest"$'\n.' ]]
    unlink "$link"
done
mkdir -- "$link"
reject "$first"
rmdir "$link"
ln -s "$work" "$state"
reject "$first"
[[ ! -e $work/current && ! -L $work/current ]]
unlink "$state"
manage "$next"
unlink "$state/current"
printf 'unrelated' > "$state/current"
reject "$first"
reject --remove
[[ $(cat "$state/current") == unrelated && -L $link ]]
[[ $(sha256sum "$config") == "$before" ]]
echo 'OK manual file, external and dangling links, directories, state conflict and plugin settings'
unset XDG_DATA_HOME
manage "$first"
[[ $(realpath "$HOME/.local/share/millennium/plugins/$name") == "$first" ]]
manage --remove
echo 'OK default and custom paths'
