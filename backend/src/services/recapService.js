const { db } = require('../config/db');
const usuariosService = require('./usuariosService');
const estadisticasService = require('./estadisticasService');
const ratingService = require('./ratingService');
const apuestasService = require('./apuestasService');
const partidosService = require('./partidosService');

const DOS_SEMANAS_MS = 14 * 24 * 60 * 60 * 1000;

async function obtenerRecapTemporada(grupoId, temporada, usuarioId) {
  const anio = temporada || new Date().getFullYear();
  const inicio = `${anio}-01-01`;
  const fin = `${anio}-12-31`;

  const [partidosTemporada, lideres, apuestasResumen, miEstadistica] = await Promise.all([
    obtenerPartidosTemporada(grupoId, inicio, fin),
    estadisticasService.obtenerLideresGrupo(grupoId),
    obtenerApuestasResumen(grupoId, anio, usuarioId),
    obtenerMiEstadisticaTemporada(grupoId, anio, usuarioId),
  ]);

  const premios = calcularPremios(lideres, partidosTemporada.length);
  const logros = calcularLogros(miEstadistica, apuestasResumen, lideres, usuarioId);
  const equipoIdeal = await calcularEquipoIdeal(grupoId, anio);
  const resumenApuestas = await obtenerResumenApuestas(grupoId, anio, usuarioId);

  return {
    temporada: anio,
    grupoId,
    usuarioId,
    statsGenerales: {
      totalPartidos: partidosTemporada.length,
      totalGoles: partidosTemporada.reduce((sum, p) => sum + (p.totalGoles || 0), 0),
      promedioGoles: partidosTemporada.length > 0
        ? (partidosTemporada.reduce((sum, p) => sum + (p.totalGoles || 0), 0) / partidosTemporada.length).toFixed(1)
        : '0.0',
    },
    premios,
    miEstadistica,
    apuestas: resumenApuestas,
    logros,
    equipoIdeal,
    partidos: partidosTemporada.map(p => ({
      id: p.id,
      fecha: p.fecha,
      estado: p.estado,
      resultado: p.totalGoles != null ? `${p.totalGoles}` : null,
    })),
  };
}

