import dotenv from 'dotenv';
import pool from '../config/db.js';
import { normalizeIndianWhatsAppNumber, whatsappUrl } from '../utils/whatsapp.js';

dotenv.config();

const officialNumber = normalizeIndianWhatsAppNumber(process.env.OFFICIAL_WHATSAPP_NUMBER || '917359119591');
const officialUrl = whatsappUrl(officialNumber);

if (officialNumber !== '917359119591') {
  throw new Error('OFFICIAL_WHATSAPP_NUMBER must resolve to the approved official WhatsApp number.');
}

async function main() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT INTO site_settings (key_name, key_value, description) VALUES
        ('phoneDigits', ?, 'Official WhatsApp number in international digits'),
        ('socialWhatsApp', ?, 'Official WhatsApp URL')
       ON DUPLICATE KEY UPDATE key_value = VALUES(key_value), description = VALUES(description)`,
      [officialNumber, officialUrl],
    );
    await connection.commit();
    console.log(`Updated only phoneDigits and socialWhatsApp to ${officialNumber}.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`WhatsApp settings update failed: ${error.message}`);
  process.exitCode = 1;
});
