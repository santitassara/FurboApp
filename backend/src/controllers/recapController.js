const recapService = require('../services/recapService');

async function obtenerRecap(req, res) {
  const { grupoId } = req.params;
  const { temporada } = req.query;
  const usuarioId = req.usuario.uid;

  const recap = await recapService.obtenerRecapTemporada(grupoId, temporada ? parseInt(temporada) : null, usuarioId);
  res.json(recap);
}

async function obtenerBanner(req, res) {
  const { grupoId } = req.params;
  const usuarioId = req.usuario.uid;

  const banner = await recapService.obtenerDatosBanner(grupoId, usuarioId);
  res.json(banner);
}

async function verificarTrigger(req, res) {
  const { grupoId } = req.params;
  const usuarioId = req.usuario.uid;

  const mostrar = recapService.detectarTriggerRecap(grupoId, usuarioId);
  res.json({ mostrar });
}

module.exports = {
  obtenerRecap,
  obtenerBanner,
  verificarTrigger,
};