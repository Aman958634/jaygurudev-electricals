import dotenv from 'dotenv';
import pool from '../../config/db.js';
dotenv.config();

const sql = [
  `CREATE TABLE IF NOT EXISTS ai_chatbot_settings (id TINYINT PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0, display_name VARCHAR(120) NOT NULL DEFAULT 'Jay Gurudev AI Assistant', default_language VARCHAR(12) NOT NULL DEFAULT 'en', provider VARCHAR(20) NOT NULL DEFAULT 'gemini', model VARCHAR(120) NULL, daily_limit INT NOT NULL DEFAULT 200, monthly_limit INT NOT NULL DEFAULT 3000, max_output_tokens INT NOT NULL DEFAULT 600, retention_days INT NOT NULL DEFAULT 90, fallback_message TEXT NULL, business_instructions TEXT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS ai_chat_sessions (id CHAR(36) PRIMARY KEY, access_token CHAR(64) NOT NULL UNIQUE, language VARCHAR(12) NOT NULL DEFAULT 'en', ip_hash CHAR(64) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX idx_chat_sessions_updated (updated_at))`,
  `CREATE TABLE IF NOT EXISTS ai_chat_messages (id BIGINT AUTO_INCREMENT PRIMARY KEY, session_id CHAR(36) NOT NULL, role ENUM('user','assistant','system') NOT NULL, content TEXT NOT NULL, products_json JSON NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_chat_messages_session (session_id, id), CONSTRAINT fk_chat_message_session FOREIGN KEY (session_id) REFERENCES ai_chat_sessions(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS ai_chat_faqs (id INT AUTO_INCREMENT PRIMARY KEY, question TEXT NOT NULL, answer TEXT NOT NULL, language VARCHAR(12) NOT NULL DEFAULT 'en', is_active TINYINT(1) NOT NULL DEFAULT 1, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX idx_chat_faq_active (is_active, language))`,
  `CREATE TABLE IF NOT EXISTS ai_chat_usage (id BIGINT AUTO_INCREMENT PRIMARY KEY, session_id CHAR(36) NULL, provider VARCHAR(20) NOT NULL, model VARCHAR(120) NULL, request_type VARCHAR(30) NOT NULL, input_tokens INT NULL, output_tokens INT NULL, status VARCHAR(30) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_chat_usage_created (created_at), CONSTRAINT fk_chat_usage_session FOREIGN KEY (session_id) REFERENCES ai_chat_sessions(id) ON DELETE SET NULL)`,
  `INSERT IGNORE INTO ai_chatbot_settings (id) VALUES (1)`,
];
try { for (const statement of sql) await pool.query(statement); console.log('AI chatbot migration complete.'); } finally { await pool.end(); }
