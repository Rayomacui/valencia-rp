// keep-alive.js
// Sistema para mantener el servidor activo 24/7

const https = require('https');

// URL de tu servidor en Render
const SERVER_URL = 'https://valencia-rp.onrender.com';

// Intervalo de ping: cada 14 minutos (antes de que hibernen a los 15 min)
const PING_INTERVAL = 14 * 60 * 1000; // 14 minutos en milisegundos

/**
 * Hace ping al servidor para mantenerlo activo
 */
function pingServer() {
  const url = `${SERVER_URL}/ping`;
  
  https.get(url, (res) => {
    let data = '';
    
    res.on('data', (chunk) => {
      data += chunk;
    });
    
    res.on('end', () => {
      const timestamp = new Date().toLocaleString('es-ES', { 
        timeZone: 'Europe/Madrid' 
      });
      console.log(`✅ [${timestamp}] Ping exitoso: ${res.statusCode}`);
    });
  }).on('error', (err) => {
    const timestamp = new Date().toLocaleString('es-ES', { 
      timeZone: 'Europe/Madrid' 
    });
    console.error(`❌ [${timestamp}] Error en ping:`, err.message);
  });
}

/**
 * Inicia el sistema de keep-alive
 */
function startKeepAlive() {
  console.log('🚀 Sistema Keep-Alive iniciado');
  console.log(`📡 Haciendo ping cada 14 minutos a: ${SERVER_URL}`);
  console.log('⏰ Próximo ping en 14 minutos...\n');
  
  // Primer ping inmediato
  pingServer();
  
  // Pings periódicos cada 14 minutos
  setInterval(pingServer, PING_INTERVAL);
}

module.exports = { startKeepAlive };