export default function errorHandler(err, req, res, next) {
  console.error(err);

  let statusCode = err.statusCode || (err.name === 'MulterError' ? 400 : (err.message === 'Origin is not allowed by CORS.' ? 403 : 500));
  let message = err.message || 'Internal Server Error';
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') message = 'Uploaded file exceeds the allowed size.';
    else if (err.code === 'LIMIT_FILE_COUNT') message = 'Too many files were uploaded.';
    else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      const field = typeof err.field === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(err.field) ? err.field : 'unknown';
      message = `Unexpected upload field: ${field}.`;
    } else message = 'The upload could not be processed.';
  }
  // Database transport failures are infrastructure errors, never customer-facing text.
  if (['ECONNRESET', 'ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST'].includes(err.code) || /\bECONN(?:RESET|REFUSED)\b/i.test(String(err.message || ''))) {
    statusCode = 503;
    const requestedLanguage = req.body?.language;
    const requestText = String(req.body?.message || '');
    if (requestedLanguage === 'gu' || /[\u0A80-\u0AFF]/u.test(requestText)) {
      message = 'હાલમાં પ્રોડક્ટની માહિતી ઉપલબ્ધ નથી. કૃપા કરીને ફરી પ્રયાસ કરો.';
    } else if (requestedLanguage === 'hi' || /[\u0900-\u097F]/u.test(requestText)) {
      message = 'अभी प्रोडक्ट की जानकारी लोड नहीं हो पा रही है। कृपया दोबारा कोशिश करें।';
    } else {
      message = 'Product information is temporarily unavailable. Please try again in a moment.';
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
}
