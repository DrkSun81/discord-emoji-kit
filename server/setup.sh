#!/bin/bash
# EmojiKit Server Quick Setup Script
# Run this on a fresh Ubuntu/Debian VPS

set -e

echo ""
echo "🎭 EmojiKit Server Setup"
echo "========================"
echo ""

# Check for Docker
if ! command -v docker &> /dev/null; then
    echo "Installing Docker..."
    curl -fsSL https://get.docker.com | sh
    systemctl enable docker
    systemctl start docker
fi

if ! docker compose version &> /dev/null; then
    echo "Installing Docker Compose plugin..."
    apt-get install -y docker-compose-plugin
fi

# Generate API key
API_KEY=$(openssl rand -hex 32)

echo "Let's configure your emoji server."
echo ""

read -p "Your server's public URL (e.g. https://emojis.yourdomain.com): " BASE_URL
read -p "Pack name (e.g. 'My Emoji Pack'): " PACK_NAME
read -p "Your name/handle: " PACK_AUTHOR

# Write .env
cat > .env << EOF
BASE_URL=${BASE_URL}
API_KEY=${API_KEY}
PACK_NAME=${PACK_NAME}
PACK_AUTHOR=${PACK_AUTHOR}
PACK_DESCRIPTION=
MAX_UPLOAD_SIZE_MB=2
ALLOWED_EXTENSIONS=png,gif,jpg,jpeg,webp
EOF

echo ""
echo "✅ Configuration saved."
echo ""
echo "Your API key (save this — you'll need it in the plugin):"
echo ""
echo "  ${API_KEY}"
echo ""
echo "Starting server..."
docker compose up -d --build

echo ""
echo "✅ Server started."
echo ""
echo "Test it: curl ${BASE_URL}/manifest.json"
echo ""
echo "Share your manifest URL with others:"
echo "  ${BASE_URL}/manifest.json"
echo ""
echo "Open EmojiKit settings in Discord and connect with:"
echo "  Server URL: ${BASE_URL}"
echo "  API Key:    ${API_KEY}"
echo ""
