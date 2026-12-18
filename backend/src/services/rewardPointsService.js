const crypto = require('node:crypto');
const { db } = require('../config/db');

/**
 * Obtiene la configuración de puntos (singleton)
 * @param {string} grupoId - ID del grupo (no usado, singleton global)
 * @returns {Object} Configuración de puntos
 */
async function obtenerConfig(grupoId) {
  const config = db.prepare('SELECT * FROM ConfiguracionPuntos WHERE id = 1').get();
  if (!config) {
    // Valores por defecto si no existe la configuración
    return {
      puntosPorGol: 15,
      puntosPorAsistencia: 10,
      puntosPorMVP: 25,
      puntosPorValoracionPromedio: 5,
      puntosPorPrimeraVictoria: 20,
      maxPuntosPorPartido: 60,
      maxPuntosPorSemana: 150,
      porcentajeCasaRendimiento: 0.30,
      activo: 1,
    };
  }
  return {
    puntosPorGol: config.puntosPorGol,
    puntosPorAsistencia: config.puntosPorAsistencia,
    puntosPorMVP: config.puntosPorMVP,
    puntosPorValoracionPromedio: config.puntosPorValoracionPromedio,
    puntosPorPrimeraVictoria: config.puntosPorPrimeraVictoria,
    maxPuntosPorPartido: config.maxPuntosPorPartido,
    maxPuntosPorSemana: config.maxPuntosPorSemana,
    porcentajeCasaRendimiento: config.porcentajeCasaRendimiento,
    activo: config.activo,
  };
}

/**
 * Verifica el límite semanal de puntos por rendimiento (últimos 7 días)
 * @param {string} usuarioId - ID del usuario
 * @returns {number} Total de puntos ganados por rendimiento en la última semana
 */
async function verificarLimiteSemanal(usuarioId) {
  const fechaLimite = new Date();
  fechaLimite.setDate(fechaLimite.getDate() - 7);
  const fechaLimiteISO = fechaLimite.toISOString();

  const result = db.prepare(`
    SELECT COALESCE(SUM(monto), 0) as total
    FROM MovimientosPuntos
    WHERE usuarioId = ?
      AND origen LIKE 'rendimiento_%'
      AND monto > 0
      AND fecha >= ?
  `).get(usuarioId, fechaLimiteISO);

  return result.total;
}

/**
 * Verifica el límite de puntos por partido
 * @param {string} usuarioId - ID del usuario
 * @param {string} partidoId - ID del partido
 * @returns {number} Total de puntos ganados por rendimiento en el partido
 */
async function verificarLimitePartido(usuarioId, partidoId) {
  const result = db.prepare(`
    SELECT COALESCE(SUM(monto), 0) as total
    FROM MovimientosPuntos
    WHERE usuarioId = ?
      AND partidoId = ?
      AND origen LIKE 'rendimiento_%'
      AND monto > 0
  `).get(usuarioId, partidoId);

  return result.total;
}

/**
 * Registra un movimiento de puntos (transacción: ledger + saldo + contadores)
 * @param {Object} params - Parámetros del movimiento
 * @param {string} params.usuarioId - ID del usuario
 * @param {string} params.grupoId - ID del grupo
 * @param {string} [params.partidoId] - ID del partido (opcional)
 * @param {string} params.origen - Origen del movimiento (rendimiento_gol, rendimiento_asistencia, etc.)
 * @param {number} params.monto - Monto de puntos (positivo o negativo)
 * @param {Object} [params.metadata] - Metadatos adicionales
 * @param {string} params.descripcion - Descripción del movimiento
 * @returns {Object} Resultado con saldoAnterior, saldoNuevo, movimientoId
 */
