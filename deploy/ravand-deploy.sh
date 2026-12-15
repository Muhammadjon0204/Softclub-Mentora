#!/usr/bin/env bash
set -euo pipefail

# The SSH key can only invoke this script. Accept a registry user and an immutable commit tag.
if [[ ${SSH_ORIGINAL_COMMAND:-} =~ ^ravand-deploy\ ([0-9a-f]{40})\ ([A-Za-z0-9_-]+)$ ]]; then
  release=${BASH_REMATCH[1]}
  registry_user=${BASH_REMATCH[2]}
else
  echo "Expected ravand-deploy <commit SHA> <registry user>" >&2
  exit 2
fi
IFS= read -r registry_token
[[ -n $registry_token ]]

root=/var/www/academy-projects/mentora
state=/var/lib/ravand-deploy
registry=ghcr.io/muhammadjon0204
mkdir -p "$state"
exec 9>"$state/deploy.lock"
flock 9

release_dir=$(mktemp -d "$state/$release.XXXXXX")
docker_config=$(mktemp -d)
trap 'rm -rf -- "$docker_config"' EXIT
docker=(docker --config "$docker_config")
printf '%s\n' "$registry_token" | "${docker[@]}" login ghcr.io --username "$registry_user" --password-stdin
unset registry_token

write_api_override() {
  printf 'services:\n  mentora-api:\n    image: %s\n  mentora-worker:\n    image: %s\n  mentora-migrator:\n    image: %s\n' "$1" "$2" "$1"
}

write_web_override() {
  printf 'services:\n  mentora_web:\n    image: %s\n' "$1"
}

api_image="$registry/mentora-api:$release"
web_image="$registry/mentora-web:$release"
write_api_override "$api_image" "$api_image" > "$release_dir/api.yml"
write_web_override "$web_image" > "$release_dir/web.yml"

previous_api=$("${docker[@]}" inspect -f '{{.Config.Image}}' mentora-api)
previous_worker=$("${docker[@]}" inspect -f '{{.Config.Image}}' mentora-worker)
previous_web=$("${docker[@]}" inspect -f '{{.Config.Image}}' mentora-web)
write_api_override "$previous_api" "$previous_worker" > "$release_dir/previous-api.yml"
write_web_override "$previous_web" > "$release_dir/previous-web.yml"

api=("${docker[@]}" compose --project-directory "$root/api-service" --env-file "$root/api-service/.env.api" -f "$root/api-service/docker-compose.yml")
web=("${docker[@]}" compose --project-directory "$root/web-service" --env-file "$root/web-service/.env.web" -f "$root/web-service/docker-compose.yml")
"${docker[@]}" pull "$api_image"
"${docker[@]}" pull "$web_image"

# The database and object-storage services stay on their current images and volumes.
"${api[@]}" -f "$release_dir/api.yml" run --rm --no-deps --pull never mentora-migrator

if "${api[@]}" -f "$release_dir/api.yml" up -d --no-deps --no-build --pull never --wait --wait-timeout 180 mentora-api mentora-worker &&
   "${web[@]}" -f "$release_dir/web.yml" up -d --no-deps --no-build --pull never --wait --wait-timeout 90 mentora_web &&
   curl --fail --silent --show-error --retry 5 --retry-connrefused --max-time 5 --output /dev/null http://127.0.0.1:8092/; then
  printf '%s\n' "$release" > "$release_dir/sha"
  ln -sfn "$release_dir" "$state/current"
  echo "Deployed $release"
else
  echo "Rollout failed. Restoring previous application images." >&2
  "${api[@]}" -f "$release_dir/previous-api.yml" up -d --no-deps --no-build --pull never --wait --wait-timeout 180 mentora-api mentora-worker || echo "API rollback failed" >&2
  "${web[@]}" -f "$release_dir/previous-web.yml" up -d --no-deps --no-build --pull never --wait --wait-timeout 90 mentora_web || echo "Web rollback failed" >&2
  exit 1
fi
