# Private production chatbot release checklist

The public chatbot must remain disabled (`ai_chatbot_settings.enabled = 0`) until this checklist passes. Do not copy the local XAMPP database or `.env` to production.

## Before deployment

```bash
ssh <deploy-user>@<vps-host>
cd /var/www/jaygurudev-electricals
mysqldump --single-transaction --routines --events --triggers -u "$DB_USER" -p "$DB_NAME" > /var/backups/jaygurudev-before-chatbot-$(date +%F-%H%M%S).sql
tar -C /var/www -czf /var/backups/jaygurudev-app-before-chatbot-$(date +%F-%H%M%S).tgz jaygurudev-electricals
cp Backend/.env /var/backups/jaygurudev-backend.env.before-chatbot
git fetch origin
git status --short
git pull --ff-only origin main
```

Preserve the production `Backend/.env`; add `GEMINI_API_KEY` only on the VPS, never in Git. Confirm `DB_HOST`, `DB_PORT`, `DB_NAME`, and credentials point to the existing production MySQL 8 database.

Set `AI_MODEL=gemini-3.5-flash-lite` in the production `Backend/.env` after confirming the existing Gemini key is present. Do not echo either value in a terminal, PM2 log, build output, or Git diff.

## Install, migrate, and build

```bash
cd /var/www/jaygurudev-electricals/Backend
npm ci
node database/migrations/20261211_add_ai_chatbot.js
# Keep the public widget off even if a prior settings row already existed.
mysql -u "$DB_USER" -p "$DB_NAME" -e "UPDATE ai_chatbot_settings SET enabled = 0 WHERE id = 1"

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

## Private test protocol

Keep `ai_chatbot_settings.enabled = 0`. Do **not** temporarily enable the public widget for testing.

Log in through the existing Admin Panel as a `super_admin` and use the authenticated backend-only preview endpoint:

```text
POST /api/chatbot/admin/preview/message
Authorization: Bearer <existing-admin-JWT>
Content-Type: application/json

{"message":"Show me GreatWhite switches.","language":"en"}
```

The route rejects anonymous users and non-`super_admin` accounts, does not create a customer chat session, does not retain preview text, and records only aggregate provider usage. It uses the real production MySQL catalogue and Gemini provider. Verify ten sequential real requests, English/Hindi/Gujarati/Roman Gujarati, GreatWhite switches, an exact SKU, Polycab wire, LED lights, fans, MCBs, returned product cards/images/specifications, View Details, enquiry, WhatsApp, usage limits and mobile/desktop layouts. Check PM2 and Nginx logs for errors. Enable the public setting only after every critical check is signed off.

## Rollback

```bash
cd /var/www/jaygurudev-electricals
git reset --hard <previous-approved-commit>
cd Backend && npm ci && pm2 restart jaygurudev-backend --update-env
```

Restore the production SQL backup only if a verified migration issue affected data. Otherwise preserve existing production catalogue data and roll back code only.
