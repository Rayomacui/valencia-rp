const express = require('express');
const router = express.Router();
const { getUserData, getUserVehicles, getUserStats } = require('../config/database');

// Middleware de autenticación
function ensureAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.redirect('/');
}

// Dashboard principal
router.get('/', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Obtener todos los datos en paralelo para mejor rendimiento
    const [userData, vehicles, stats] = await Promise.all([
      getUserData(userId),
      getUserVehicles(userId),
      getUserStats(userId)
    ]);

    res.render('panel', {
      user: req.user,
      data: userData,
      vehicles: vehicles,
      stats: stats
    });
  } catch (error) {
    console.error('Error al cargar el panel:', error);
    res.status(500).render('error', {
      error: 'Error al cargar los datos del panel',
      message: 'Por favor, intenta de nuevo más tarde'
    });
  }
});

// API endpoint para obtener datos del usuario (opcional, para AJAX)
router.get('/api/user-data', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    const userData = await getUserData(userId);
    const vehicles = await getUserVehicles(userId);
    const stats = await getUserStats(userId);

    res.json({
      success: true,
      data: userData,
      vehicles: vehicles,
      stats: stats
    });
  } catch (error) {
    console.error('Error en API:', error);
    res.json({ 
      success: false, 
      error: error.message 
    });
  }
});

// API endpoint para obtener warns (opcional)
router.get('/api/warns', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    const { pool } = require('../config/database');
    const connection = await pool.getConnection();
    
    const [warns] = await connection.query(
      'SELECT * FROM warns WHERE usuario = ? ORDER BY fecha DESC',
      [userId]
    );
    
    connection.release();
    
    res.json({
      success: true,
      warns: warns
    });
  } catch (error) {
    console.error('Error obteniendo warns:', error);
    res.json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;