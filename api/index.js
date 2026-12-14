// Vercel Hobby serverless entry point: reuses the same Express app as Railway.
// vercel.json rewrites /api/* to this function. No code change in the app itself.
const app = require('../server/app.js');
module.exports = app;
