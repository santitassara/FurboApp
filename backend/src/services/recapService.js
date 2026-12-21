const { db } = require('../config/db');
const apuestasService = require('./apuestasService');
const { calcularPromedioOlimpico } = require('../utils/promedioOlimpico');

const DOS_SEMANAS_MS = 14 * 24 * 60 * 60 * 1000;
const MIN_APUESTAS_RESUELTAS = 3;
const MIN_PJ_PROMEDIO_GOL = 5;

// Rango [desde, hasta) de una temporada. Las fechas se guardan como ISO 8601, así que
// la comparación de strings sirve y no se pierden los partidos del 31/12 con hora.
function rangoTemporada(anio) {
  return { desde: `${anio}-01-01`, hasta: `${anio + 1}-01-01` };
}

// En enero el recap muestra la temporada que acaba de terminar.
function temporadaDelRecap(hoy = new Date()) {
  return hoy.getMonth() === 0 ? hoy.getFullYear() - 1 : hoy.getFullYear();
}

// ---------------------------------------------------------------------------
// Contexto: todo lo que pasó en los partidos JUGADOS del grupo en un rango.
// Se calcula en JS para que todas las estadísticas usen la misma definición de
// "jugó", "MVP", etc. y no haya queries que se contradigan entre sí.
// ---------------------------------------------------------------------------

function construirContexto(grupoId, rango) {
  const filtroFecha = rango ? ' AND p.fecha >= ? AND p.fecha < ?' : '';
  const params = rango ? [grupoId, rango.desde, rango.hasta] : [grupoId];
  const base = `FROM Partidos p WHERE p.grupoId = ? AND p.estado = 'jugado'${filtroFecha}`;
  const subPartidos = `SELECT p.id ${base}`;

  const partidos = db
    .prepare(`SELECT p.id, p.fecha, p.numero, p.rival, p.cupoTitulares ${base} ORDER BY p.fecha ASC`)
    .all(...params);

  const inscripciones = db
    .prepare(
      `SELECT partidoId, usuarioId, tipo, linea, posicionPrincipal FROM Inscripciones
       WHERE estado = 'anotado' AND usuarioId IS NOT NULL AND partidoId IN (${subPartidos})`
    )
    .all(...params);

  const goles = db
    .prepare(`SELECT partidoId, usuarioId, asistenciaUsuarioId, enContra FROM Goles WHERE partidoId IN (${subPartidos})`)
    .all(...params);

  const votosMvp = db
    .prepare(
      `SELECT partidoId, jugadorId, invitadoId, COUNT(*) as votos FROM VotosMvp
       WHERE partidoId IN (${subPartidos})
       GROUP BY partidoId, jugadorId, invitadoId`
    )
    .all(...params);

  const resultados = db
    .prepare(`SELECT partidoId, jugadorDestacadoId FROM Resultados WHERE partidoId IN (${subPartidos})`)
    .all(...params);

  const rendimientos = db
    .prepare(
      `SELECT partidoId, jugadorId, puntaje FROM RendimientosJugador
       WHERE jugadorId IS NOT NULL AND partidoId IN (${subPartidos})`
    )
    .all(...params);

  const sanciones = db
    .prepare(
      `SELECT partidoId, usuarioId, motivo FROM SancionesPartido
       WHERE usuarioId IS NOT NULL AND partidoId IN (${subPartidos})`
    )
    .all(...params);

  const nombres = new Map(db.prepare('SELECT uid, nombre FROM Usuarios').all().map((u) => [u.uid, u.nombre]));

  return calcularStats({ partidos, inscripciones, goles, votosMvp, resultados, rendimientos, sanciones, nombres });
}

