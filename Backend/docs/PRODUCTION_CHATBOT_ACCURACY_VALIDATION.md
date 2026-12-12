# AI Chatbot production accuracy validation

Run this checklist only from the authenticated super-admin private preview. Keep the public chatbot disabled until every required check passes. This procedure uses the production catalogue read-only; it must not import local data or change catalogue records.

## Before testing

- Confirm the production database backup and application backup are available.
- Confirm the private preview endpoint rejects anonymous and non-super-admin requests.
- Confirm the public chatbot setting is disabled.
- Confirm Gemini usage limits have capacity for the test run.

## Ten consecutive private-preview requests

Record the returned product IDs, source mode, image visibility, and any error for each request.

1. `Show me GreatWhite switches.` — cards contain switches only; sockets do not appear unless requested.
2. Search an actual GreatWhite switch SKU from the production catalogue — exact SKU/model is first.
3. `Show me Polycab wires.` — only matching wire/cable products are shown.
4. `Show me LED lights.` — lighting cards do not include LED or Smart TVs.
5. `Show me LED TV.` — television cards do not include lighting products.
6. `Show me ceiling fans.` — verify genuine image when one exists; placeholder only when no usable product image exists.
7. `Show me MCB products.` — verify MCB/circuit-breaker records.
8. `Show me distribution boards.` — verify DB records, not MCBs unless explicitly requested.
9. `મારે ઘર માટે LED લાઇટ જોઈએ છે.` — Gujarati response and relevant lighting products.
10. `Mare dealer quotation joie chhe.` — Roman Gujarati response; no enquiry is automatically submitted.

Repeat one follow-up such as “show the 16A option” after a relevant first result to verify that the active product family remains in context.

## Product-card checks

For each returned card, verify against the production record:

- image resolves through the existing uploads/media URL and belongs to that product;
- name, brand, SKU/model and specifications match the record;
- availability is distinct from price (`Confirm availability` when stock is unknown, `Price on request` only when price is absent);
- View Product, Add to Enquiry and WhatsApp use the established public flows only after customer confirmation;
- private preview never sends WhatsApp or creates an enquiry.

## UX and safety checks

- Check desktop and mobile layouts, panel-only message scrolling, quick actions, clear/retry states, and customer language.
- Confirm responses do not show raw Markdown symbols or HTML and do not invent unavailable product facts.
- Check Gemini-failure fallback, no-match wording, usage-limit feedback, and customer-friendly service errors.
- Review PM2/Nginx/backend logs for errors without exposing API keys or customer content.

Enable the public chatbot only after the completed checklist is approved. Public frontend build permissions must remain separate from backup permissions to avoid Nginx 403 regressions.
