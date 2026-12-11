const { db } = require('../config/db');
const partidosService = require('./partidosService');
const resultadosService = require('./resultadosService');
const usuariosService = require('./usuariosService');
const notificacionesInternasService = require('./notificacionesInternasService');
const { CAMPOS_HABILIDAD } = usuariosService;
const { K_RATING, PESOS_POSICION } = require('../constants/pesosPosicion');
const { calcularPromedioOlimpico } = require('../utils/promedioOlimpico');

function crearError(mensaje, status) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

function clamp(valor, minimo, maximo) {
  return Math.max(minimo, Math.min(maximo, valor));
}

function inicializarHabilidades(usuario, pesos, puntajeEscalado) {
  const totalPeso = Object.values(pesos).reduce((a, b) => a + b, 0);
  const inicializadas = {};
  for (const campo of CAMPOS_HABILIDAD) {
    const peso = pesos[campo] || 0;
    inicializadas[campo] = Math.round((puntajeEscalado * peso / totalPeso) * 100) / 100;
  }
  return inicializadas;
}

function procesarPartido(partidoId, elegibles) {
  const procesados = [];
  const saltados = [];

  for (const jugadorId of elegibles) {
    const puntajes = db
      .prepare('SELECT puntaje FROM RendimientosJugador WHERE partidoId = ? AND jugadorId = ?')
      .all(partidoId, jugadorId)
      .map((fila) => fila.puntaje);

    if (puntajes.length === 0) {
      saltados.push({ usuarioId: jugadorId, motivo: 'sin_votos' });
      continue;
    }

    const usuario = db
      .prepare(
        `SELECT velocidad, pegada, tocaPase, gambeta, marcaDefensa, fisico
         FROM Usuarios WHERE uid = ?`
      )
      .get(jugadorId);

    const inscripcion = db
      .prepare(
        `SELECT posicionPrincipal FROM Inscripciones
         WHERE partidoId = ? AND usuarioId = ? AND estado = 'anotado' AND tipo = 'titular'`
      )
      .get(partidoId, jugadorId);
    // Hay inscripciones legadas (previas a la validación de posición en anotarse)
    // con posicionPrincipal NULL: se saltean en vez de romper todo el cierre.
    const pesos = PESOS_POSICION[inscripcion?.posicionPrincipal];
    if (!pesos) {
      saltados.push({ usuarioId: jugadorId, motivo: 'sin_posicion' });
      continue;
    }

    const promedioOlimpico = calcularPromedioOlimpico(puntajes);
    const puntajeEscalado = promedioOlimpico * 10;

    // Check if user has missing skills
    const habilidadesFaltantes = CAMPOS_HABILIDAD.filter(campo => usuario[campo] == null);

    if (habilidadesFaltantes.length > 0) {
      // Initialize missing skills with position-weighted rating
      const inicializadas = inicializarHabilidades(usuario, pesos, puntajeEscalado);

      // Merge: keep existing, fill missing
      const baseHabilidades = {};
      for (const campo of CAMPOS_HABILIDAD) {
        baseHabilidades[campo] = usuario[campo] != null ? usuario[campo] : inicializadas[campo];
      }

      // Use baseHabilidades for ovrPrevio calculation
      const ovrPrevio = CAMPOS_HABILIDAD.reduce((suma, campo) => suma + baseHabilidades[campo], 0) / CAMPOS_HABILIDAD.length;

      // Apply delta to all skills (existing + initialized)
      const nuevosValores = {};
      const cambios = {};
      for (const campo of CAMPOS_HABILIDAD) {
        const delta = (K_RATING * pesos[campo] * (puntajeEscalado - ovrPrevio)) / 100;
        const nuevo = clamp(baseHabilidades[campo] + delta, 0, 100);
        nuevosValores[campo] = nuevo;
        cambios[campo] = Math.round((nuevo - baseHabilidades[campo]) * 1000) / 1000;
      }

      // Save to DB
      db.prepare(
        `UPDATE Usuarios SET
           velocidad = @velocidad, pegada = @pegada, tocaPase = @tocaPase,
           gambeta = @gambeta, marcaDefensa = @marcaDefensa, fisico = @fisico
         WHERE uid = @uid`
      ).run({ ...nuevosValores, uid: jugadorId });

      procesados.push({
        usuarioId: jugadorId,
        promedioOlimpico,
        ovrPrevio: Math.round(ovrPrevio * 10) / 10,
        cambios,
        inicializado: true,
        habilidadesInicializadas: habilidadesFaltantes,
      });
      continue;
    }

    // Normal Elo evolution for players with complete skills
    const ovrPrevio =
      CAMPOS_HABILIDAD.reduce((suma, campo) => suma + usuario[campo], 0) / CAMPOS_HABILIDAD.length;

    const nuevosValores = {};
    const cambios = {};
    for (const campo of CAMPOS_HABILIDAD) {
      const delta = (K_RATING * pesos[campo] * (puntajeEscalado - ovrPrevio)) / 100;
      const nuevo = clamp(usuario[campo] + delta, 0, 100);
      nuevosValores[campo] = nuevo;
      cambios[campo] = Math.round((nuevo - usuario[campo]) * 1000) / 1000;
    }

    db.prepare(
      `UPDATE Usuarios SET
         velocidad = @velocidad, pegada = @pegada, tocaPase = @tocaPase,
         gambeta = @gambeta, marcaDefensa = @marcaDefensa, fisico = @fisico
       WHERE uid = @uid`
    ).run({ ...nuevosValores, uid: jugadorId });

    procesados.push({
      usuarioId: jugadorId,
      promedioOlimpico,
      ovrPrevio: Math.round(ovrPrevio * 10) / 10,
      cambios,
    });
  }

  return { procesados, saltados };
}

