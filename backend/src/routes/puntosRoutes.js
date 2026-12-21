const express = require('express');
const verificarToken = require('../middlewares/verificarToken');
const verificarMiembroGrupo = require('../middlewares/verificarMiembroGrupo');
const envolverAsync = require('../utils/envolverAsync');
const puntosController = require('../controllers/puntosController');

const router = express.Router({ mergeParams: true });

// Middlewares base para todas las rutas
router.use(verificarToken, verificarMiembroGrupo());

router.get('/puntos/config', envolverAsync(puntosController.obtenerConfig));
router.put('/puntos/config', verificarMiembroGrupo('admin'), envolverAsync(puntosController.actualizarConfig));
router.get('/puntos/movimientos', envolverAsync(puntosController.obtenerMovimientos));
router.get('/puntos/movimientos/:usuarioId', verificarMiembroGrupo('admin'), envolverAsync(puntosController.obtenerMovimientosUsuario));
router.get('/puntos/ranking', envolverAsync(puntosController.obtenerRanking));
router.get('/puntos/estadisticas', envolverAsync(puntosController.obtenerEstadisticas));

module.exports = router;