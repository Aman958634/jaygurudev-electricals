# AI Chatbot production deployment

Run these commands only after a verified backup and explicit deployment approval. They use the existing production database and do not import the local XAMPP dump.

```bash
cd /var/www/jaygurudev-electricals
git fetch origin
git status --short
git pull --ff-only origin main

cd Backend
cp .env .env.pre-chatbot-backup
npm ci
node database/migrations/20261211_add_ai_chatbot.js

cd ../frontend
npm ci
npm test
npm run build

cd ../Backend
pm2 restart jaygurudev-backend --update-env
pm2 status jaygurudev-backend
curl -fsS http://127.0.0.1:5000/api/health
sudo nginx -t && sudo systemctl reload nginx
```

Before the migration, take a production MySQL logical backup using the existing production credentials. Preserve `GEMINI_API_KEY`, production DB settings and all current secrets in `.env`; do not copy local `.env` or local database files to the server.

Afterward, use the public site to verify a real product search, a product card, enquiry action, chatbot administrator controls and the frontend build output. If migration or smoke tests fail, restore the Git revision, restore the database backup only if the migration caused a verified issue, and restart PM2.
