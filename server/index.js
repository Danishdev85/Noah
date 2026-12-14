/* Noah backend entry point for long-running hosts (Railway, local dev).
   The Express app lives in app.js so Vercel serverless can reuse it too. */
const app = require('./app.js');
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Noah backend listening on port ${PORT}`));
