// server.js
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
const mysql = require('mysql2/promise');

// Importar sistema keep-alive
const { startKeepAlive } = require('./keep-alive');

const app = express();
const PORT = process.env.PORT || 10000;

// ===== CONFIGURACIÓN DE BASE DE DATOS =====
const dbConfig = {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

let pool;

// Crear pool de conexiones
async function createDatabasePool() {
  try {
    pool = mysql.createPool(dbConfig);
    const connection = await pool.getConnection();
    console.log('✅ Conectado a MySQL');
    connection.release();
    return pool;
  } catch (error) {
    console.error('❌ Error conectando a MySQL:', error.message);
    process.exit(1);
  }
}

// ===== TRUST PROXY (IMPORTANTE PARA RENDER) =====
app.set('trust proxy', 1);

// ===== MIDDLEWARE =====
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ===== CONFIGURACIÓN DE SESIÓN (CRÍTICO) =====
app.use(session({
  secret: process.env.SESSION_SECRET || 'tu_secreto_super_seguro',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000, // 24 horas
    secure: process.env.NODE_ENV === 'production', // HTTPS en producción
    httpOnly: true,
    sameSite: 'lax' // Importante para OAuth
  }
}));

app.use(passport.initialize());
app.use(passport.session());

// ===== CONFIGURACIÓN DE PASSPORT (DISCORD OAUTH) =====
passport.use(new DiscordStrategy({
  clientID: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  callbackURL: process.env.DISCORD_CALLBACK_URL,
  scope: ['identify', 'email']
}, async (accessToken, refreshToken, profile, done) => {
  try {
    console.log(`✅ Usuario autenticado: ${profile.username}#${profile.discriminator}`);
    return done(null, profile);
  } catch (error) {
    console.error('❌ Error en autenticación:', error);
    return done(error, null);
  }
}));

passport.serializeUser((user, done) => {
  done(null, user);
});

passport.deserializeUser((obj, done) => {
  done(null, obj);
});

// ===== MIDDLEWARE DE AUTENTICACIÓN =====
function isAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  console.log('❌ Usuario no autenticado, redirigiendo al login');
  res.redirect('/');
}

// ===== RUTA KEEP-ALIVE =====
app.get('/ping', (req, res) => {
  res.status(200).json({ 
    status: 'alive', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// ===== RUTAS DE AUTENTICACIÓN =====
app.get('/', (req, res) => {
  if (req.isAuthenticated()) {
    console.log('✅ Usuario ya autenticado, redirigiendo al panel');
    return res.redirect('/panel');
  }
  res.render('login');
});

app.get('/auth/discord', (req, res, next) => {
  console.log('🔐 Iniciando autenticación con Discord...');
  passport.authenticate('discord')(req, res, next);
});

app.get('/auth/discord/callback',
  passport.authenticate('discord', { 
    failureRedirect: '/',
    failureMessage: true
  }),
  (req, res) => {
    console.log('✅ Callback exitoso, redirigiendo al panel');
    console.log('Usuario en sesión:', req.user.username);
    res.redirect('/panel');
  }
);

app.get('/auth/logout', (req, res) => {
  const username = req.user ? req.user.username : 'Desconocido';
  req.logout((err) => {
    if (err) {
      console.error('❌ Error al cerrar sesión:', err);
    }
    console.log(`👋 Usuario ${username} ha cerrado sesión`);
    req.session.destroy((err) => {
      if (err) {
        console.error('❌ Error al destruir sesión:', err);
      }
      res.clearCookie('connect.sid');
      res.redirect('/');
    });
  });
});

// ===== RUTA DEL PANEL =====
app.get('/panel', isAuthenticated, async (req, res) => {
  try {
    const discordId = req.user.id;
    console.log(`📊 Cargando panel para: ${req.user.username} (${discordId})`);

    // Consultas a la base de datos
    const [dniResults] = await pool.query(
      'SELECT * FROM dnis WHERE discord_id = ?', 
      [discordId]
    );
    
    const [economiaResults] = await pool.query(
      'SELECT * FROM economia WHERE discord_id = ?', 
      [discordId]
    );
    
    const [multasResults] = await pool.query(
      'SELECT * FROM multas WHERE discord_id = ?', 
      [discordId]
    );
    
    const [antecedentesResults] = await pool.query(
      'SELECT * FROM antecedentes WHERE discord_id = ?', 
      [discordId]
    );
    
    const [inventarioResults] = await pool.query(
      'SELECT * FROM inventario WHERE discord_id = ?', 
      [discordId]
    );
    
    const [carnetResults] = await pool.query(
      'SELECT * FROM carnet_conducir WHERE discord_id = ?', 
      [discordId]
    );
    
    const [licenciaArmasResults] = await pool.query(
      'SELECT * FROM licencia_armas WHERE discord_id = ?', 
      [discordId]
    );

    const [warnsResults] = await pool.query(
      'SELECT * FROM warns WHERE discord_id = ? ORDER BY fecha DESC', 
      [discordId]
    );

    // Preparar datos para la vista
    const data = {
      dni: dniResults[0] || null,
      economia: economiaResults[0] || { efectivo: 0, banco: 0 },
      multas: multasResults || [],
      antecedentes: antecedentesResults || [],
      inventario: inventarioResults || [],
      carnet: carnetResults[0] || null,
      licenciaArmas: licenciaArmasResults[0] || null,
      warns: warnsResults || []
    };

    console.log(`✅ Panel cargado exitosamente para ${req.user.username}`);
    res.render('panel', { 
      user: req.user,
      data: data
    });

  } catch (error) {
    console.error('❌ Error en /panel:', error);
    res.status(500).send('Error al cargar el panel');
  }
});

// ===== MANEJO DE ERRORES 404 =====
app.use((req, res) => {
  res.status(404).send('Página no encontrada');
});

// ===== INICIAR SERVIDOR =====
async function startServer() {
  try {
    // Conectar a la base de datos
    await createDatabasePool();

    // Iniciar servidor web
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
      console.log(`🌐 URL: ${process.env.DISCORD_CALLBACK_URL.replace('/auth/discord/callback', '')}`);
      console.log(`🔐 Discord OAuth configurado`);
      
      // Iniciar sistema keep-alive
      if (process.env.NODE_ENV === 'production') {
        console.log('🔥 Iniciando sistema Keep-Alive...');
        startKeepAlive();
      } else {
        console.log('⚠️ Keep-Alive desactivado en desarrollo');
      }
    });

  } catch (error) {
    console.error('❌ Error al iniciar servidor:', error);
    process.exit(1);
  }
}

// Iniciar aplicación
startServer();