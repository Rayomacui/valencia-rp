const mysql = require('mysql2/promise');
require('dotenv').config();

// Pool de conexiones mejorado con opciones de reconexión
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  connectTimeout: 10000
});

// Verificar conexión al iniciar
pool.getConnection()
  .then(connection => {
    console.log('✅ Conexión a MySQL exitosa');
    connection.release();
  })
  .catch(err => {
    console.error('❌ Error conectando a MySQL:', err.message);
    process.exit(1);
  });

// ============= FUNCIONES DE USUARIOS =============

async function getUserData(userId) {
  const connection = await pool.getConnection();
  try {
    // DNI
    const [dniRows] = await connection.query(
      'SELECT * FROM dni_usuarios WHERE user_id = ? LIMIT 1',
      [userId]
    );

    // Economía
    const [econRows] = await connection.query(
      'SELECT efectivo, banco FROM economia_usuarios WHERE user_id = ? LIMIT 1',
      [userId]
    );

    // Carnet de conducir
    const [carnetRows] = await connection.query(
      'SELECT * FROM licencias_conducir WHERE user_id = ? LIMIT 1',
      [userId]
    );

    // Licencia de armas
    const [armasRows] = await connection.query(
      'SELECT * FROM licencias_armas WHERE user_id = ? LIMIT 1',
      [userId]
    );

    // Multas
    const [multasRows] = await connection.query(
      'SELECT * FROM multas WHERE usuario = ? ORDER BY fecha DESC',
      [userId]
    );

    // Antecedentes
    const [antecedentesRows] = await connection.query(
      'SELECT * FROM antecedentes WHERE usuario = ? ORDER BY fecha DESC',
      [userId]
    );

    // Inventario agrupado
    const [inventarioRows] = await connection.query(
      'SELECT item_nombre, COUNT(*) as cantidad FROM inventario WHERE user_id = ? GROUP BY item_nombre',
      [userId]
    );

    // Facturas
    const [facturasRows] = await connection.query(
      'SELECT * FROM facturas WHERE cliente_id = ? ORDER BY fecha_creacion DESC',
      [userId]
    );

    // Warns (NUEVO)
    const [warnsRows] = await connection.query(
      'SELECT * FROM warns WHERE usuario = ? ORDER BY fecha DESC',
      [userId]
    );

    return {
      dni: dniRows[0] || null,
      economia: econRows[0] || { efectivo: 0, banco: 0 },
      carnet: carnetRows[0] || null,
      licenciaArmas: armasRows[0] || null,
      multas: multasRows,
      antecedentes: antecedentesRows,
      inventario: inventarioRows,
      facturas: facturasRows,
      warns: warnsRows // NUEVO
    };
  } catch (error) {
    console.error('Error en getUserData:', error);
    throw error;
  } finally {
    connection.release();
  }
}

async function getUserVehicles(userId) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.query(
      'SELECT * FROM vehiculos WHERE propietario_id = ?',
      [userId]
    );
    return rows;
  } catch (error) {
    console.error('Error en getUserVehicles:', error);
    return [];
  } finally {
    connection.release();
  }
}

// ============= FUNCIONES DE SANCIONES (WARNS) =============

async function getWarnsCount(userId) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.query(
      'SELECT COUNT(*) as total FROM warns WHERE usuario = ?',
      [userId]
    );
    return rows[0].total;
  } catch (error) {
    console.error('Error en getWarnsCount:', error);
    return 0;
  } finally {
    connection.release();
  }
}

async function getActiveWarnsCount(userId) {
  const connection = await pool.getConnection();
  try {
    // Contar warns de los últimos 30 días (activos)
    const [rows] = await connection.query(
      `SELECT COUNT(*) as total FROM warns 
       WHERE usuario = ? 
       AND DATE(fecha) >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      [userId]
    );
    return rows[0].total;
  } catch (error) {
    console.error('Error en getActiveWarnsCount:', error);
    return 0;
  } finally {
    connection.release();
  }
}

async function getRecentWarns(userId, limit = 3) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.query(
      'SELECT * FROM warns WHERE usuario = ? ORDER BY fecha DESC LIMIT ?',
      [userId, limit]
    );
    return rows;
  } catch (error) {
    console.error('Error en getRecentWarns:', error);
    return [];
  } finally {
    connection.release();
  }
}

// ============= ESTADÍSTICAS GENERALES =============

async function getUserStats(userId) {
  const connection = await pool.getConnection();
  try {
    const [multasCount] = await connection.query(
      'SELECT COUNT(*) as total, COALESCE(SUM(total), 0) as monto FROM multas WHERE usuario = ?',
      [userId]
    );

    const [antecedentesCount] = await connection.query(
      'SELECT COUNT(*) as total FROM antecedentes WHERE usuario = ?',
      [userId]
    );

    const [warnsCount] = await connection.query(
      'SELECT COUNT(*) as total FROM warns WHERE usuario = ?',
      [userId]
    );

    const [facturasCount] = await connection.query(
      'SELECT COUNT(*) as total, COALESCE(SUM(monto), 0) as monto FROM facturas WHERE cliente_id = ? AND estado = "pendiente"',
      [userId]
    );

    return {
      multas: {
        total: multasCount[0].total,
        monto: multasCount[0].monto
      },
      antecedentes: antecedentesCount[0].total,
      warns: warnsCount[0].total,
      facturasPendientes: {
        total: facturasCount[0].total,
        monto: facturasCount[0].monto
      }
    };
  } catch (error) {
    console.error('Error en getUserStats:', error);
    return {
      multas: { total: 0, monto: 0 },
      antecedentes: 0,
      warns: 0,
      facturasPendientes: { total: 0, monto: 0 }
    };
  } finally {
    connection.release();
  }
}

// Cleanup de conexiones inactivas
setInterval(async () => {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
  } catch (error) {
    console.error('Error en health check de MySQL:', error);
  }
}, 30000); // Cada 30 segundos

module.exports = {
  pool,
  getUserData,
  getUserVehicles,
  getWarnsCount,
  getActiveWarnsCount,
  getRecentWarns,
  getUserStats
};