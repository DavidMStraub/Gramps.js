FROM mcr.microsoft.com/devcontainers/javascript-node:22

# Mount points for the persistent AI-agent config volumes (see devcontainer.json).
# Creating them here, owned by node, makes Docker initialise the empty named
# volumes with node ownership instead of root.
RUN mkdir -p /home/node/.claude /home/node/.codex \
    && chown -R node:node /home/node/.claude /home/node/.codex
