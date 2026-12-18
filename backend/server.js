// backend/server.js
require('dotenv').config();

const http = require('http');
const app = require('./app');
const db = require('./models');

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';

// Wrap Express in an HTTP server so Socket.IO can share the port
const httpServer = http.createServer(app);

// ============================================================================
// SOCKET.IO (optional — safe if socket.js is missing)
// ============================================================================
try {
  const { initSocket } = require('./socket');
  initSocket(httpServer);
  console.log('✅ Socket.IO attached');
} catch (err) {
  console.warn('⚠️ Socket.IO not loaded:', err.message);
}

// ============================================================================
// START SERVER AFTER DB CONNECTION
// ============================================================================
(async () => {
  try {
    await db.sequelize.authenticate();
    console.log('✅ Database connected');

    httpServer.listen(PORT, HOST, () => {
      console.log(`✅ Server running on http://${HOST}:${PORT}`);
      console.log(`   Web:       http://localhost:${PORT}`);
      console.log(`   Emulator:  http://10.0.2.2:${PORT}`);
      console.log(`   API base:  http://localhost:${PORT}/api`);
      console.log(`   Health:    http://localhost:${PORT}/api/health`);
    });
  } catch (err) {
    console.error('❌ Database connection failed:', err.message);
    process.exit(1);
  }
})();