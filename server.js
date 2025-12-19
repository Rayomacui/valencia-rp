const express = require('express');
const session = require('express-session');
const passport = require('passport');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000
  }
}));

app.use(passport.initialize());
app.use(passport.session());

const authRoutes = require('./routes/auth');
const panelRoutes = require('./routes/panel');

app.use('/auth', authRoutes);
app.use('/panel', panelRoutes);

app.get('/', (req, res) => {
  if (req.isAuthenticated()) {
    return res.redirect('/panel');
  }
  res.render('login');
});

app.listen(PORT, () => {
  console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
  console.log(`🔐 Login disponible en http://localhost:${PORT}`);
});

process.on('unhandledRejection', (error) => {
  console.error('Error no manejado:', error);
});