// MVP oficial de cada partido, con la misma regla que la pantalla del resultado
// (resultadosService.obtenerResultado): si el admin eligió figura, esa manda; si no, los
// más votados (empate = MVP compartido). Votos a invitados cuentan para el máximo pero no
// le dan el MVP a ningún usuario.
function calcularMvpsPorPartido(votosMvp, resultados) {
  const destacado = new Map(
    resultados.filter((r) => r.jugadorDestacadoId).map((r) => [r.partidoId, r.jugadorDestacadoId])
  );
  const votosPorPartido = new Map();
  for (const v of votosMvp) {
    if (!votosPorPartido.has(v.partidoId)) votosPorPartido.set(v.partidoId, []);
    votosPorPartido.get(v.partidoId).push(v);
  }

  const mvps = new Map(); // partidoId -> [uid]
  for (const partidoId of new Set([...destacado.keys(), ...votosPorPartido.keys()])) {
    if (destacado.has(partidoId)) {
      mvps.set(partidoId, [destacado.get(partidoId)]);
      continue;
    }
    const filas = votosPorPartido.get(partidoId) || [];
    const max = Math.max(0, ...filas.map((f) => f.votos));
    if (max === 0) continue;
    const ganadores = filas.filter((f) => f.votos === max && f.jugadorId).map((f) => f.jugadorId);
    if (ganadores.length) mvps.set(partidoId, ganadores);
  }
  return mvps;
}

function calcularStats({ partidos, inscripciones, goles, votosMvp, resultados, rendimientos, sanciones, nombres }) {
  const jugadores = new Map();
  const jugador = (uid) => {
    if (!jugadores.has(uid)) {
      jugadores.set(uid, {
        usuarioId: uid,
        nombre: nombres.get(uid) || 'Jugador',
        partidosJugados: new Set(),
        partidosTitular: new Set(),
        goles: 0,
        asistencias: 0,
        mvps: 0,
        sanciones: [],
        puntajesPorPartido: new Map(),
        lineas: new Map(),
        golesPorPartido: new Map(),
        asistenciasPorPartido: new Map(),
        mvpPartidos: new Set(),
      });
    }
    return jugadores.get(uid);
  };
  const sumar = (mapa, clave) => mapa.set(clave, (mapa.get(clave) || 0) + 1);

  // Jugó = titular anotado en un partido jugado (con o sin equipo asignado: hay partidos
  // donde no se armaron equipos en la app), o aparece en el resultado (gol/asistencia/nota/MVP).
  for (const i of inscripciones) {
    if (i.tipo !== 'titular') continue;
    const j = jugador(i.usuarioId);
    j.partidosJugados.add(i.partidoId);
    j.partidosTitular.add(i.partidoId);
    const linea = i.linea || i.posicionPrincipal;
    if (linea) sumar(j.lineas, linea);
  }

  for (const g of goles) {
    if (g.enContra) continue;
    if (g.usuarioId) {
      const j = jugador(g.usuarioId);
      j.goles++;
      j.partidosJugados.add(g.partidoId);
      sumar(j.golesPorPartido, g.partidoId);
    }
    if (g.asistenciaUsuarioId) {
      const j = jugador(g.asistenciaUsuarioId);
      j.asistencias++;
      j.partidosJugados.add(g.partidoId);
      sumar(j.asistenciasPorPartido, g.partidoId);
    }
  }

  for (const r of rendimientos) {
    const j = jugador(r.jugadorId);
    j.partidosJugados.add(r.partidoId);
    if (!j.puntajesPorPartido.has(r.partidoId)) j.puntajesPorPartido.set(r.partidoId, []);
    j.puntajesPorPartido.get(r.partidoId).push(r.puntaje);
  }

  for (const [partidoId, uids] of calcularMvpsPorPartido(votosMvp, resultados)) {
    for (const uid of uids) {
      const j = jugador(uid);
      j.mvps++;
      j.mvpPartidos.add(partidoId);
      j.partidosJugados.add(partidoId);
    }
  }

  for (const s of sanciones) {
    jugador(s.usuarioId).sanciones.push({ partidoId: s.partidoId, motivo: s.motivo });
  }

  const total = partidos.length;
  for (const j of jugadores.values()) {
    j.pj = j.partidosJugados.size;
    j.pjTitular = j.partidosTitular.size;

    // Nota del partido = promedio olímpico (igual que la pantalla del resultado, escala 1-10);
    // rating de la temporada = promedio de esas notas.
    const notas = [...j.puntajesPorPartido.values()].map((p) => calcularPromedioOlimpico(p));
    j.rating = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;

    let racha = 0;
    let rachaMax = 0;
    let rachaFin = -1;
    partidos.forEach((p, idx) => {
      racha = j.partidosJugados.has(p.id) ? racha + 1 : 0;
      if (racha > rachaMax) {
        rachaMax = racha;
        rachaFin = idx;
      }
    });
    j.rachaMax = rachaMax;
    j.rachaDesde = rachaMax > 0 ? rachaFin - rachaMax + 1 : -1;
    j.rachaHasta = rachaFin;
    j.asistenciaPct = total > 0 ? Math.round((j.pj / total) * 100) : 0;
  }

  return { partidos, jugadores };
}