async function cerrarVotacion(partidoId, grupoId) {
  const partido = await partidosService.obtenerPartido(partidoId, grupoId);
  if (!partido) throw crearError('Partido no encontrado', 404);
  if (partido.estado !== 'jugado') {
    throw crearError('El partido todavía no tiene resultado cargado', 400);
  }
  if (partido.votacionCerrada) {
    throw crearError('La votación de este partido ya está cerrada', 400);
  }

  const elegibles = await resultadosService.obtenerElegibles(partidoId);

  let resultadoCrudo;
  const ejecutar = db.transaction(() => {
    // El flip del flag es la fuente de verdad: si otra request concurrente ya lo
    // cerró, este UPDATE no afecta filas y se aborta antes de aplicar el rating
    // dos veces. El chequeo de arriba queda solo como fast path.
    const resultadoUpdate = db
      .prepare('UPDATE Partidos SET votacionCerrada = 1 WHERE id = ? AND votacionCerrada = 0')
      .run(partidoId);
    if (resultadoUpdate.changes === 0) {
      throw crearError('La votación de este partido ya está cerrada', 400);
    }
    resultadoCrudo = procesarPartido(partidoId, elegibles);
  });
  ejecutar();
  notificacionesInternasService.crearPorVotacionCerrada(partidoId, grupoId);

  const conNombre = async (item) => {
    const usuario = await usuariosService.obtenerUsuario(item.usuarioId);
    return { ...item, nombre: usuario?.nombre || 'Jugador' };
  };

  const procesados = await Promise.all(resultadoCrudo.procesados.map(conNombre));
  const saltados = await Promise.all(resultadoCrudo.saltados.map(conNombre));

  return { procesados, saltados };
}

const VENTANA_VOTACION_MS = 72 * 60 * 60 * 1000;

async function cerrarVotacionesVencidas() {
  const pendientes = db
    .prepare(
      `SELECT p.id as partidoId, p.grupoId, r.fechaCarga
       FROM Partidos p JOIN Resultados r ON r.partidoId = p.id
       WHERE p.estado = 'jugado' AND p.votacionCerrada = 0`
    )
    .all();

  const ahora = Date.now();
  for (const fila of pendientes) {
    const vencidoPorTiempo = ahora - new Date(fila.fechaCarga).getTime() >= VENTANA_VOTACION_MS;

    const elegibles = await resultadosService.obtenerElegibles(fila.partidoId);
    const votantes = new Set(
      db
        .prepare('SELECT DISTINCT votanteId FROM RendimientosJugador WHERE partidoId = ?')
        .all(fila.partidoId)
        .map((v) => v.votanteId)
    );
    const votaronTodos = elegibles.length > 0 && elegibles.every((id) => votantes.has(id));

    if (!vencidoPorTiempo && !votaronTodos) continue;

    try {
      await cerrarVotacion(fila.partidoId, fila.grupoId);
    } catch (error) {
      console.error(`Error cerrando votación vencida del partido ${fila.partidoId}:`, error.message);
    }
  }
}

async function calcularRatingPromedio(usuarioId, grupoId, anio) {
  const inicio = `${anio}-01-01`;
  const fin = `${anio}-12-31`;

  const rendimientos = db
    .prepare(
      `SELECT rj.puntaje
       FROM RendimientosJugador rj
       JOIN Partidos p ON rj.partidoId = p.id
       WHERE rj.jugadorId = ? AND p.grupoId = ? AND p.estado = 'jugado'
       AND p.fecha BETWEEN ? AND ?`
    )
    .all(usuarioId, grupoId, inicio, fin);

  if (rendimientos.length === 0) return null;

  const puntajes = rendimientos.map(r => r.puntaje).sort((a, b) => a - b);
  const recortados = puntajes.length > 4 ? puntajes.slice(1, -1) : puntajes;
  const suma = recortados.reduce((a, b) => a + b, 0);
  return (suma / recortados.length) * 10;
}

module.exports = { calcularPromedioOlimpico, cerrarVotacion, cerrarVotacionesVencidas, inicializarHabilidades, procesarPartido, calcularRatingPromedio };
