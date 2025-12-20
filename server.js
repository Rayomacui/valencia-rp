require('dotenv').config();
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración de Base de Datos
const dbConfig = {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
};

let pool;

async function createDatabasePool() {
  try {
    pool = mysql.createPool(dbConfig);
    const connection = await pool.getConnection();
    console.log('✅ Conectado a MySQL');
    connection.release();
  } catch (error) {
    console.error('❌ Error conectando a MySQL:', error);
    process.exit(1);
  }
}

// Middleware
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

app.use(passport.initialize());
app.use(passport.session());

// Passport Discord
passport.use(new DiscordStrategy({
  clientID: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  callbackURL: process.env.DISCORD_CALLBACK_URL,
  scope: ['identify', 'email']
}, (accessToken, refreshToken, profile, done) => {
  return done(null, profile);
}));

passport.serializeUser((user, done) => {
  done(null, user);
});

passport.deserializeUser((obj, done) => {
  done(null, obj);
});

// Middleware de autenticación
function isAuthenticated(req, res, next) {
  if (req.isAuthenticated()) return next();
  res.redirect('/');
}

// Rutas
app.get('/', (req, res) => {
  if (req.isAuthenticated()) return res.redirect('/panel');
  res.render('login');
});

app.get('/auth/discord', passport.authenticate('discord'));

app.get('/auth/discord/callback',
  passport.authenticate('discord', { failureRedirect: '/' }),
  (req, res) => res.redirect('/panel')
);

app.get('/auth/logout', (req, res) => {
  req.logout(() => res.redirect('/'));
});

app.get('/panel', isAuthenticated, async (req, res) => {
  try {
    const discordId = req.user.id;

    const [dniResults] = await pool.query('SELECT * FROM dnis WHERE discord_id = ?', [discordId]);
    const [economiaResults] = await pool.query('SELECT * FROM economia WHERE discord_id = ?', [discordId]);
    const [multasResults] = await pool.query('SELECT * FROM multas WHERE discord_id = ?', [discordId]);
    const [antecedentesResults] = await pool.query('SELECT * FROM antecedentes WHERE discord_id = ?', [discordId]);
    const [inventarioResults] = await pool.query('SELECT * FROM inventario WHERE discord_id = ?', [discordId]);
    const [carnetResults] = await pool.query('SELECT * FROM carnet_conducir WHERE discord_id = ?', [discordId]);
    const [licenciaArmasResults] = await pool.query('SELECT * FROM licencia_armas WHERE discord_id = ?', [discordId]);
    
    let warnsResults = [];
    try {
      const [warns] = await pool.query('SELECT * FROM warns WHERE discord_id = ? ORDER BY fecha DESC', [discordId]);
      warnsResults = warns;
    } catch (err) {}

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

    res.render('panel', { user: req.user, data });
  } catch (error) {
    console.error('❌ Error en /panel:', error);
    res.status(500).send('Error al cargar el panel');
  }
});

// Iniciar servidor
createDatabasePool().then(() => {
  app.listen(PORT, () => console.log(`🚀 Servidor en puerto ${PORT}`));
});