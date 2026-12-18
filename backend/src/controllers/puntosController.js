const rewardPointsService = require('../services/rewardPointsService');
const { db } = require('../config/db');

/**
 * GET /api/grupos/:grupoId/puntos/config
 * Obtiene la configuración de puntos del grupo
 */
async function obtenerConfig(req, res) {
  const { grupoId } = req.params;

  const config = await rewardPointsService.obtenerConfig(grupoId);

  res.json(config);
}

/**
 * PUT /api/grupos/:grupoId/puntos/config
 * Actualiza la configuración de puntos (solo admin)
 */
async function actualizarConfig(req, res) {
  const { grupoId } = req.params;
  const {
    puntosPorGol,
    puntosPorAsistencia,
    puntosPorMVP,
    puntosPorValoracionPromedio,
    puntosPorPrimeraVictoria,
    maxPuntosPorPartido,
    maxPuntosPorSemana,
    porcentajeCasaRendimiento,
    activo
  } = req.body;

  // Validar que al menos un campo válido se envía
  const camposValidos = [
    'puntosPorGol', 'puntosPorAsistencia', 'puntosPorMVP',
    'puntosPorValoracionPromedio', 'puntosPorPrimeraVictoria',
    'maxPuntosPorPartido', 'maxPuntosPorSemana',
    'porcentajeCasaRendimiento', 'activo'
  ];

  const hayCambios = camposValidos.some(campo => req.body[campo] !== undefined);
  if (!hayCambios) {
    return res.status(400).json({ error: 'No se proporcionaron campos válidos para actualizar' });
  }

  // Validar valores numéricos
  if (puntosPorGol !== undefined && (typeof puntosPorGol !== 'number' || puntosPorGol < 0)) {
    return res.status(400).json({ error: 'puntosPorGol debe ser un número positivo' });
  }
  if (puntosPorAsistencia !== undefined && (typeof puntosPorAsistencia !== 'number' || puntosPorAsistencia < 0)) {
    return res.status(400).json({ error: 'puntosPorAsistencia debe ser un número positivo' });
  }
  if (puntosPorMVP !== undefined && (typeof puntosPorMVP !== 'number' || puntosPorMVP < 0)) {
    return res.status(400).json({ error: 'puntosPorMVP debe ser un número positivo' });
  }
  if (puntosPorValoracionPromedio !== undefined && (typeof puntosPorValoracionPromedio !== 'number' || puntosPorValoracionPromedio < 0)) {
    return res.status(400).json({ error: 'puntosPorValoracionPromedio debe ser un número positivo' });
  }
  if (puntosPorPrimeraVictoria !== undefined && (typeof puntosPorPrimeraVictoria !== 'number' || puntosPorPrimeraVictoria < 0)) {
    return res.status(400).json({ error: 'puntosPorPrimeraVictoria debe ser un número positivo' });
  }
  if (maxPuntosPorPartido !== undefined && (typeof maxPuntosPorPartido !== 'number' || maxPuntosPorPartido < 0)) {
    return res.status(400).json({ error: 'maxPuntosPorPartido debe ser un número positivo' });
  }
  if (maxPuntosPorSemana !== undefined && (typeof maxPuntosPorSemana !== 'number' || maxPuntosPorSemana < 0)) {
    return res.status(400).json({ error: 'maxPuntosPorSemana debe ser un número positivo' });
  }
  if (porcentajeCasaRendimiento !== undefined && (typeof porcentajeCasaRendimiento !== 'number' || porcentajeCasaRendimiento < 0 || porcentajeCasaRendimiento > 1)) {
    return res.status(400).json({ error: 'porcentajeCasaRendimiento debe ser un número entre 0 y 1' });
  }
  if (activo !== undefined && (typeof activo !== 'number' || (activo !== 0 && activo !== 1))) {
    return res.status(400).json({ error: 'activo debe ser 0 o 1' });
  }

  const now = new Date().toISOString();

  const updates = [];
  const params = [];

  if (puntosPorGol !== undefined) { updates.push('puntosPorGol = ?'); params.push(puntosPorGol); }
  if (puntosPorAsistencia !== undefined) { updates.push('puntosPorAsistencia = ?'); params.push(puntosPorAsistencia); }
  if (puntosPorMVP !== undefined) { updates.push('puntosPorMVP = ?'); params.push(puntosPorMVP); }
  if (puntosPorValoracionPromedio !== undefined) { updates.push('puntosPorValoracionPromedio = ?'); params.push(puntosPorValoracionPromedio); }
  if (puntosPorPrimeraVictoria !== undefined) { updates.push('puntosPorPrimeraVictoria = ?'); params.push(puntosPorPrimeraVictoria); }
  if (maxPuntosPorPartido !== undefined) { updates.push('maxPuntosPorPartido = ?'); params.push(maxPuntosPorPartido); }
  if (maxPuntosPorSemana !== undefined) { updates.push('maxPuntosPorSemana = ?'); params.push(maxPuntosPorSemana); }
  if (porcentajeCasaRendimiento !== undefined) { updates.push('porcentajeCasaRendimiento = ?'); params.push(porcentajeCasaRendimiento); }
  if (activo !== undefined) { updates.push('activo = ?'); params.push(activo); }

  updates.push('actualizadoEn = ?');
  params.push(now);

  const query = `UPDATE ConfiguracionPuntos SET ${updates.join(', ')} WHERE id = 1`;

  db.prepare(query).run(...params);

  // Devolver configuración actualizada
  const config = await rewardPointsService.obtenerConfig(grupoId);
  res.json(config);
}

