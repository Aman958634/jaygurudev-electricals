# SerpApi Google Rating and Review Count synchronization

The backend uses SerpApi's documented [Google Maps API](https://serpapi.com/google-maps-api), never the browser. It first searches the exact Palanpur business name and address, persists the verified Google Maps `place_id`, then requests the stable listing by that identifier.

## Backend configuration

```ini
SERPAPI_API_KEY=<server-only-key>
GOOGLE_REVIEWS_SYNC_ENABLED=false
GOOGLE_REVIEWS_SYNC_INTERVAL_MINUTES=240
```

Enable the Google Maps engine and keep the API key only in `Backend/.env`. The key is never returned by an API, logged, stored in MySQL, or included in Vite output.

## Safety and quota rules

- Automatic refresh is at least every four hours, therefore at most six scheduled requests per day.
- Every SerpApi HTTP request, including discovery and retry attempts, obtains a transactionally locked persistent monthly budget token before requesting the provider.
- The hard safety budget is 220 requests per UTC month, below the 250-search free-plan allowance.
- The first verified discovery response is reused as the initial rating/count response; later runs use the saved stable `place_id`.
- A candidate is accepted only when its normalized business name identifies Jay Gurudev Electricals and its address contains Palanpur.
- API/network/quota/missing-field failures preserve the last successful aggregate rating and count.

The integration stores only aggregate rating, aggregate review count, stable identifier, Google Maps URI, synchronization timestamps, and provider usage metadata. It never requests or stores individual review text, authors, or photos. Check SerpApi pricing, usage limits, and terms before enabling production synchronization.

## Hostinger VPS / Ubuntu 24.04 release steps

No database migration is needed: the feature uses the existing `site_settings`
key/value table. Take a backup and verify that table before deploying:

```bash
sudo mysqldump --single-transaction -u "$DB_USER" -p "$DB_NAME" site_settings > "/var/backups/jaygurudev-site-settings-$(date +%F-%H%M%S).sql"
mysql -u "$DB_USER" -p "$DB_NAME" -e "SHOW INDEX FROM site_settings;"
```

After the normal reviewed-code release (do not copy a local `.env`), configure
the server-only variables in `/var/www/jaygurudev/Backend/.env`:

```ini
SERPAPI_API_KEY=replace-with-the-server-secret
GOOGLE_REVIEWS_SYNC_ENABLED=true
GOOGLE_REVIEWS_SYNC_INTERVAL_MINUTES=240
```

Then build and restart using the existing PM2 application. Keep the backend
behind the existing loopback Nginx upstream; no Nginx location or public API
key configuration is required.

```bash
cd /var/www/jaygurudev/Backend
npm ci --omit=dev
npm run lint
pm2 restart jaygurudev-api --update-env
pm2 status jaygurudev-api
curl --fail http://127.0.0.1:5000/api/health

cd /var/www/jaygurudev/frontend
npm ci
npm run build
# Copy to the existing Nginx static-site root (verify it first with `sudo nginx -T`).
# Example only when that root is /var/www/jaygurudev/public:
# sudo rsync -a --delete dist/ /var/www/jaygurudev/public/
sudo nginx -t && sudo systemctl reload nginx
```

Finally sign into the existing admin panel and use **Test Connection** once.
It is a counted SerpApi request; confirm the exact listing and then use **Sync
Now** only when an immediate, separately budgeted refresh is required.