// ---------------------------------------------------------------------------
// Rankings
// ---------------------------------------------------------------------------

function participantes(ctx) {
  return [...ctx.jugadores.values()].filter((j) => j.pj > 0);
}

// "Top X%" real dentro del grupo: cuántos tienen igual o más que yo sobre el total de
// jugadores que participaron (si todos empatan da 100%, no un falso "Top 10%").
// null si el valor propio es 0.
function topPorcentaje(lista, valorDe, uid) {
  const yo = lista.find((j) => j.usuarioId === uid);
  if (!yo || lista.length === 0) return null;
  const mio = valorDe(yo);
  if (mio == null || mio <= 0) return null;
  const igualOMejor = lista.filter((j) => (valorDe(j) ?? -Infinity) >= mio).length;
  return Math.max(1, Math.ceil((igualOMejor / lista.length) * 100));
}

function lider(lista, comparar, valor) {
  const primero = [...lista].sort(comparar)[0];
  if (!primero || !(valor(primero) > 0)) return null;
  return primero;
}

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre);

function resumenJugador(j) {
  return {
    usuarioId: j.usuarioId,
    nombre: j.nombre,
    pj: j.pj,
    goles: j.goles,
    asistencias: j.asistencias,
    mvps: j.mvps,
    rating: j.rating != null ? Number(j.rating.toFixed(1)) : null,
  };
}

function calcularRankingApuestas(grupoId, anio, uids) {
  return uids
    .map((uid) => ({ usuarioId: uid, r: apuestasService.obtenerResumenApuestasUsuario(grupoId, anio, uid) }))
    .filter(({ r }) => r.ganadas + r.perdidas >= MIN_APUESTAS_RESUELTAS);
}

