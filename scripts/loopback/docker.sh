#!/bin/sh
# Supabase CLI 3.6 issues docker create -p HOST:CONTAINER.
set -eu
if [ "${1:-}" = create ]; then
  previous=''
  for arg do
    shift
    if [ "$previous" = -p ]; then
      case "$arg" in
        127.0.0.1:*) ;;
        *:*:*) exit 1 ;;
        *) arg="127.0.0.1:$arg" ;;
      esac
    fi
    set -- "$@" "$arg"
    previous=$arg
  done
fi
exec "$DINEVO_DOCKER" "$@"