function obtenerPartidosTemporada(grupoId, inicio, fin) {
  return db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM Goles g WHERE g.partidoId = p.id AND g.enContra = 0) as totalGoles
       FROM Partidos p
       WHERE p.grupoId = ? AND p.fecha BETWEEN ? AND ? AND p.estado IN ('jugado', 'cerrado')
       ORDER BY p.fecha ASC`
    )
    .all(grupoId, inicio, fin);
}

function calcularPremios(lideres, totalPartidos) {
  const pichichi = lideres.goleadores[0] || null;
  const asistidor = lideres.asistidores[0] || null;
  const mvp = lideres.mvps[0] || null;
  const consistencia = lideres.mejoresValorados[0] || null;
  const promedioGol = lideres.promedioGol[0] || null;

  let ironman = null;
  if (totalPartidos > 0) {
    const query = db.prepare(
      `SELECT ug.usuarioId, COUNT(DISTINCT i.partidoId) as pj
       FROM UsuariosGrupos ug
       LEFT JOIN Inscripciones i ON i.usuarioId = ug.usuarioId AND i.estado = 'anotado'
       LEFT JOIN Partidos p ON i.partidoId = p.id AND p.grupoId = ug.grupoId AND p.estado = 'jugado'
       WHERE ug.grupoId = ?
       GROUP BY ug.usuarioId
       HAVING pj = ?
       ORDER BY ug.fechaIngreso ASC
       LIMIT 1`
    );
    ironman = query.get(lideres.goleadores[0]?.grupoId || '', totalPartidos);
  }

  return {
    pichichi: pichichi ? { ...pichichi, titulo: 'Pichichi', emoji: '🏆', descripcion: 'Máximo goleador de la temporada' } : null,
    asistidor: asistidor ? { ...asistidor, titulo: 'Mejor Asistidor', emoji: '🎯', descripcion: 'Más asistencias de la temporada' } : null,
    mvp: mvp ? { ...mvp, titulo: 'MVP King', emoji: '⭐', descripcion: 'Más veces elegido MVP' } : null,
    consistencia: consistencia ? { ...consistencia, titulo: 'Mr. Consistencia', emoji: '📊', descripcion: 'Mejor rating promedio' } : null,
    promedioGol: promedioGol ? { ...promedioGol, titulo: 'Eficiencia Letal', emoji: '🥅', descripcion: 'Mejor promedio goles/partido (min. 5 PJ)' } : null,
    ironman: ironman ? { ...ironman, titulo: 'Iron Man', emoji: '🛡️', descripcion: 'Jugó todos los partidos de la temporada' } : null,
  };
}

async function obtenerMiEstadisticaTemporada(grupoId, anio, usuarioId) {
  const inicio = `${anio}-01-01`;
  const fin = `${anio}-12-31`;

  const pj = db
    .prepare(
      `SELECT COUNT(DISTINCT i.partidoId) as total
       FROM Inscripciones i
       JOIN Partidos p ON i.partidoId = p.id
       WHERE i.usuarioId = ? AND p.grupoId = ? AND i.estado = 'anotado'
         AND i.tipo = 'titular' AND i.equipo IS NOT NULL AND p.estado = 'jugado'
         AND p.fecha BETWEEN ? AND ?`
    )
    .get(usuarioId, grupoId, inicio, fin)?.total || 0;

  const goles = db
    .prepare(
      `SELECT COUNT(*) as total FROM Goles g
       JOIN Partidos p ON g.partidoId = p.id
       WHERE g.usuarioId = ? AND p.grupoId = ? AND g.enContra = 0
       AND p.fecha BETWEEN ? AND ?`
    )
    .get(usuarioId, grupoId, inicio, fin)?.total || 0;

  const asistencias = db
    .prepare(
      `SELECT COUNT(*) as total FROM Goles g
       JOIN Partidos p ON g.partidoId = p.id
       WHERE g.asistenciaUsuarioId = ? AND p.grupoId = ?
       AND p.fecha BETWEEN ? AND ?`
    )
    .get(usuarioId, grupoId, inicio, fin)?.total || 0;

  const rating = await ratingService.calcularRatingPromedio(usuarioId, grupoId, anio);
  const mvps = db
    .prepare(
      `SELECT COUNT(DISTINCT v.partidoId) as total FROM VotosMvp v
       JOIN Partidos p ON v.partidoId = p.id
       WHERE p.grupoId = ? AND v.jugadorId = ? AND p.fecha BETWEEN ? AND ?
       AND v.partidoId IN (
         SELECT v2.partidoId FROM VotosMvp v2
         JOIN Partidos p2 ON v2.partidoId = p2.id
         WHERE p2.grupoId = ? AND p2.fecha BETWEEN ? AND ?
         GROUP BY v2.partidoId
         HAVING v2.jugadorId = ? AND COUNT(*) = (
           SELECT MAX(vote_count) FROM (
             SELECT COUNT(*) as vote_count FROM VotosMvp v3
             JOIN Partidos p3 ON v3.partidoId = p3.id
             WHERE p3.grupoId = ? AND p3.fecha BETWEEN ? AND ?
             GROUP BY v3.partidoId, v3.jugadorId
           ) WHERE partidoId = v2.partidoId
         )
       )
       UNION
       SELECT COUNT(DISTINCT r.partidoId) FROM Resultados r
       JOIN Partidos p ON r.partidoId = p.id
       WHERE p.grupoId = ? AND r.jugadorDestacadoId = ? AND p.fecha BETWEEN ? AND ?`
    )
    .get(grupoId, usuarioId, inicio, fin, grupoId, inicio, fin, usuarioId, grupoId, inicio, fin, grupoId, usuarioId, inicio, fin)?.total || 0;

  return { pj, goles, asistencias, rating: rating ? rating.toFixed(1) : '0.0', mvps };
}

async function obtenerApuestasResumen(grupoId, anio, usuarioId) {
  return apuestasService.obtenerResumenApuestasUsuario(grupoId, anio, usuarioId);
}

async function obtenerResumenApuestas(grupoId, anio, usuarioId) {
  return apuestasService.obtenerResumenApuestasUsuario(grupoId, anio, usuarioId);
}

function calcularLogros(miEstadistica, apuestas, lideres, usuarioId) {
  const logros = [
    {
      id: 'pichichi',
      nombre: 'Pichichi de la Temporada',
      descripcion: 'Máximo goleador del grupo en la temporada',
      icono: '🏆',
      desbloqueado: lideres.goleadores[0]?.usuarioId === usuarioId,
    },
    {
      id: 'diez_goles',
      nombre: '10+ Goles',
      descripcion: 'Marcaste 10+ goles en la temporada',
      icono: '🥅',
      desbloqueado: miEstadistica.goles >= 10,
    },
    {
      id: 'mvp_hunter',
      nombre: 'MVP Hunter',
      descripcion: `Ganaste MVP en ${miEstadistica.mvps} partido${miEstadistica.mvps !== 1 ? 's' : ''}`,
      icono: '⭐',
      desbloqueado: miEstadistica.mvps >= 2,
      progreso: miEstadistica.mvps,
      objetivo: 2,
    },
    {
      id: 'apostador_pro',
      nombre: 'Apostador Pro',
      descripcion: '+500 pts netos en apuestas',
      icono: '🃏',
      desbloqueado: (apuestas.puntosNetos || 0) >= 500,
      progreso: Math.max(0, apuestas.puntosNetos || 0),
      objetivo: 500,
    },
    {
      id: 'asistidor_supremo',
      nombre: 'Asistidor Supremo',
      descripcion: '15+ asistencias en una temporada',
      icono: '👑',
      desbloqueado: miEstadistica.asistencias >= 15,
      progreso: miEstadistica.asistencias,
      objetivo: 15,
    },
    {
      id: 'racha_imparable',
      nombre: 'Racha Imparable',
      descripcion: 'Goles en 5 partidos consecutivos',
      icono: '🔥',
      desbloqueado: false,
    },
    {
      id: 'ironman',
      nombre: 'Iron Man',
      descripcion: 'Jugaste todos los partidos de la temporada',
      icono: '🛡️',
      desbloqueado: lideres.goleadores[0]?.usuarioId === usuarioId && lideres.goleadores[0]?.pj === miEstadistica.pj,
    },
    {
      id: 'rating_elite',
      nombre: 'Rating Élite',
      descripcion: 'Rating promedio 8.0+',
      icono: '💎',
      desbloqueado: parseFloat(miEstadistica.rating) >= 8.0,
      progreso: parseFloat(miEstadistica.rating),
      objetivo: 8.0,
    },
  ];
  return logros;
}

async function calcularEquipoIdeal(grupoId, anio) {
  const inicio = `${anio}-01-01`;
  const fin = `${anio}-12-31`;

  const jugadores = db
    .prepare(
      `SELECT u.uid, u.nombre, u.velocidad, u.pegada, u.tocaPase, u.gambeta, u.marcaDefensa, u.fisico,
              COUNT(DISTINCT i.partidoId) as pj,
              COUNT(DISTINCT CASE WHEN i.tipo = 'titular' THEN i.partidoId END) as pjTitular,
              (SELECT COUNT(*) FROM Goles g JOIN Partidos p2 ON g.partidoId = p2.id WHERE g.usuarioId = u.uid AND p2.grupoId = ? AND p2.fecha BETWEEN ? AND ? AND g.enContra = 0) as goles,
              (SELECT COUNT(*) FROM Goles g JOIN Partidos p2 ON g.partidoId = p2.id WHERE g.asistenciaUsuarioId = u.uid AND p2.grupoId = ? AND p2.fecha BETWEEN ? AND ?) as asistencias,
              (SELECT COUNT(DISTINCT r.partidoId) FROM Resultados r JOIN Partidos p2 ON r.partidoId = p2.id WHERE p2.grupoId = ? AND p2.fecha BETWEEN ? AND ? AND r.jugadorDestacadoId = u.uid) as mvps
       FROM Usuarios u
       JOIN UsuariosGrupos ug ON ug.usuarioId = u.uid
       LEFT JOIN Inscripciones i ON i.usuarioId = u.uid AND i.estado = 'anotado' AND i.equipo IS NOT NULL
       LEFT JOIN Partidos p ON i.partidoId = p.id AND p.grupoId = ? AND p.fecha BETWEEN ? AND ?
       WHERE ug.grupoId = ?
       GROUP BY u.uid
       HAVING pj > 0`
    )
    .all(grupoId, inicio, fin, grupoId, inicio, fin, grupoId, inicio, fin, grupoId, inicio, fin, grupoId);

  const conRating = await Promise.all(
    jugadores.map(async (j) => {
      const rating = await ratingService.calcularRatingPromedio(j.uid, grupoId, anio);
      return { ...j, rating: rating || 0 };
    })
  );

  conRating.sort((a, b) => b.rating - a.rating);

  const titulares = conRating.slice(0, 11);
  const suplentes = conRating.slice(11, 15);

  return {
    formacion: '4-3-3',
    titulares: titulares.map((j, i) => ({
      posicion: obtenerPosicion(i),
      numero: (i + 1).toString(),
      nombre: j.nombre,
      rating: j.rating.toFixed(1),
      goles: j.goles,
      asistencias: j.asistencias,
      mvps: j.mvps,
    })),
    suplentes: suplentes.map((j, i) => ({
      posicion: 'SUP',
      numero: (12 + i).toString(),
      nombre: j.nombre,
      rating: j.rating.toFixed(1),
      goles: j.goles,
      asistencias: j.asistencias,
      mvps: j.mvps,
    })),
  };
}

function obtenerPosicion(index) {
  const posiciones433 = ['POR', 'DEF', 'DEF', 'DEF', 'DEF', 'MED', 'MED', 'MED', 'DEL', 'DEL', 'DEL'];
  return posiciones433[index] || 'SUP';
}

function detectarTriggerRecap(grupoId, usuarioId) {
  const hoy = new Date();
  const anioActual = hoy.getFullYear();
  const mesActual = hoy.getMonth();

  // Diciembre y enero: el recap está siempre disponible, haya o no partidos pendientes.
  if (mesActual === 11 || mesActual === 0) {
    // Check 2-week window per user
    if (usuarioId) {
      const activado = db
        .prepare(`SELECT recapActivadoEn FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?`)
        .get(grupoId, usuarioId);
      if (activado?.recapActivadoEn) {
        const activadoEn = new Date(activado.recapActivadoEn);
        if (hoy.getTime() - activadoEn.getTime() > DOS_SEMANAS_MS) {
          return false; // 2 weeks passed, hide recap
        }
      }
    }
    return true;
  }

  // Resto del año: solo si el próximo partido abierto ya cae en el año siguiente.
  const proximoPartido = db
    .prepare(
      `SELECT fecha FROM Partidos
       WHERE grupoId = ? AND estado = 'abierto' AND fecha >= date('now')
       ORDER BY fecha ASC LIMIT 1`
    )
    .get(grupoId);

  const triggerAnioSiguiente = Boolean(proximoPartido) && new Date(proximoPartido.fecha).getFullYear() > anioActual;

  // Also check 2-week window for year-change trigger
  if (triggerAnioSiguiente && usuarioId) {
    const activado = db
      .prepare(`SELECT recapActivadoEn FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?`)
      .get(grupoId, usuarioId);
    if (activado?.recapActivadoEn) {
      const activadoEn = new Date(activado.recapActivadoEn);
      if (hoy.getTime() - activadoEn.getTime() > DOS_SEMANAS_MS) {
        return false; // 2 weeks passed, hide recap
      }
    }
  }

  return triggerAnioSiguiente;
}

async function obtenerDatosBanner(grupoId, usuarioId) {
  try {
    const trigger = detectarTriggerRecap(grupoId, usuarioId);
    if (!trigger) {
      return { mostrar: false };
    }

    // Check if user has already activated recap, if not set activation timestamp
    const activado = db
      .prepare(`SELECT recapActivadoEn FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?`)
      .get(grupoId, usuarioId);

    if (!activado?.recapActivadoEn) {
      // First time seeing recap - set activation timestamp
      db.prepare(
        `UPDATE UsuariosGrupos SET recapActivadoEn = ? WHERE grupoId = ? AND usuarioId = ?`
      ).run(new Date().toISOString(), grupoId, usuarioId);
    }

    const anioActual = new Date().getFullYear();
    const recap = await obtenerRecapTemporada(grupoId, anioActual, usuarioId);
    const lideres = recap.premios;

    const totalPartidos = recap.statsGenerales.totalPartidos;
    const miEstadistica = recap.miEstadistica;

    return {
      mostrar: true,
      temporada: anioActual,
      mensaje: `Tu temporada ${anioActual} en ${totalPartidos} partidos`,
      resumen: {
        partidosJugados: miEstadistica.pj || 0,
        golesTotales: miEstadistica.goles || 0,
        ratingPromedio: parseFloat(miEstadistica.rating) || 0,
        tuPremio: lideres.pichichi?.usuarioId === usuarioId ? '🏆 Pichichi' :
                  lideres.asistidor?.usuarioId === usuarioId ? '🎯 Asistidor' :
                  lideres.mvp?.usuarioId === usuarioId ? '⭐ MVP' : null,
      },
      pichichi: lideres.pichichi ? { nombre: lideres.pichichi.nombre, goles: lideres.pichichi.goles } : null,
    asistidor: lideres.asistidor ? { nombre: lideres.asistidor.nombre, asistencias: lideres.asistidor.asistencias } : null,
    mvp: lideres.mvp ? { nombre: lideres.mvp.nombre, mvps: lideres.mvp.mvps } : null,
    misStats: {
      pj: miEstadistica.pj,
      goles: miEstadistica.goles,
      asistencias: miEstadistica.asistencias,
      rating: miEstadistica.rating,
    },
  };
  } catch (err) {
    console.error('Error en obtenerDatosBanner:', err);
    return { mostrar: false };
  }
}

module.exports = {
  obtenerRecapTemporada,
  detectarTriggerRecap,
  obtenerDatosBanner,
  calcularPremios,
  calcularLogros,
  calcularEquipoIdeal,
};