/**
 * GET /api/grupos/:grupoId/puntos/movimientos
 * Obtiene los movimientos de puntos del usuario autenticado (paginado, con filtros)
 */
async function obtenerMovimientos(req, res) {
  const { grupoId } = req.params;
  const usuarioId = req.usuario.uid;

  // Parámetros de paginación
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;

  // Filtros
  const origen = req.query.origen;
  const fechaDesde = req.query.fechaDesde;
  const fechaHasta = req.query.fechaHasta;

  let whereClause = 'WHERE usuarioId = ? AND grupoId = ?';
  const params = [usuarioId, grupoId];

  if (origen) {
    whereClause += ' AND origen = ?';
    params.push(origen);
  }
  if (fechaDesde) {
    whereClause += ' AND fecha >= ?';
    params.push(fechaDesde);
  }
  if (fechaHasta) {
    whereClause += ' AND fecha <= ?';
    params.push(fechaHasta);
  }

  // Obtener total
  const totalResult = db.prepare(`
    SELECT COUNT(*) as total FROM MovimientosPuntos ${whereClause}
  `).get(...params);

  const total = totalResult.total;

  // Obtener movimientos
  const movimientos = db.prepare(`
    SELECT id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, metadata, descripcion, fecha
    FROM MovimientosPuntos
    ${whereClause}
    ORDER BY fecha DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  // Parsear metadata JSON
  const movimientosConMetadata = movimientos.map(m => ({
    ...m,
    metadata: m.metadata ? JSON.parse(m.metadata) : null
  }));

  res.json({
    movimientos: movimientosConMetadata,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  });
}

/**
 * GET /api/grupos/:grupoId/puntos/movimientos/:usuarioId
 * Obtiene los movimientos de puntos de un usuario específico (solo admin)
 */
async function obtenerMovimientosUsuario(req, res) {
  const { grupoId, usuarioId: targetUsuarioId } = req.params;
  const requestingUserId = req.usuario.uid;

  // Verificar que el usuario objetivo pertenece al grupo
  const membresia = db.prepare(`
    SELECT 1 FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?
  `).get(grupoId, targetUsuarioId);

  if (!membresia) {
    return res.status(404).json({ error: 'Usuario no encontrado en este grupo' });
  }

  // Parámetros de paginación
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;

  // Filtros
  const origen = req.query.origen;
  const fechaDesde = req.query.fechaDesde;
  const fechaHasta = req.query.fechaHasta;

  let whereClause = 'WHERE usuarioId = ? AND grupoId = ?';
  const params = [targetUsuarioId, grupoId];

  if (origen) {
    whereClause += ' AND origen = ?';
    params.push(origen);
  }
  if (fechaDesde) {
    whereClause += ' AND fecha >= ?';
    params.push(fechaDesde);
  }
  if (fechaHasta) {
    whereClause += ' AND fecha <= ?';
    params.push(fechaHasta);
  }

  // Obtener total
  const totalResult = db.prepare(`
    SELECT COUNT(*) as total FROM MovimientosPuntos ${whereClause}
  `).get(...params);

  const total = totalResult.total;

  // Obtener movimientos
  const movimientos = db.prepare(`
    SELECT id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, metadata, descripcion, fecha
    FROM MovimientosPuntos
    ${whereClause}
    ORDER BY fecha DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  // Parsear metadata JSON
  const movimientosConMetadata = movimientos.map(m => ({
    ...m,
    metadata: m.metadata ? JSON.parse(m.metadata) : null
  }));

  res.json({
    movimientos: movimientosConMetadata,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  });
}

/**
 * GET /api/grupos/:grupoId/puntos/ranking
 * Obtiene el ranking de puntos por rendimiento (semana/mes/total)
 */
async function obtenerRanking(req, res) {
  const { grupoId } = req.params;
  const periodo = req.query.periodo || 'total';

  if (!['semana', 'mes', 'total'].includes(periodo)) {
    return res.status(400).json({ error: 'Período inválido. Use: semana, mes o total' });
  }

  let fechaLimite = null;
  if (periodo === 'semana') {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - 7);
    fechaLimite = fecha.toISOString();
  } else if (periodo === 'mes') {
    const fecha = new Date();
    fecha.setMonth(fecha.getMonth() - 1);
    fechaLimite = fecha.toISOString();
  }

  let whereFecha = '';
  const params = [grupoId];

  if (fechaLimite) {
    whereFecha = 'AND mp.fecha >= ?';
    params.push(fechaLimite);
  }

  const ranking = db.prepare(`
    SELECT
      u.uid as usuarioId,
      u.nombre,
      COALESCE(SUM(CASE WHEN mp.monto > 0 AND mp.origen LIKE 'rendimiento_%' THEN mp.monto ELSE 0 END), 0) as puntosRendimiento,
      COALESCE(SUM(CASE WHEN mp.monto > 0 AND mp.origen LIKE 'apuesta_%' THEN mp.monto ELSE 0 END), 0) as puntosApuestas,
      COALESCE(SUM(CASE WHEN mp.monto < 0 AND mp.origen = 'premio_compra' THEN mp.monto ELSE 0 END), 0) as puntosGastadosPremios,
      up.saldo as saldoActual
    FROM UsuariosGrupos ug
    JOIN Usuarios u ON ug.usuarioId = u.uid
    LEFT JOIN MovimientosPuntos mp ON mp.usuarioId = u.uid AND mp.grupoId = ? ${whereFecha}
    LEFT JOIN UsuarioPuntos up ON up.usuarioId = u.uid
    WHERE ug.grupoId = ?
    GROUP BY u.uid, u.nombre, up.saldo
    ORDER BY puntosRendimiento DESC, u.nombre ASC
  `).all(...params, grupoId);

  // Agregar posición
  const rankingConPosicion = ranking.map((r, index) => ({
    ...r,
    posicion: index + 1
  }));

  res.json({ ranking: rankingConPosicion, periodo });
}