async function registrarMovimiento({ usuarioId, grupoId, partidoId, origen, monto, metadata, descripcion }) {
  const now = new Date().toISOString();
  const movimientoId = crypto.randomUUID();

  // Obtener saldo actual
  let usuarioPuntos = db.prepare('SELECT saldo, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios FROM UsuarioPuntos WHERE usuarioId = ?').get(usuarioId);

  // Create UsuarioPuntos record if it doesn't exist (for test isolation or edge cases)
  if (!usuarioPuntos) {
    db.prepare(
      'INSERT INTO UsuarioPuntos (usuarioId, saldo, actualizadoEn) VALUES (?, 100, ?)'
    ).run(usuarioId, now);
    usuarioPuntos = { saldo: 100, totalGanadoRendimiento: 0, totalGanadoApuestas: 0, totalGastadoPremios: 0 };
  }

  const saldoAnterior = usuarioPuntos.saldo;
  const saldoNuevo = saldoAnterior + monto;

  if (saldoNuevo < 0) {
    throw new Error(`Saldo insuficiente: ${saldoAnterior} - ${Math.abs(monto)}`);
  }

  const tx = db.transaction(() => {
    // 1. Insertar en MovimientosPuntos (ledger)
    db.prepare(`
      INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, metadata, descripcion, fecha)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(movimientoId, usuarioId, grupoId, partidoId || null, origen, monto, saldoAnterior, saldoNuevo, metadata ? JSON.stringify(metadata) : null, descripcion, now);

    // 2. Actualizar UsuarioPuntos (saldo + contadores denormalizados)
    let updateQuery = 'UPDATE UsuarioPuntos SET saldo = ?, actualizadoEn = ?';
    const params = [saldoNuevo, now];

    if (origen.startsWith('rendimiento_') && monto > 0) {
      updateQuery += ', totalGanadoRendimiento = totalGanadoRendimiento + ?, ultimaActualizacionRendimiento = ?';
      params.push(monto, now);
    } else if (origen.startsWith('apuesta_') && monto > 0) {
      updateQuery += ', totalGanadoApuestas = totalGanadoApuestas + ?';
      params.push(monto);
    } else if (origen === 'premio_compra' && monto < 0) {
      updateQuery += ', totalGastadoPremios = totalGastadoPremios + ?';
      params.push(Math.abs(monto));
    }

    updateQuery += ' WHERE usuarioId = ?';
    params.push(usuarioId);

    db.prepare(updateQuery).run(...params);
  });

  tx();

  return {
    movimientoId,
    saldoAnterior,
    saldoNuevo,
    monto,
    origen,
  };
}

/**
 * Calcula el promedio olímpico (elimina el máximo y mínimo, promedia el resto)
 * @param {number[]} puntajes - Array de puntajes
 * @returns {number} Promedio olímpico
 */
function calcularPromedioOlimpico(puntajes) {
  if (!puntajes || puntajes.length === 0) return 0;
  if (puntajes.length <= 2) {
    return puntajes.reduce((a, b) => a + b, 0) / puntajes.length;
  }
  const ordenados = [...puntajes].sort((a, b) => a - b);
  // Eliminar el más alto y el más bajo
  const recortados = ordenados.slice(1, -1);
  return recortados.reduce((a, b) => a + b, 0) / recortados.length;
}

/**
 * Verifica si un usuario ya recibió puntos por primera victoria en un grupo
 * @param {string} usuarioId - ID del usuario
 * @param {string} grupoId - ID del grupo
 * @returns {boolean} True si ya recibió puntos por primera victoria
 */
async function yaRecibioPrimeraVictoria(usuarioId, grupoId) {
  const result = db.prepare(`
    SELECT COUNT(*) as count
    FROM MovimientosPuntos mp
    JOIN Partidos p ON mp.partidoId = p.id
    WHERE mp.usuarioId = ?
      AND p.grupoId = ?
      AND mp.origen = 'rendimiento_victoria'
      AND mp.monto > 0
  `).get(usuarioId, grupoId);

  return result.count > 0;
}

/**
 * Procesa el rendimiento de un partido y otorga puntos
 * @param {string} partidoId - ID del partido
 * @param {string} grupoId - ID del grupo
 * @returns {Object} Resultado con procesados y totalPuntos
 */
async function procesarRendimientoPartido(partidoId, grupoId) {
  // 1. Obtener configuración
  const config = await obtenerConfig(grupoId);

  if (!config.activo) {
    return { procesados: 0, totalPuntos: 0, mensaje: 'Sistema desactivado' };
  }

  // 2. Verificar que el partido existe y está jugado
  const partido = db.prepare('SELECT * FROM Partidos WHERE id = ? AND grupoId = ?').get(partidoId, grupoId);
  if (!partido) {
    throw new Error('Partido no encontrado');
  }
  if (partido.estado !== 'jugado') {
    throw new Error('El partido no ha finalizado');
  }

  // 3. Verificar que hay resultado cargado
  const resultado = db.prepare('SELECT * FROM Resultados WHERE partidoId = ?').get(partidoId);
  if (!resultado) {
    throw new Error('Resultado no cargado');
  }

  // 4. Obtener goles del partido
  const goles = db.prepare(`
    SELECT g.*, u.nombre as jugadorNombre, u.uid as jugadorUid
    FROM Goles g
    LEFT JOIN Usuarios u ON g.usuarioId = u.uid
    WHERE g.partidoId = ?
    ORDER BY g.minuto ASC, g.segundo ASC
  `).all(partidoId);

  // 5. Obtener MVP (jugadorDestacadoId del resultado)
  const mvpGanador = resultado.jugadorDestacadoId || null;

  // 6. Obtener inscripciones del partido (solo usuarios reales, no invitados)
  const inscripciones = db.prepare(`
    SELECT i.*, u.nombre
    FROM Inscripciones i
    JOIN Usuarios u ON i.usuarioId = u.uid
    WHERE i.partidoId = ? AND i.estado = 'anotado' AND i.equipo IS NOT NULL AND i.usuarioId IS NOT NULL
  `).all(partidoId);

  if (inscripciones.length === 0) {
    return { procesados: 0, totalPuntos: 0, mensaje: 'Sin jugadores inscritos' };
  }

  // 7. Agrupar por equipo
  const jugadoresPorEquipo = {
    A: inscripciones.filter(i => i.equipo === 'A').map(i => i.usuarioId),
    B: inscripciones.filter(i => i.equipo === 'B').map(i => i.usuarioId),
  };

  // 8. Determinar goles por equipo
  const golesEquipoA = goles.filter(g => g.equipo === 'A' && !g.enContra).length;
  const golesEquipoB = goles.filter(g => g.equipo === 'B' && !g.enContra).length;

  // 9. Determinar equipo ganador
  let equipoGanador = null;
  if (golesEquipoA > golesEquipoB) equipoGanador = 'A';
  else if (golesEquipoB > golesEquipoA) equipoGanador = 'B';
  // Si empate, no hay equipo ganador

  // 10. Obtener goleadores y asistencias
  const golesPorUsuario = {};
  const asistenciasPorUsuario = {};

  for (const gol of goles) {
    if (gol.enContra) continue; // Goles en contra no cuentan

    if (gol.usuarioId) {
      if (!golesPorUsuario[gol.usuarioId]) golesPorUsuario[gol.usuarioId] = 0;
      golesPorUsuario[gol.usuarioId]++;

      if (gol.asistenciaUsuarioId) {
        if (!asistenciasPorUsuario[gol.asistenciaUsuarioId]) asistenciasPorUsuario[gol.asistenciaUsuarioId] = 0;
        asistenciasPorUsuario[gol.asistenciaUsuarioId]++;
      }
    }
  }

  // 11. Obtener valoraciones (promedio olímpico por jugador)
  const rendimientos = db.prepare(`
    SELECT jugadorId, votanteId, puntaje
    FROM RendimientosJugador
    WHERE partidoId = ? AND jugadorId IS NOT NULL
  `).all(partidoId);

  const valoracionesPorJugador = {};
  for (const r of rendimientos) {
    if (!valoracionesPorJugador[r.jugadorId]) valoracionesPorJugador[r.jugadorId] = [];
    valoracionesPorJugador[r.jugadorId].push(r.puntaje);
  }

  // 12. Procesar cada jugador inscrito
  let totalProcesados = 0;
  let totalPuntosOtorgados = 0;

  for (const inscripcion of inscripciones) {
    const usuarioId = inscripcion.usuarioId;
    const equipo = inscripcion.equipo;
    let puntosPartido = 0;
    const movimientos = [];

    // a) Goles
    const golesJugador = golesPorUsuario[usuarioId] || 0;
    if (golesJugador > 0) {
      const puntos = golesJugador * config.puntosPorGol;
      puntosPartido += puntos;
      movimientos.push({
        origen: 'rendimiento_gol',
        monto: puntos,
        metadata: { goles: golesJugador },
        descripcion: `${golesJugador} gol${golesJugador > 1 ? 'es' : ''}`,
      });
    }

    // b) Asistencias
    const asistenciasJugador = asistenciasPorUsuario[usuarioId] || 0;
    if (asistenciasJugador > 0) {
      const puntos = asistenciasJugador * config.puntosPorAsistencia;
      puntosPartido += puntos;
      movimientos.push({
        origen: 'rendimiento_asistencia',
        monto: puntos,
        metadata: { asistencias: asistenciasJugador },
        descripcion: `${asistenciasJugador} asistencia${asistenciasJugador > 1 ? 's' : ''}`,
      });
    }

    // c) MVP
    if (mvpGanador === usuarioId) {
      const puntos = config.puntosPorMVP;
      puntosPartido += puntos;
      movimientos.push({
        origen: 'rendimiento_mvp',
        monto: puntos,
        metadata: {},
        descripcion: 'MVP del partido',
      });
    }

    // d) Valoración promedio (promedio olímpico >= 8)
    const valoraciones = valoracionesPorJugador[usuarioId] || [];
    if (valoraciones.length >= 3) {
      const promedioOlimpico = calcularPromedioOlimpico(valoraciones);
      if (promedioOlimpico >= 8) {
        const puntos = config.puntosPorValoracionPromedio;
        puntosPartido += puntos;
        movimientos.push({
          origen: 'rendimiento_valoracion',
          monto: puntos,
          metadata: { promedio: Math.round(promedioOlimpico * 10) / 10, votos: valoraciones.length },
          descripcion: `Valoración promedio ${Math.round(promedioOlimpico * 10) / 10}`,
        });
      }
    }

    // e) Primera victoria del equipo (solo una vez por grupo)
    if (equipoGanador === equipo) {
      const yaRecibio = await yaRecibioPrimeraVictoria(usuarioId, grupoId);
      if (!yaRecibio) {
        const puntos = config.puntosPorPrimeraVictoria;
        puntosPartido += puntos;
        movimientos.push({
          origen: 'rendimiento_victoria',
          monto: puntos,
          metadata: {},
          descripcion: 'Primera victoria del equipo',
        });
      }
    }

    // f) Aplicar techo maxPuntosPorPartido
    const puntosPartidoOriginal = puntosPartido;
    if (puntosPartido > config.maxPuntosPorPartido) {
      // Reducir proporcionalmente o simplemente cortar al máximo
      // Según spec: "Aplicar techo maxPuntosPorPartido (60) por jugador"
      // El exceso se pierde (no se registra)
      puntosPartido = config.maxPuntosPorPartido;
    }

    // g) Verificar límite semanal (150 pts/semana)
    const puntosSemana = await verificarLimiteSemanal(usuarioId);
    if (puntosSemana + puntosPartido > config.maxPuntosPorSemana) {
      // Warn: se registra pero avisamos que excede el límite semanal
      // Según spec: "Verificar límite semanal (150) - warn si excede"
      // Permitimos que se registre pero logueamos el aviso
      console.warn(`Usuario ${usuarioId} excede límite semanal: ${puntosSemana} + ${puntosPartido} > ${config.maxPuntosPorSemana}`);
    }

    // Registrar movimientos si hay puntos - aplicar techo simple (hard cap)
    if (puntosPartido > 0) {
      let puntosAcumulados = 0;
      for (const mov of movimientos) {
        // Aplicar techo: si ya llegamos al máximo, no dar más puntos
        let montoAjustado = mov.monto;
        if (puntosAcumulados >= config.maxPuntosPorPartido) {
          montoAjustado = 0;
        } else if (puntosAcumulados + mov.monto > config.maxPuntosPorPartido) {
          montoAjustado = config.maxPuntosPorPartido - puntosAcumulados;
        }

        puntosAcumulados += montoAjustado;

        // Solo registrar si hay puntos positivos
        if (montoAjustado > 0) {
          await registrarMovimiento({
            usuarioId,
            grupoId,
            partidoId,
            origen: mov.origen,
            monto: montoAjustado,
            metadata: mov.metadata,
            descripcion: mov.descripcion,
          });
        }
      }
      totalProcesados++;
      totalPuntosOtorgados += puntosPartido;
    }
  }

  // 13. Redistribución pozo casa: 30% excedente apuestas / jugadores
  // Obtener saldo de la casa después de resolver apuestas
  const casaPuntos = db.prepare('SELECT saldo FROM CasaPuntos WHERE id = 1').get();
  if (casaPuntos && casaPuntos.saldo > 0) {
    const excedente = casaPuntos.saldo;
    const montoRedistribuir = Math.floor(excedente * config.porcentajeCasaRendimiento);

    if (montoRedistribuir > 0 && totalProcesados > 0) {
      const porJugador = Math.floor(montoRedistribuir / totalProcesados);

      if (porJugador > 0) {
        for (const inscripcion of inscripciones) {
          const usuarioId = inscripcion.usuarioId;
          // Verificar que el usuario recibió puntos de rendimiento en este partido
          const tieneRendimiento = db.prepare(`
            SELECT 1 FROM MovimientosPuntos
            WHERE usuarioId = ? AND partidoId = ? AND origen LIKE 'rendimiento_%' AND monto > 0
          `).get(usuarioId, partidoId);

          if (tieneRendimiento) {
            await registrarMovimiento({
              usuarioId,
              grupoId,
              partidoId,
              origen: 'rendimiento_valoracion', // Usamos este origen para la redistribución
              monto: porJugador,
              metadata: { redistribucionCasa: true, excedenteTotal: excedente, porcentaje: config.porcentajeCasaRendimiento },
              descripcion: 'Redistribución 30% pozo casa',
            });
          }
        }
        // Actualizar saldo de la casa
        db.prepare('UPDATE CasaPuntos SET saldo = saldo - ?, actualizadoEn = ? WHERE id = 1')
          .run(montoRedistribuir, new Date().toISOString());
      }
    }
  }

  return { procesados: totalProcesados, totalPuntos: totalPuntosOtorgados };
}

module.exports = {
  obtenerConfig,
  verificarLimiteSemanal,
  verificarLimitePartido,
  registrarMovimiento,
  procesarRendimientoPartido,
};