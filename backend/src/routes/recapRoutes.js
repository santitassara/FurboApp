const express = require('express');
const verificarToken = require('../middlewares/verificarToken');
const verificarMiembroGrupo = require('../middlewares/verificarMiembroGrupo');
const emitirActualizacionGrupo = require('../middlewares/emitirActualizacionGrupo');
const envolverAsync = require('../utils/envolverAsync');
const recapController = require('../controllers/recapController');

const router = express.Router({ mergeParams: true });

router.get('/trigger', verificarToken, verificarMiembroGrupo('jugador'), envolverAsync(recapController.verificarTrigger));
router.get('/banner', verificarToken, verificarMiembroGrupo('jugador'), envolverAsync(recapController.obtenerBanner));
router.get('/', verificarToken, verificarMiembroGrupo('jugador'), envolverAsync(recapController.obtenerRecap));

module.exports = router;