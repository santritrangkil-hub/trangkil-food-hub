const { neon } = require('@neondatabase/serverless');

// One connection helper for every API route. DATABASE_URL is set in Vercel.
const sql = neon(process.env.DATABASE_URL);

module.exports = { sql };