/**
 * GET /api/grupos/:grupoId/puntos/estadisticas
 * Obtiene estadísticas del usuario autenticado
 */
async function obtenerEstadisticas(req, res) {
  const { grupoId } = req.params;
  const usuarioId = req.usuario.uid;

  // Obtener totales desde UsuarioPuntos
  const usuarioPuntos = db.prepare(`
    SELECT saldo, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios, ultimaActualizacionRendimiento
    FROM UsuarioPuntos WHERE usuarioId = ?
  `).get(usuarioId);

  if (!usuarioPuntos) {
    return res.status(404).json({ error: 'Usuario no encontrado en el sistema de puntos' });
  }

  // Obtener desglose por tipo de origen (solo del grupo actual)
  const desglose = db.prepare(`
    SELECT origen, SUM(CASE WHEN monto > 0 THEN monto ELSE 0 END) as totalGanado, SUM(CASE WHEN monto < 0 THEN monto ELSE 0 END) as totalGastado, COUNT(*) as cantidad
    FROM MovimientosPuntos
    WHERE usuarioId = ? AND grupoId = ?
    GROUP BY origen
    ORDER BY origen
  `).all(usuarioId, grupoId);

  // Convertir a objeto
  const desgloseObj = {};
  const todosLosOrigenes = [
    'inicial', 'apuesta_ganada', 'apuesta_perdida', 'apuesta_reembolso',
    'rendimiento_gol', 'rendimiento_asistencia', 'rendimiento_mvp',
    'rendimiento_valoracion', 'rendimiento_victoria',
    'premio_compra', 'premio_reembolso', 'admin_ajuste'
  ];

  for (const origen of todosLosOrigenes) {
    const d = desglose.find(x => x.origen === origen);
    desgloseObj[origen] = {
      totalGanado: d ? d.totalGanado : 0,
      totalGastado: d ? Math.abs(d.totalGastado) : 0,
      cantidad: d ? d.cantidad : 0
    };
  }

  res.json({
    totalRendimiento: usuarioPuntos.totalGanadoRendimiento,
    totalApuestas: usuarioPuntos.totalGanadoApuestas,
    totalGastadoPremios: usuarioPuntos.totalGastadoPremios,
    saldoActual: usuarioPuntos.saldo,
    ultimaActualizacionRendimiento: usuarioPuntos.ultimaActualizacionRendimiento,
    desglose: desgloseObj
  });
}

module.exports = {
  obtenerConfig,
  actualizarConfig,
  obtenerMovimientos,
  obtenerMovimientosUsuario,
  obtenerRanking,
  obtenerEstadisticas,
};