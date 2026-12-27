#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_DIR="$SCRIPT_DIR/.bin"
LOG_DIR="$SCRIPT_DIR/.logs"
PID_FILE="$SCRIPT_DIR/.pids"

cmd=$1

# Exports the KEY=VALUE lines of a file. Variables that are already set win.
load_env() {
  local line key value
  while IFS= read -r line || [ -n "$line" ]; do
    [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]%$'\r'}"
    if [[ "$value" =~ ^\"([^\"]*)\" ]] || [[ "$value" =~ ^\'([^\']*)\' ]]; then
      value="${BASH_REMATCH[1]}"
    else
      value="${value%%[[:space:]]#*}"                       # drop a trailing comment
      value="${value%"${value##*[![:space:]]}"}"            # and trailing spaces
    fi
    [ -n "${!key+set}" ] || export "$key=$value"
  done < "$1"
}

# "admin-auth-service" -> "ADMIN_AUTH_SERVICE"
env_name() {
  printf '%s' "$1" | tr 'a-z-' 'A-Z_'
}

case $cmd in
  start-all)
    echo "=== Starting Zippyra Microservices ==="
    # Local only: lets the web apps name the caller in X-User-* headers.
    # Services ignore it when ENVIRONMENT or APP_ENV names a deployment.
    export ALLOW_INSECURE_DEV_AUTH="${ALLOW_INSECURE_DEV_AUTH:-true}"
    mkdir -p "$BIN_DIR" "$LOG_DIR"
    cd "$SCRIPT_DIR"

    # Every service gets the same settings, so they sign and check logins with the
    # same JWT_SECRET. Ports come from .env, or from .env.example if missing there.
    [ -f .env ] && load_env .env
    load_env <(grep -E '^[A-Z_]+_SERVICE_PORT=' .env.example)
    for svc_path in "$SCRIPT_DIR"/services/*; do
      name=$(env_name "$(basename "$svc_path")")
      port_var="${name}_PORT"
      url_var="${name}_URL"
      [ -n "${!url_var:-}" ] || export "$url_var=http://localhost:${!port_var}"
    done
    > "$PID_FILE"

    for svc_path in "$SCRIPT_DIR"/services/*; do
      if [ -d "$svc_path" ]; then
        svc_name=$(basename "$svc_path")
        echo "--> Building & Starting $svc_name..."
        go build -o "$BIN_DIR/$svc_name" "$svc_path"/*.go 2>/dev/null || go build -o "$BIN_DIR/$svc_name" "$svc_path"
        port_var="$(env_name "$svc_name")_PORT"
        PORT="${!port_var}" "$BIN_DIR/$svc_name" > "$LOG_DIR/$svc_name.log" 2>&1 &
        pid=$!
        echo "$pid" >> "$PID_FILE"
        echo "    Started $svc_name (PID: $pid, port ${!port_var})"
      fi
    done
    echo "=== All 24 Microservices Running! Logs in backend/.logs/ ==="
    ;;

  stop-all)
    echo "=== Stopping Zippyra Microservices ==="
    if [ -f "$PID_FILE" ]; then
      while read -r pid; do
        if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
          kill "$pid" 2>/dev/null || true
          echo "Stopped PID $pid"
        fi
      done < "$PID_FILE"
      rm -f "$PID_FILE"
    fi
    echo "=== All Microservices Stopped ==="
    ;;

  status)
    echo "=== Zippyra Microservices Status ==="
    if [ -f "$PID_FILE" ]; then
      while read -r pid; do
        if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
          echo "PID $pid: RUNNING"
        else
          echo "PID $pid: STOPPED"
        fi
      done < "$PID_FILE"
    else
      echo "No services running."
    fi
    ;;

  *)
    echo "Usage: ./manage.sh [start-all|stop-all|status]"
    ;;
esac