function calcularPremios(ctx, rankingApuestas) {
  const lista = participantes(ctx);
  const total = ctx.partidos.length;

  const pichichi = lider(lista, (a, b) => b.goles - a.goles || a.pj - b.pj || porNombre(a, b), (j) => j.goles);
  const asistidor = lider(
    lista,
    (a, b) => b.asistencias - a.asistencias || a.pj - b.pj || porNombre(a, b),
    (j) => j.asistencias
  );
  const mvp = lider(
    lista,
    (a, b) => b.mvps - a.mvps || (b.rating || 0) - (a.rating || 0) || porNombre(a, b),
    (j) => j.mvps
  );
  const motor = lider(lista, (a, b) => b.pj - a.pj || b.rachaMax - a.rachaMax || porNombre(a, b), (j) => j.pj);

  const minPjRating = Math.max(1, Math.ceil(total / 3));
  const consistencia = lider(
    lista.filter((j) => j.rating != null && j.pj >= minPjRating),
    (a, b) => b.rating - a.rating || b.pj - a.pj || porNombre(a, b),
    (j) => j.rating
  );

  const promedioGol = lider(
    lista.filter((j) => j.pj >= MIN_PJ_PROMEDIO_GOL),
    (a, b) => b.goles / b.pj - a.goles / a.pj || b.goles - a.goles || porNombre(a, b),
    (j) => j.goles
  );

  const ironman = total > 0 ? lista.filter((j) => j.pj === total).sort(porNombre)[0] || null : null;

  let apostador = null;
  const mejorApostador = [...rankingApuestas].sort(
    (a, b) => b.r.porcentajeAcierto - a.r.porcentajeAcierto || b.r.puntosNetos - a.r.puntosNetos
  )[0];
  if (mejorApostador && mejorApostador.r.ganadas > 0) {
    apostador = {
      usuarioId: mejorApostador.usuarioId,
      nombre: ctx.jugadores.get(mejorApostador.usuarioId)?.nombre || 'Jugador',
      porcentajeAcierto: mejorApostador.r.porcentajeAcierto,
      ganadas: mejorApostador.r.ganadas,
    };
  }

  const premio = (j, extra) => (j ? { ...resumenJugador(j), ...extra } : null);
  return {
    pichichi: premio(pichichi, { titulo: 'Pichichi', emoji: '🏆', descripcion: 'Máximo goleador de la temporada' }),
    asistidor: premio(asistidor, { titulo: 'Mejor Asistidor', emoji: '🎯', descripcion: 'Más asistencias de la temporada' }),
    mvp: premio(mvp, { titulo: 'MVP King', emoji: '⭐', descripcion: 'Más veces MVP' }),
    motor: premio(motor, {
      asistenciaPct: motor?.asistenciaPct,
      titulo: 'El Motor',
      emoji: '⚡',
      descripcion: 'Mejor % de asistencia',
    }),
    consistencia: premio(consistencia, { titulo: 'Mr. Consistencia', emoji: '📊', descripcion: 'Mejor rating promedio' }),
    promedioGol: premio(promedioGol, {
      titulo: 'Eficiencia Letal',
      emoji: '🥅',
      descripcion: `Mejor promedio goles/partido (min. ${MIN_PJ_PROMEDIO_GOL} PJ)`,
    }),
    ironman: premio(ironman, { titulo: 'Iron Man', emoji: '🛡️', descripcion: 'Jugó todos los partidos de la temporada' }),
    apostador: apostador
      ? {
          ...apostador,
          titulo: 'Apuestas King',
          emoji: '🃏',
          descripcion: `Mejor % de acierto (min. ${MIN_APUESTAS_RESUELTAS} apuestas)`,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Mi temporada
// ---------------------------------------------------------------------------

function calcularMiEstadistica(ctx, ctxHistorico, usuarioId) {
  const total = ctx.partidos.length;
  const yo = ctx.jugadores.get(usuarioId);
  const lista = participantes(ctx);

  const historico = ctxHistorico.jugadores.get(usuarioId);
  const temporadas = new Set(
    historico ? ctxHistorico.partidos.filter((p) => historico.partidosJugados.has(p.id)).map((p) => p.fecha.slice(0, 4)) : []
  );
  const sinSanciones = lista.filter((j) => j.sanciones.length === 0).length;

  return {
    pj: yo?.pj || 0,
    pjTitular: yo?.pjTitular || 0,
    goles: yo?.goles || 0,
    asistencias: yo?.asistencias || 0,
    mvps: yo?.mvps || 0,
    rating: yo?.rating != null ? yo.rating.toFixed(1) : '0.0',
    sanciones: yo?.sanciones.length || 0,
    rachaMax: yo?.rachaMax || 0,
    asistenciaPct: total > 0 ? Math.round(((yo?.pj || 0) / total) * 100) : 0,
    temporadas: temporadas.size,
    totalPartidosHistoricos: historico?.pj || 0,
    grupoSinSancionesPct: lista.length ? Math.round((sinSanciones / lista.length) * 100) : 100,
    percentiles: {
      pj: topPorcentaje(lista, (j) => j.pj, usuarioId),
      rachaMax: topPorcentaje(lista, (j) => j.rachaMax, usuarioId),
      goles: topPorcentaje(lista, (j) => j.goles, usuarioId),
      asistencias: topPorcentaje(lista, (j) => j.asistencias, usuarioId),
      mvps: topPorcentaje(lista, (j) => j.mvps, usuarioId),
      rating: topPorcentaje(lista, (j) => j.rating, usuarioId),
      titular: topPorcentaje(lista, (j) => (j.pj ? j.pjTitular / j.pj : 0), usuarioId),
    },
  };
}

// Línea de tiempo con hechos reales de la temporada del usuario (sin relleno inventado).
function calcularTimeline(ctx, usuarioId) {
  const yo = ctx.jugadores.get(usuarioId);
  const total = ctx.partidos.length;
  if (!yo || yo.pj === 0 || total === 0) return [];

  const indice = new Map(ctx.partidos.map((p, idx) => [p.id, idx]));
  const resumenPartido = (idx) => {
    const p = ctx.partidos[idx];
    return {
      jornada: idx + 1,
      fecha: p.fecha,
      rival: p.rival || null,
      goles: yo.golesPorPartido.get(p.id) || 0,
      asistencias: yo.asistenciasPorPartido.get(p.id) || 0,
      mvp: yo.mvpPartidos.has(p.id),
      titular: yo.partidosTitular.has(p.id),
      jugo: yo.partidosJugados.has(p.id),
    };
  };

  const jugadosIdx = ctx.partidos.map((p, idx) => (yo.partidosJugados.has(p.id) ? idx : -1)).filter((i) => i >= 0);
  const eventos = [{ tipo: 'debut', ...resumenPartido(jugadosIdx[0]) }];

  let mejorIdx = -1;
  let mejorPuntos = 0;
  for (const idx of jugadosIdx) {
    const r = resumenPartido(idx);
    const puntos = r.goles * 2 + r.asistencias + (r.mvp ? 2 : 0);
    if (puntos > mejorPuntos) {
      mejorPuntos = puntos;
      mejorIdx = idx;
    }
  }
  if (mejorIdx >= 0) eventos.push({ tipo: 'figura', ...resumenPartido(mejorIdx) });

  if (yo.rachaMax >= 2) {
    eventos.push({ tipo: 'racha', ...resumenPartido(yo.rachaHasta), valor: yo.rachaMax, desdeJornada: yo.rachaDesde + 1 });
  }

  for (const s of yo.sanciones) {
    const idx = indice.get(s.partidoId);
    if (idx != null) eventos.push({ tipo: 'sancion', ...resumenPartido(idx), motivo: s.motivo });
  }

  eventos.push({ tipo: 'final', ...resumenPartido(total - 1) });

  const ordenTipo = ['debut', 'figura', 'racha', 'sancion', 'final'];
  return eventos
    .map((e) => ({ ...e, minuto: Math.max(1, Math.round((e.jornada / total) * 90)) }))
    .sort((a, b) => a.jornada - b.jornada || ordenTipo.indexOf(a.tipo) - ordenTipo.indexOf(b.tipo));
}

// ---------------------------------------------------------------------------
// Equipo ideal (arquero + 2-3-1) y tipo de fútbol
// ---------------------------------------------------------------------------

const LINEA_A_POSICION = {
  arquero: 'POR',
  defensa: 'DEF',
  defensor: 'DEF',
  medio: 'MED',
  mediocampista: 'MED',
  delantero: 'DEL',
};
const SLOTS_EQUIPO_IDEAL = [
  { posicion: 'POR', cantidad: 1 },
  { posicion: 'DEF', cantidad: 2 },
  { posicion: 'MED', cantidad: 3 },
  { posicion: 'DEL', cantidad: 1 },
];
const ORDEN_POSICIONES = SLOTS_EQUIPO_IDEAL.map((s) => s.posicion);

function posicionPreferida(j) {
  const [linea] = [...j.lineas.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  return LINEA_A_POSICION[linea] || null;
}

function calcularEquipoIdeal(ctx) {
  const minPj = Math.max(1, Math.ceil(ctx.partidos.length / 4));
  const aporte = (j) => (j.goles + j.asistencias + j.mvps * 2) / Math.max(j.pj, 1);
  const candidatos = participantes(ctx)
    .filter((j) => j.pj >= minPj)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || aporte(b) - aporte(a) || b.pj - a.pj || porNombre(a, b));

  const elegidos = new Set();
  const titulares = [];
  // Primero cada puesto con quien lo juega habitualmente; después se completa con los mejores restantes.
  for (const pasada of ['preferida', 'resto']) {
    for (const slot of SLOTS_EQUIPO_IDEAL) {
      const ocupados = titulares.filter((t) => t.posicion === slot.posicion).length;
      for (let n = ocupados; n < slot.cantidad; n++) {
        const pool = candidatos.filter((j) => !elegidos.has(j.usuarioId));
        let pick;
        if (pasada === 'preferida') pick = pool.find((j) => posicionPreferida(j) === slot.posicion);
        else if (slot.posicion === 'DEL') pick = [...pool].sort((a, b) => b.goles - a.goles)[0];
        else pick = pool[0];
        if (!pick) break;
        elegidos.add(pick.usuarioId);
        titulares.push({ posicion: slot.posicion, ...resumenJugador(pick) });
      }
    }
  }

  titulares.sort((a, b) => ORDEN_POSICIONES.indexOf(a.posicion) - ORDEN_POSICIONES.indexOf(b.posicion));
  return { formacion: '2-3-1', titulares };
}

function calcularTipoFutbol(partidos, modo) {
  const tipos = { futbol5: 0, futbol7: 0, futbol11: 0 };
  for (const p of partidos) {
    const porEquipo = modo === 'plantel' ? p.cupoTitulares : Math.round(p.cupoTitulares / 2);
    if (porEquipo <= 6) tipos.futbol5++;
    else if (porEquipo <= 9) tipos.futbol7++;
    else tipos.futbol11++;
  }
  return tipos;
}

function calcularLogros(miEstadistica, apuestas, premios, usuarioId, totalPartidos) {
  return [
    {
      id: 'pichichi',
      nombre: 'Pichichi de la Temporada',
      descripcion: 'Máximo goleador del grupo en la temporada',
      icono: '🏆',
      desbloqueado: premios.pichichi?.usuarioId === usuarioId,
    },
    {
      id: 'diez_goles',
      nombre: '10+ Goles',
      descripcion: 'Marcaste 10+ goles en la temporada',
      icono: '🥅',
      desbloqueado: miEstadistica.goles >= 10,
      progreso: miEstadistica.goles,
      objetivo: 10,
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
      id: 'ironman',
      nombre: 'Iron Man',
      descripcion: 'Jugaste todos los partidos de la temporada',
      icono: '🛡️',
      desbloqueado: totalPartidos > 0 && miEstadistica.pj === totalPartidos,
      progreso: miEstadistica.pj,
      objetivo: totalPartidos,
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
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

async function obtenerRecapTemporada(grupoId, temporada, usuarioId) {
  const anio = temporada || temporadaDelRecap();
  const rango = rangoTemporada(anio);
  const ctx = construirContexto(grupoId, rango);
  const ctxHistorico = construirContexto(grupoId, null);
  const modo = db.prepare('SELECT modo FROM Grupos WHERE id = ?').get(grupoId)?.modo || 'convocatoria';

  const totalGoles = db
    .prepare(
      `SELECT COUNT(*) as total FROM Goles g JOIN Partidos p ON g.partidoId = p.id
       WHERE p.grupoId = ? AND p.estado = 'jugado' AND g.enContra = 0 AND p.fecha >= ? AND p.fecha < ?`
    )
    .get(grupoId, rango.desde, rango.hasta).total;

  const rankingApuestas = calcularRankingApuestas(grupoId, anio, participantes(ctx).map((j) => j.usuarioId));
  const premios = calcularPremios(ctx, rankingApuestas);
  const miEstadistica = calcularMiEstadistica(ctx, ctxHistorico, usuarioId);

  const resumenApuestas = apuestasService.obtenerResumenApuestasUsuario(grupoId, anio, usuarioId);
  const apuestas = {
    ...resumenApuestas,
    apuestasGanadas: resumenApuestas.ganadas,
    apuestasResueltas: resumenApuestas.ganadas + resumenApuestas.perdidas,
    winRate: resumenApuestas.porcentajeAcierto,
    percentil: topPorcentaje(
      rankingApuestas.map(({ usuarioId: uid, r }) => ({ usuarioId: uid, v: r.porcentajeAcierto })),
      (x) => x.v,
      usuarioId
    ),
  };

  const totalPartidos = ctx.partidos.length;
  return {
    temporada: anio,
    grupoId,
    usuarioId,
    statsGenerales: {
      totalPartidos,
      totalGoles,
      promedioGoles: totalPartidos > 0 ? (totalGoles / totalPartidos).toFixed(1) : '0.0',
    },
    premios,
    miEstadistica,
    apuestas,
    logros: calcularLogros(miEstadistica, apuestas, premios, usuarioId, totalPartidos),
    timeline: calcularTimeline(ctx, usuarioId),
    equipoIdeal: calcularEquipoIdeal(ctx),
    tipoFutbol: calcularTipoFutbol(ctx.partidos, modo),
    partidos: ctx.partidos.map((p) => ({ id: p.id, fecha: p.fecha, numero: p.numero, rival: p.rival })),
  };
}

function recapVencido(grupoId, usuarioId, hoy) {
  if (!usuarioId) return false;
  const activado = db
    .prepare(`SELECT recapActivadoEn FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?`)
    .get(grupoId, usuarioId);
  if (!activado?.recapActivadoEn) return false;
  return hoy.getTime() - new Date(activado.recapActivadoEn).getTime() > DOS_SEMANAS_MS;
}

function detectarTriggerRecap(grupoId, usuarioId) {
  const hoy = new Date();
  const mesActual = hoy.getMonth();

  // Diciembre y enero: el recap está siempre disponible, haya o no partidos pendientes.
  if (mesActual === 11 || mesActual === 0) {
    return !recapVencido(grupoId, usuarioId, hoy);
  }

  // Resto del año: solo si el próximo partido abierto ya cae en el año siguiente.
  const proximoPartido = db
    .prepare(
      `SELECT fecha FROM Partidos
       WHERE grupoId = ? AND estado = 'abierto' AND fecha >= date('now')
       ORDER BY fecha ASC LIMIT 1`
    )
    .get(grupoId);

  const triggerAnioSiguiente =
    Boolean(proximoPartido) && new Date(proximoPartido.fecha).getFullYear() > hoy.getFullYear();
  return triggerAnioSiguiente && !recapVencido(grupoId, usuarioId, hoy);
}

async function obtenerDatosBanner(grupoId, usuarioId) {
  try {
    if (!detectarTriggerRecap(grupoId, usuarioId)) {
      return { mostrar: false };
    }

    const activado = db
      .prepare(`SELECT recapActivadoEn FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?`)
      .get(grupoId, usuarioId);
    if (!activado?.recapActivadoEn) {
      db.prepare(`UPDATE UsuariosGrupos SET recapActivadoEn = ? WHERE grupoId = ? AND usuarioId = ?`).run(
        new Date().toISOString(),
        grupoId,
        usuarioId
      );
    }

    const anio = temporadaDelRecap();
    const recap = await obtenerRecapTemporada(grupoId, anio, usuarioId);
    const { premios, miEstadistica } = recap;
    const totalPartidos = recap.statsGenerales.totalPartidos;

    let tuPremio = null;
    if (premios.pichichi?.usuarioId === usuarioId) tuPremio = '🏆 Pichichi';
    else if (premios.asistidor?.usuarioId === usuarioId) tuPremio = '🎯 Asistidor';
    else if (premios.mvp?.usuarioId === usuarioId) tuPremio = '⭐ MVP';

    return {
      mostrar: true,
      temporada: anio,
      mensaje: `Tu temporada ${anio} en ${totalPartidos} partidos`,
      resumen: {
        partidosJugados: miEstadistica.pj,
        golesTotales: miEstadistica.goles,
        ratingPromedio: parseFloat(miEstadistica.rating) || 0,
        tuPremio,
      },
      pichichi: premios.pichichi ? { nombre: premios.pichichi.nombre, goles: premios.pichichi.goles } : null,
      asistidor: premios.asistidor
        ? { nombre: premios.asistidor.nombre, asistencias: premios.asistidor.asistencias }
        : null,
      mvp: premios.mvp ? { nombre: premios.mvp.nombre, mvps: premios.mvp.mvps } : null,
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
  temporadaDelRecap,
};
