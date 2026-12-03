const cron = require('node-cron');
const { db } = require('../config/db');
const notificacionesService = require('../services/notificacionesService');
const ratingService = require('../services/ratingService');
const whatsappNotificacionesService = require('../services/whatsappNotificacionesService');
const backupTelegramService = require('../services/backupTelegramService');
const programacionesService = require('../services/programacionesService');
const apuestasService = require('../services/apuestasService');

function iniciarScheduler() {
  // Ejecutar cada minuto
  cron.schedule('* * * * *', async () => {
    try {
      await notificacionesService.enviarNotificacionesPrePartido();
      await notificacionesService.enviarNotificacionesPostPartido();
      await notificacionesService.enviarRecordatoriosVotacion();
    } catch (error) {
      console.error('Error en scheduler de notificaciones:', error.message);
    }

    try {
      await ratingService.cerrarVotacionesVencidas();
    } catch (error) {
      console.error('Error en scheduler de cierre de votación:', error.message);
    }

    try {
      await resolverApuestasPartidosConVotacionCerrada();
    } catch (error) {
      console.error('Error en scheduler de resolución de apuestas:', error.message);
    }

    try {
      await programacionesService.ejecutarProgramacionesVencidas();
    } catch (error) {
      console.error('Error en scheduler de programaciones de partido:', error.message);
    }
  });

  cron.schedule(
    '0 13 * * *',
    async () => {
      try {
        await whatsappNotificacionesService.enviarWhatsappRecordatoriosDiariosAnotate();
      } catch (error) {
        console.error('Error en cron WhatsApp diario (anotate):', error.message);
      }
    },
    { timezone: 'America/Argentina/Buenos_Aires' }
  );

  cron.schedule(
    '0 15 * * *',
    async () => {
      try {
        await whatsappNotificacionesService.enviarWhatsappRecordatoriosDiariosPostPartido();
      } catch (error) {
        console.error('Error en cron WhatsApp diario (post-partido):', error.message);
      }
    },
    { timezone: 'America/Argentina/Buenos_Aires' }
  );

  cron.schedule(
    '0 4 * * *',
    async () => {
      await backupTelegramService.enviarBackupDiario();
    },
    { timezone: 'America/Argentina/Buenos_Aires' }
  );

  // Corrida de arranque: recupera disparos perdidos mientras el backend
  // estuvo caído, sin esperar al próximo minuto.
  programacionesService.ejecutarProgramacionesVencidas().catch((error) => {
    console.error('Error en la corrida inicial de programaciones:', error.message);
  });

  console.log('Scheduler de notificaciones iniciado');
}

async function resolverApuestasPartidosConVotacionCerrada() {
  const partidos = db
    .prepare(
      `SELECT p.id as partidoId, p.grupoId
       FROM Partidos p
       WHERE p.estado = 'jugado' AND p.votacionCerrada = 1`
    )
    .all();

  for (const { partidoId, grupoId } of partidos) {
    const apuestasPendientes = db
      .prepare(`SELECT COUNT(*) as count FROM Apuestas WHERE partidoId = ? AND estado = 'pendiente'`)
      .get(partidoId);

    if (apuestasPendientes.count > 0) {
      try {
        await apuestasService.resolverPartido(partidoId, grupoId);
        console.log(`Apuestas resueltas automáticamente para partido ${partidoId}`);
      } catch (error) {
        console.error(`Error resolviendo apuestas del partido ${partidoId}:`, error.message);
      }
    }
  }
}

module.exports = { iniciarScheduler };
