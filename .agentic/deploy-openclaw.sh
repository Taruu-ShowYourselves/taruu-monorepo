#!/usr/bin/env bash
# Deploy the PR-autopilot daemon onto the OpenClaw Hetzner VM (hermes-admin).
# Run from the monorepo root on the Mac:  bash .agentic/deploy-openclaw.sh
# Transfers session auth over ssh only; never prints secret values.
set -euo pipefail

VM=hermes-admin
REPO_DIR='~/taruu-monorepo'

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

say "1/7 CLIs on VM (claude + codex, node 24 native)"
ssh "$VM" 'npm i -g @anthropic-ai/claude-code @openai/codex >/dev/null 2>&1; which claude codex node'

say "2/7 Claude auth"
if [ -f "$HOME/.claude/.credentials.json" ]; then
  ssh "$VM" 'mkdir -p ~/.claude && chmod 700 ~/.claude'
  scp -q "$HOME/.claude/.credentials.json" "$VM:~/.claude/.credentials.json"
  ssh "$VM" 'chmod 600 ~/.claude/.credentials.json'
  echo "   copied ~/.claude/.credentials.json"
else
  echo "   macOS keeps Claude auth in Keychain — generating a headless token needs you:"
  echo "   run:  claude setup-token   then paste it once here (input hidden):"
  read -rs CLAUDE_TOKEN
  printf 'CLAUDE_CODE_OAUTH_TOKEN=%s\n' "$CLAUDE_TOKEN" | ssh "$VM" 'mkdir -p ~/.config/taruu-autopilot && cat >> ~/.config/taruu-autopilot/env && chmod 600 ~/.config/taruu-autopilot/env'
  unset CLAUDE_TOKEN
  echo "   token stored on VM env file"
fi

say "3/7 Codex auth"
if [ -f "$HOME/.codex/auth.json" ]; then
  ssh "$VM" 'mkdir -p ~/.codex && chmod 700 ~/.codex'
  scp -q "$HOME/.codex/auth.json" "$VM:~/.codex/auth.json"
  ssh "$VM" 'chmod 600 ~/.codex/auth.json'
  echo "   copied ~/.codex/auth.json"
else
  echo "   WARNING: ~/.codex/auth.json not found — run 'codex login' on the Mac first, then re-run this script."
fi

say "4/7 GitHub auth + git identity on VM"
gh auth token | ssh "$VM" 'gh auth login --hostname github.com --with-token && gh auth setup-git'
ssh "$VM" 'git config --global user.name "Sahar Barak" && git config --global user.email "sahar.h.barak@gmail.com"'

say "5/7 Resend key → VM env"
ssh "$VM" 'mkdir -p ~/.config/taruu-autopilot && touch ~/.config/taruu-autopilot/env && chmod 600 ~/.config/taruu-autopilot/env'
grep '^RESEND_API_KEY=' apps/web/.dev.vars | ssh "$VM" 'grep -q "^RESEND_API_KEY=" ~/.config/taruu-autopilot/env || cat >> ~/.config/taruu-autopilot/env'

say "6/7 Repo clone + smoke"
ssh "$VM" "[ -d $REPO_DIR/.git ] || gh repo clone Taruu-ShowYourselves/taruu-monorepo $REPO_DIR"
ssh "$VM" "cd $REPO_DIR && git checkout main && git pull --ff-only && node .agentic/runner/src/main.ts status && node .agentic/runner/src/main.ts board | head -5"

say "7/7 systemd user service (tick daemon, 10-minute cadence)"
ssh "$VM" 'mkdir -p ~/.config/systemd/user && cat > ~/.config/systemd/user/taruu-autopilot.service << UNIT
[Unit]
Description=Taruu PR autopilot (two-lane spec-gated delivery)
After=network-online.target

[Service]
WorkingDirectory=%h/taruu-monorepo
EnvironmentFile=%h/.config/taruu-autopilot/env
ExecStart=/usr/bin/node .agentic/runner/src/main.ts daemon 10
Restart=on-failure
RestartSec=60

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload && systemctl --user enable --now taruu-autopilot.service && systemctl --user status taruu-autopilot.service --no-pager | head -6'
ssh "$VM" 'sudo loginctl enable-linger "$USER" 2>/dev/null || loginctl enable-linger "$USER" 2>/dev/null || echo "NOTE: run manually if daemon should survive logout: sudo loginctl enable-linger $USER"'

say "done — autopilot daemon live on the VM. Logs: ssh hermes-admin journalctl --user -u taruu-autopilot -f"
