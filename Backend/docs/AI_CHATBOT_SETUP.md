# AI Chatbot setup

Run `node database/migrations/20261211_add_ai_chatbot.js` once per environment. Configure keys only in `Backend/.env` using `.env.example.chatbot`; never use Vite variables. Enable the chatbot in Admin → AI Chatbot after selecting a provider/model and limits. Without a configured provider the widget uses its clearly identified deterministic catalogue fallback.

The migration is additive and creates only `ai_chat_*` tables. Roll back by disabling the chatbot; do not drop sessions or usage records without an approved retention review. Before production, set HTTPS origins, review quotas, test provider connectivity explicitly, then deploy through the normal approved process.
