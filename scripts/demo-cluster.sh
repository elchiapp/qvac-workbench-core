#!/usr/bin/env bash
set -euo pipefail

SESSION="qvac-demo"
STORAGE="/tmp/qvac-demo-$$"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

cd "$PROJECT_DIR"

echo "Building worker..."
bun run build:worker

tmux kill-session -t "$SESSION" 2>/dev/null || true
mkdir -p "$STORAGE"

echo "Starting tmux session..."
tmux new-session -d -s "$SESSION" -x 200 -y 50

# ── Pane 0: Node 1 (bootstrap) ──────────────────────────────────
tmux send-keys -t "$SESSION:0.0" "cd $PROJECT_DIR && bun src/tui/index.ts --storage $STORAGE/node-1" Enter

echo "Waiting for node 1 to start..."
sleep 6

BOOTSTRAP_KEY=""
for i in $(seq 1 10); do
  BOOTSTRAP_KEY=$(tmux capture-pane -p -t "$SESSION:0.0" | grep "Bootstrap:" | head -1 | awk '{print $2}')
  if [ -n "$BOOTSTRAP_KEY" ]; then
    break
  fi
  sleep 2
done

if [ -z "$BOOTSTRAP_KEY" ]; then
  echo "ERROR: Failed to capture bootstrap key from node 1"
  tmux kill-session -t "$SESSION"
  exit 1
fi

echo "Bootstrap key: ${BOOTSTRAP_KEY:0:16}..."

# ── Pane 1: Node 2 ──────────────────────────────────────────────
tmux split-window -h -t "$SESSION"
tmux send-keys -t "$SESSION:0.1" "cd $PROJECT_DIR && bun src/tui/index.ts --storage $STORAGE/node-2 --bootstrap $BOOTSTRAP_KEY" Enter

# ── Pane 2: Node 3 ──────────────────────────────────────────────
tmux split-window -v -t "$SESSION:0.1"
tmux send-keys -t "$SESSION:0.2" "cd $PROJECT_DIR && bun src/tui/index.ts --storage $STORAGE/node-3 --bootstrap $BOOTSTRAP_KEY" Enter

echo "Waiting for nodes 2 and 3 to connect..."
sleep 8

# ── Capture writer keys ─────────────────────────────────────────
WRITER_2=""
WRITER_3=""
for i in $(seq 1 10); do
  [ -z "$WRITER_2" ] && WRITER_2=$(tmux capture-pane -p -t "$SESSION:0.1" | grep "Writer:" | head -1 | awk '{print $2}')
  [ -z "$WRITER_3" ] && WRITER_3=$(tmux capture-pane -p -t "$SESSION:0.2" | grep "Writer:" | head -1 | awk '{print $2}')
  if [ -n "$WRITER_2" ] && [ -n "$WRITER_3" ]; then
    break
  fi
  sleep 2
done

# ── Invite writers on node 1 ────────────────────────────────────
if [ -n "$WRITER_2" ]; then
  echo "Inviting node 2: ${WRITER_2:0:16}..."
  tmux send-keys -t "$SESSION:0.0" "invite $WRITER_2" Enter
  sleep 1
fi

if [ -n "$WRITER_3" ]; then
  echo "Inviting node 3: ${WRITER_3:0:16}..."
  tmux send-keys -t "$SESSION:0.0" "invite $WRITER_3" Enter
  sleep 1
fi

if [ -z "$WRITER_2" ] || [ -z "$WRITER_3" ]; then
  echo "WARNING: Could not capture all writer keys. You may need to invite manually."
fi

sleep 2

# ── Layout and attach ───────────────────────────────────────────
tmux select-layout -t "$SESSION" tiled
tmux select-pane -t "$SESSION:0.0"

echo ""
echo "╔══════════════════════════════════════════════════════════╗"
echo "║  3-node cluster ready!                                  ║"
echo "║                                                         ║"
echo "║  Try in any pane:                                       ║"
echo "║    set mykey hello world                                ║"
echo "║    get mykey              (on any other node)           ║"
echo "║    status                 (see peers)                   ║"
echo "║                                                         ║"
echo "║  Ctrl-b + arrow keys to switch panes                   ║"
echo "║  Ctrl-b d to detach, 'tmux kill-session -t qvac-demo'  ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""

tmux attach -t "$SESSION"
