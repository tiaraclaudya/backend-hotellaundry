// Entry point.
// - Di Vercel: app Express ini diekspor dan dijalankan sebagai function.
// - Lokal (`npm run dev` / `npm start`): server di-listen manual di bawah.
const app = require('./app');

if (require.main === module) {
    const port = process.env.PORT || 3000;
    app.listen(port, '0.0.0.0', () => console.log(`API berjalan di port ${port}`));
}

module.exports = app;