const { db } = require('../config/db');
const whatsappConfig = require('../config/whatsapp');

const ZONA = 'America/Argentina/Buenos_Aires';

function formatearDiaYHora(fechaIso) {
  const fecha = new Date(fechaIso);
  const dia = fecha.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    timeZone: ZONA,
  });
  const hora = fecha.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ZONA,
  });
  return { dia, hora };
}

function obtenerGruposDelUsuario(usuarioId) {
  return db
    .prepare(
      `SELECT g.*, ug.rol, ug.estaSancionado
       FROM Grupos g
       JOIN UsuariosGrupos ug ON ug.grupoId = g.id
       WHERE ug.usuarioId = ?`
    )
    .all(usuarioId);
}

function obtenerUsuarioPorTelefono(telefono) {
  const numeroLimpio = telefono.replace(/\D/g, '');
  return db
    .prepare('SELECT * FROM Usuarios WHERE telefono = ?')
    .get(numeroLimpio);
}

function obtenerProximoPartido(grupoId) {
  return db
    .prepare("SELECT * FROM Partidos WHERE grupoId = ? AND estado = 'abierto' ORDER BY fecha ASC LIMIT 1")
    .get(grupoId);
}

// Baileys no soporta enviar listMessage/buttonsMessage (cae en prepareWAMessageMedia
// y tira "Invalid media type"), y WhatsApp tampoco los muestra si vienen de un
// cliente no oficial. Por eso los menús se mandan como texto numerado y el usuario
// responde con el número de la opción. Se guarda por chat qué significa cada número.
const opcionesPendientesPorChat = new Map(); // jid -> [{ tipo: 'fila' | 'boton', id }]
const grupoActivoPorChat = new Map(); // jid -> grupoId del último menú de grupo mostrado

const SECCIONES_MENU = ['menu_grupo', 'grupos', 'acciones'];

async function enviarTextoMenu(jid, texto) {
  const socket = whatsappConfig.obtenerSocket?.();
  if (!socket) {
    console.warn('[MENU] Socket no disponible');
    return false;
  }
  try {
    await socket.sendMessage(jid, { text: texto });
    return true;
  } catch (error) {
    console.error('[MENU] Error enviando menú:', error.message);
    return false;
  }
}

async function enviarListaInteractiva(jid, titulo, descripcion, secciones, textoPie = '') {
  const opciones = [];
  const bloques = [`*${titulo}*`, descripcion].filter(Boolean);

  for (const sec of secciones) {
    const lineas = sec.titulo ? [`_${sec.titulo}_`] : [];
    for (const opt of sec.opciones) {
      opciones.push({ tipo: 'fila', id: `${sec.id}_${opt.id}` });
      const detalle = opt.descripcion ? ` — ${opt.descripcion}` : '';
      lineas.push(`*${opciones.length}.* ${opt.titulo}${detalle}`);
    }
    bloques.push(lineas.join('\n'));
  }

  bloques.push(`Respondé con el número de la opción.${textoPie ? `\n${textoPie}` : ''}`);
  opcionesPendientesPorChat.set(jid, opciones);
  return enviarTextoMenu(jid, bloques.join('\n\n'));
}

async function enviarBotonesInteractivos(jid, titulo, descripcion, botones, textoPie = '') {
  const opciones = botones.map((btn) => ({ tipo: 'boton', id: btn.id }));
  const lineas = botones.map((btn, i) => `*${i + 1}.* ${btn.titulo}`);
  const bloques = [`*${titulo}*`, descripcion, lineas.join('\n')].filter(Boolean);

  bloques.push(`Respondé con el número de la opción.${textoPie ? `\n${textoPie}` : ''}`);
  opcionesPendientesPorChat.set(jid, opciones);
  return enviarTextoMenu(jid, bloques.join('\n\n'));
}

async function mostrarMenuPrincipal(jid, usuarioId) {
  const grupos = obtenerGruposDelUsuario(usuarioId);

  if (!grupos.length) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '📭 No pertenecés a ningún grupo aún. Usá la app para unirte a uno con un código de invitación.');
    return;
  }

  const secciones = [
    {
      id: 'grupos',
      titulo: 'Tus grupos',
      opciones: grupos.map((g) => ({
        id: g.id,
        titulo: `${g.nombre} (${g.rol})`,
        descripcion: g.estaSancionado ? '🚫 Sancionado en este grupo' : 'Activo',
      })),
    },
    {
      id: 'acciones',
      titulo: 'Acciones rápidas',
      opciones: [
        { id: 'proximo_partido', titulo: '⚽ Próximo partido', descripcion: 'Ver cuándo y dónde jugamos' },
        { id: 'mis_estados', titulo: '📋 Mis estados', descripcion: 'Ver en qué partidos estoy anotado' },
        { id: 'apuestas', titulo: '🎲 Apuestas disponibles', descripcion: 'Ver cuotas y opciones para apostar' },
        { id: 'premios', titulo: '🏪 Tienda de premios', descripcion: 'Canjear puntos por beneficios' },
        { id: 'estadisticas', titulo: '📊 Estadísticas', descripcion: 'Ver goleadores, asistidores, MVPs' },
        { id: 'sancionados', titulo: '🚫 Sancionados', descripcion: 'Ver quién está sancionado' },
      ],
    },
  ];

  await enviarListaInteractiva(
    jid,
    '⚽ FurboApp - Menú Principal',
    `Hola! Estás en *${grupos.length} grupo${grupos.length !== 1 ? 's' : ''}*.\nElegí una opción:`,
    secciones,
    'FurboApp Bot'
  );
}

async function mostrarMenuGrupo(jid, grupoId, usuarioId) {
  const grupo = db.prepare('SELECT * FROM Grupos WHERE id = ?').get(grupoId);
  if (!grupo) return;

  const miembro = db.prepare('SELECT * FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?').get(grupoId, usuarioId);
  if (!miembro) return;

  grupoActivoPorChat.set(jid, grupoId);

  const partido = obtenerProximoPartido(grupoId);
  const hayPartido = !!partido;

  const opciones = [
    { id: 'info_partido', titulo: '📅 Info del próximo partido', descripcion: hayPartido ? 'Ver fecha, hora y cupos' : 'No hay partido abierto' },
    { id: 'anotarse', titulo: '✍️ Anotarme', descripcion: hayPartido ? (miembro.estaSancionado ? '🚫 No podés (sancionado)' : 'Anotarse como titular o suplente') : 'No hay partido' },
    { id: 'bajarse', titulo: '❌ Darme de baja', descripcion: hayPartido ? 'Salir del partido (genera sanción)' : 'No hay partido' },
    { id: 'ver_equipos', titulo: '⚪⚫ Ver equipos', descripcion: hayPartido ? 'Ver formación si ya están armados' : 'No hay partido' },
    { id: 'votar_formacion', titulo: '🗳️ Votar formación', descripcion: hayPartido ? 'Proponer o votar formación' : 'No hay partido' },
    { id: 'cupos', titulo: '📋 Cupos disponibles', descripcion: hayPartido ? 'Ver cuántos lugares quedan' : 'No hay partido' },
    { id: 'apuestas_grupo', titulo: '🎲 Apuestas', descripcion: 'Ver cuotas disponibles para este grupo' },
    { id: 'premios_grupo', titulo: '🏪 Premios', descripcion: 'Ver tienda de premios del grupo' },
    { id: 'estadisticas_grupo', titulo: '📊 Estadísticas del grupo', descripcion: 'Goleadores, asistidores, MVPs' },
    { id: 'sancionados_grupo', titulo: '🚫 Sancionados', descripcion: 'Ver quién está sancionado' },
    { id: 'mi_estado', titulo: '📋 Mi estado', descripcion: 'Ver si estoy anotado, suplente, etc.' },
    { id: 'volver', titulo: '⬅️ Volver al menú principal', descripcion: '' },
  ];

  await enviarListaInteractiva(
    jid,
    `⚽ ${grupo.nombre}`,
    `Rol: *${miembro.rol}* ${miembro.estaSancionado ? '| 🚫 Sancionado' : ''}\n${hayPartido ? `Próximo: ${formatearDiaYHora(partido.fecha).dia} a las ${formatearDiaYHora(partido.fecha).hora}` : 'Sin partido abierto'}`,
    [{ id: 'menu_grupo', titulo: 'Opciones del grupo', opciones }],
    'FurboApp Bot'
  );
}

async function mostrarMenuAnotarse(jid, grupoId, usuarioId) {
  const partido = obtenerProximoPartido(grupoId);
  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'No hay partido abierto para anotarse.');
    return;
  }

  const titulares = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = 'titular'")
    .get(partido.id).total;
  const suplentes = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = 'suplente'")
    .get(partido.id).total;

  const libresTitulares = partido.cupoTitulares - titulares;
  const libresSuplentes = partido.cupoSuplentes - suplentes;

  const botones = [];
  if (libresTitulares > 0) {
    botones.push({ id: `anotar_titular_${partido.id}`, titulo: `⚪ Titular (${libresTitulares} libre${libresTitulares !== 1 ? 's' : ''})` });
  }
  if (libresSuplentes > 0) {
    botones.push({ id: `anotar_suplente_${partido.id}`, titulo: `⚫ Suplente (${libresSuplentes} libre${libresSuplentes !== 1 ? 's' : ''})` });
  }
  botones.push({ id: 'volver_grupo', titulo: '⬅️ Volver' });

  if (botones.length === 1) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '🚫 No hay cupos disponibles.');
    return;
  }

  const { dia, hora } = formatearDiaYHora(partido.fecha);
  await enviarBotonesInteractivos(
    jid,
    `✍️ Anotarse - ${dia} ${hora}`,
    `Titulares: ${titulares}/${partido.cupoTitulares} | Suplentes: ${suplentes}/${partido.cupoSuplentes}\n\nElegí dónde anotarte:`,
    botones,
    'FurboApp Bot'
  );
}

async function procesarSeleccionMenu(jid, usuarioId, rowId) {
  // Los ids de sección y de opción pueden tener "_" (ej: menu_grupo_info_partido),
  // así que se separa por prefijo conocido en vez de split('_').
  const seccionId = SECCIONES_MENU.find((sec) => rowId.startsWith(`${sec}_`));
  const opcionId = seccionId ? rowId.slice(seccionId.length + 1) : rowId;

  switch (seccionId) {
    case 'grupos':
      await mostrarMenuGrupo(jid, opcionId, usuarioId);
      break;
    case 'acciones':
      await procesarAccionRapida(jid, usuarioId, opcionId);
      break;
    case 'menu_grupo':
      await procesarOpcionGrupo(jid, usuarioId, opcionId);
      break;
    default:
      console.log('[MENU] Sección desconocida:', seccionId);
  }
}

async function procesarBoton(jid, usuarioId, buttonId) {
  if (buttonId === 'volver') {
    await mostrarMenuPrincipal(jid, usuarioId);
    return;
  }
  if (buttonId === 'volver_grupo') {
    const grupos = obtenerGruposDelUsuario(usuarioId);
    const grupoActivo = grupos.find((g) => g.id === grupoActivoPorChat.get(jid));
    if (grupoActivo || grupos.length === 1) {
      await mostrarMenuGrupo(jid, (grupoActivo || grupos[0]).id, usuarioId);
    } else {
      await mostrarMenuPrincipal(jid, usuarioId);
    }
    return;
  }

  if (buttonId.startsWith('anotar_titular_')) {
    const partidoId = buttonId.replace('anotar_titular_', '');
    await anotarJugador(jid, usuarioId, partidoId, 'titular');
    return;
  }
  if (buttonId.startsWith('anotar_suplente_')) {
    const partidoId = buttonId.replace('anotar_suplente_', '');
    await anotarJugador(jid, usuarioId, partidoId, 'suplente');
    return;
  }
}

async function procesarAccionRapida(jid, usuarioId, accion) {
  const grupos = obtenerGruposDelUsuario(usuarioId);
  const grupoPrincipal = grupos[0];

  if (!grupoPrincipal) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'No tenés grupos.');
    return;
  }

  const grupoId = grupoPrincipal.id;

  switch (accion) {
    case 'proximo_partido':
      await mostrarInfoPartido(jid, grupoId);
      break;
    case 'mis_estados':
      await mostrarMisEstados(jid, usuarioId);
      break;
    case 'apuestas':
      await mostrarApuestas(jid, grupoId);
      break;
    case 'premios':
      await mostrarPremios(jid, grupoId);
      break;
    case 'estadisticas':
      await mostrarEstadisticas(jid, grupoId);
      break;
    case 'sancionados':
      await mostrarSancionados(jid, grupoId);
      break;
    default:
      await whatsappConfig.enviarMensajeDirecto?.(jid, 'Opción no implementada aún.');
  }
}

async function procesarOpcionGrupo(jid, usuarioId, opcion) {
  const grupos = obtenerGruposDelUsuario(usuarioId);
  const grupo = grupos.find((g) => g.id === grupoActivoPorChat.get(jid)) || grupos[0];
  if (!grupo) return;

  const grupoId = grupo.id;

  switch (opcion) {
    case 'info_partido':
      await mostrarInfoPartido(jid, grupoId);
      break;
    case 'anotarse':
      await mostrarMenuAnotarse(jid, grupoId, usuarioId);
      break;
    case 'bajarse':
      await bajarsePartido(jid, usuarioId, grupoId);
      break;
    case 'ver_equipos':
      await mostrarEquipos(jid, grupoId);
      break;
    case 'votar_formacion':
      await whatsappConfig.enviarMensajeDirecto?.(jid, '🗳️ La votación de formación se hace desde la app web.');
      break;
    case 'cupos':
      await mostrarCupos(jid, grupoId);
      break;
    case 'apuestas_grupo':
      await mostrarApuestas(jid, grupoId);
      break;
    case 'premios_grupo':
      await mostrarPremios(jid, grupoId);
      break;
    case 'estadisticas_grupo':
      await mostrarEstadisticas(jid, grupoId);
      break;
    case 'sancionados_grupo':
      await mostrarSancionados(jid, grupoId);
      break;
    case 'mi_estado':
      await mostrarMiEstado(jid, usuarioId, grupoId);
      break;
    case 'volver':
      await mostrarMenuPrincipal(jid, usuarioId);
      break;
    default:
      await whatsappConfig.enviarMensajeDirecto?.(jid, 'Opción no reconocida.');
  }
}

async function mostrarInfoPartido(jid, grupoId) {
  const partido = obtenerProximoPartido(grupoId);
  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '📭 No hay partido abierto en este grupo.');
    return;
  }

  const { dia, hora } = formatearDiaYHora(partido.fecha);
  const titulares = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = 'titular'")
    .get(partido.id).total;
  const suplentes = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = 'suplente'")
    .get(partido.id).total;

  await whatsappConfig.enviarMensajeDirecto?.(jid,
    `📅 *Próximo partido*\n` +
    `📆 ${dia} a las ${hora}\n` +
    `⚪ Titulares: ${titulares}/${partido.cupoTitulares}\n` +
    `⚫ Suplentes: ${suplentes}/${partido.cupoSuplentes}`
  );
}

async function mostrarMisEstados(jid, usuarioId) {
  const grupos = obtenerGruposDelUsuario(usuarioId);
  let mensaje = '📋 *Tus estados en cada grupo:*\n\n';

  for (const grupo of grupos) {
    const partido = obtenerProximoPartido(grupo.id);
    if (!partido) {
      mensaje += `• ${grupo.nombre}: Sin partido abierto\n`;
      continue;
    }

    const inscripcion = db
      .prepare("SELECT estado, tipo FROM Inscripciones WHERE partidoId = ? AND usuarioId = ?")
      .get(partido.id, usuarioId);

    if (!inscripcion) {
      mensaje += `• ${grupo.nombre}: No anotado\n`;
    } else {
      const tipo = inscripcion.tipo === 'titular' ? '⚪ Titular' : '⚫ Suplente';
      const estado = inscripcion.estado === 'anotado' ? '✅ Anotado' : '❌ Baja';
      mensaje += `• ${grupo.nombre}: ${tipo} - ${estado}\n`;
    }
  }

  await whatsappConfig.enviarMensajeDirecto?.(jid, mensaje);
}

async function mostrarApuestas(jid, grupoId) {
  const apuestasService = require('./apuestasService');
  try {
    const partidosApostables = await apuestasService.obtenerPartidosApostables(grupoId);
    if (!partidosApostables.length) {
      await whatsappConfig.enviarMensajeDirecto?.(jid, '🎲 No hay partidos disponibles para apostar ahora.');
      return;
    }

    const partido = partidosApostables[0];
    const { dia, hora } = formatearDiaYHora(partido.fecha);
    const opciones = await apuestasService.obtenerOpcionesPartido(partido.id, grupoId);

    let mensaje = `🎲 *Apuestas - ${dia} ${hora}*\n`;
    mensaje += `🏟️ ${partido.rival} (${partido.estadio || 'Sin estadio'})\n\n`;

    mensaje += `🏆 *GANADOR / PERDEDOR*\n`;
    for (const opt of opciones.winner.slice(0, 3)) mensaje += `• ${opt.etiqueta}: x${opt.cuota}\n`;
    mensaje += `\n⚽ *GOLES TOTALES*\n`;
    for (const opt of opciones.total_goals_exact.slice(0, 5)) mensaje += `• ${opt.etiqueta}: x${opt.cuota}\n`;
    mensaje += `\n📱 *Usá la app para apostar (sección Apostar)*`;

    await whatsappConfig.enviarMensajeDirecto?.(jid, mensaje);
  } catch (error) {
    console.error('[MENU] Error apuestas:', error.message);
    await whatsappConfig.enviarMensajeDirecto?.(jid, '❌ Error al obtener apuestas.');
  }
}

async function mostrarPremios(jid, grupoId) {
  const premiosService = require('./premiosService');
  try {
    const catalogo = await premiosService.obtenerCatalogo();
    if (!catalogo.length) {
      await whatsappConfig.enviarMensajeDirecto?.(jid, '🏪 Tienda vacía por ahora.');
      return;
    }

    let mensaje = '🏪 *Tienda de premios:*\n\n';
    for (const premio of catalogo.slice(0, 10)) {
      mensaje += `• *${premio.nombre}* — ${premio.costo} pts\n  ${premio.descripcion}\n\n`;
    }
    mensaje += '📱 *Usá la app para canjear (sección Apostar → Tienda)*';

    await whatsappConfig.enviarMensajeDirecto?.(jid, mensaje);
  } catch (error) {
    console.error('[MENU] Error premios:', error.message);
    await whatsappConfig.enviarMensajeDirecto?.(jid, '❌ Error al obtener premios.');
  }
}

async function mostrarEstadisticas(jid, grupoId) {
  const partido = db
    .prepare("SELECT * FROM Partidos WHERE grupoId = ? AND estado = 'jugado' ORDER BY fecha DESC LIMIT 1")
    .get(grupoId);

  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '📊 Todavía no se jugó ningún partido en este grupo.');
    return;
  }

  const goles = db
    .prepare(
      `SELECT COALESCE(u.nombre, i.nombre) AS nombre, COUNT(*) AS goles
       FROM Goles g
       LEFT JOIN Usuarios u ON u.uid = g.usuarioId
       LEFT JOIN Invitados i ON i.id = g.invitadoId
       WHERE g.partidoId = ? AND g.enContra = 0
       GROUP BY COALESCE(g.usuarioId, g.invitadoId)
       ORDER BY goles DESC LIMIT 3`
    )
    .all(partido.id);

  const asistencias = db
    .prepare(
      `SELECT COALESCE(u.nombre, i.nombre) AS nombre, COUNT(*) AS asistencias
       FROM Goles g
       LEFT JOIN Usuarios u ON u.uid = g.asistenciaUsuarioId
       LEFT JOIN Invitados i ON i.id = g.asistenciaInvitadoId
       WHERE g.partidoId = ? AND (g.asistenciaUsuarioId IS NOT NULL OR g.asistenciaInvitadoId IS NOT NULL)
       GROUP BY COALESCE(g.asistenciaUsuarioId, g.asistenciaInvitadoId)
       ORDER BY asistencias DESC LIMIT 3`
    )
    .all(partido.id);

  const mvps = db
    .prepare(
      `SELECT COALESCE(u.nombre, i.nombre) AS nombre, COUNT(*) AS votos
       FROM VotosMvp v
       LEFT JOIN Usuarios u ON u.uid = v.jugadorId
       LEFT JOIN Invitados i ON i.id = v.invitadoId
       WHERE v.partidoId = ?
       GROUP BY COALESCE(v.jugadorId, v.invitadoId)
       ORDER BY votos DESC LIMIT 3`
    )
    .all(partido.id);

  const { dia } = formatearDiaYHora(partido.fecha);
  let mensaje = `📊 *Estadísticas - Último partido (${dia})*\n\n`;

  if (goles.length) {
    mensaje += `⚽ *Goleadores:*\n${goles.map(g => `• ${g.nombre} (${g.goles})`).join('\n')}\n\n`;
  }
  if (asistencias.length) {
    mensaje += `🎯 *Asistidores:*\n${asistencias.map(a => `• ${a.nombre} (${a.asistencias})`).join('\n')}\n\n`;
  }
  if (mvps.length) {
    mensaje += `🏆 *MVP:*\n${mvps.map(m => `• ${m.nombre} (${m.votos} votos)`).join('\n')}\n\n`;
  }

  await whatsappConfig.enviarMensajeDirecto?.(jid, mensaje);
}

async function mostrarSancionados(jid, grupoId) {
  const sancionados = db
    .prepare(
      `SELECT u.nombre FROM UsuariosGrupos ug
       JOIN Usuarios u ON u.uid = ug.usuarioId
       WHERE ug.grupoId = ? AND ug.estaSancionado = 1
       ORDER BY u.nombre`
    )
    .all(grupoId);

  if (!sancionados.length) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '✅ Nadie está sancionado en este grupo.');
    return;
  }

  const lista = sancionados.map(s => `• ${s.nombre}`).join('\n');
  await whatsappConfig.enviarMensajeDirecto?.(jid, `🚫 *Sancionados:*\n${lista}`);
}

async function mostrarMiEstado(jid, usuarioId, grupoId) {
  const usuario = db.prepare('SELECT nombre FROM Usuarios WHERE uid = ?').get(usuarioId);
  const partido = obtenerProximoPartido(grupoId);

  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '📭 No hay partido abierto.');
    return;
  }

  const inscripcion = db
    .prepare("SELECT estado, tipo FROM Inscripciones WHERE partidoId = ? AND usuarioId = ?")
    .get(partido.id, usuarioId);

  const sancionado = db
    .prepare('SELECT estaSancionado FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?')
    .get(grupoId, usuarioId);

  const { dia, hora } = formatearDiaYHora(partido.fecha);
  let mensaje = `📋 *Estado de ${usuario?.nombre} para el ${dia} a las ${hora}:*\n`;

  if (sancionado?.estaSancionado) {
    mensaje += '🚫 *Sancionado* — no podés anotarte.';
  } else if (!inscripcion) {
    mensaje += '❌ No anotado.';
  } else {
    const tipo = inscripcion.tipo === 'titular' ? '⚪ Titular' : '⚫ Suplente';
    const estado = inscripcion.estado === 'anotado' ? '✅ Anotado' : '❌ Dado de baja';
    mensaje += `${tipo} — ${estado}.`;
  }

  await whatsappConfig.enviarMensajeDirecto?.(jid, mensaje);
}

async function mostrarEquipos(jid, grupoId) {
  const partido = obtenerProximoPartido(grupoId);
  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'No hay partido abierto.');
    return;
  }

  const titulares = db
    .prepare(
      `SELECT i.equipo, COALESCE(u.nombre, inv.nombre) AS nombre
       FROM Inscripciones i
       JOIN Partidos p ON p.id = i.partidoId
       LEFT JOIN Usuarios u ON u.uid = i.usuarioId
       LEFT JOIN Invitados inv ON inv.id = i.invitadoId AND inv.grupoId = p.grupoId
       WHERE i.partidoId = ? AND i.estado = 'anotado' AND i.tipo = 'titular'
       ORDER BY i.equipo ASC, i.ordenLinea ASC, nombre ASC`
    )
    .all(partido.id);

  const equipoA = titulares.filter(j => j.equipo === 'A').map(j => `• ${j.nombre}`);
  const equipoB = titulares.filter(j => j.equipo === 'B').map(j => `• ${j.nombre}`);

  if (!equipoA.length && !equipoB.length) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'Todavía no están armados los equipos.');
    return;
  }

  let mensaje = '';
  if (equipoA.length) mensaje += `⚪ *Equipo A (${equipoA.length})*\n${equipoA.join('\n')}\n\n`;
  if (equipoB.length) mensaje += `⚫ *Equipo B (${equipoB.length})*\n${equipoB.join('\n')}`;

  await whatsappConfig.enviarMensajeDirecto?.(jid, mensaje);
}

async function mostrarCupos(jid, grupoId) {
  const partido = obtenerProximoPartido(grupoId);
  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'No hay partido abierto.');
    return;
  }

  const titulares = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = 'titular'")
    .get(partido.id).total;
  const suplentes = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = 'suplente'")
    .get(partido.id).total;

  const { dia, hora } = formatearDiaYHora(partido.fecha);
  await whatsappConfig.enviarMensajeDirecto?.(jid,
    `📋 *Cupos para el ${dia} a las ${hora}:*\n` +
    `⚪ Titulares: ${partido.cupoTitulares - titulares} libre${partido.cupoTitulares - titulares !== 1 ? 's' : ''} (${titulares}/${partido.cupoTitulares})\n` +
    `⚫ Suplentes: ${partido.cupoSuplentes - suplentes} libre${partido.cupoSuplentes - suplentes !== 1 ? 's' : ''} (${suplentes}/${partido.cupoSuplentes})`
  );
}

async function anotarJugador(jid, usuarioId, partidoId, tipo) {
  const partido = db.prepare('SELECT * FROM Partidos WHERE id = ?').get(partidoId);
  if (!partido || partido.estado !== 'abierto') {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '❌ Partido no disponible.');
    return;
  }

  const sancionado = db
    .prepare('SELECT estaSancionado FROM UsuariosGrupos WHERE grupoId = ? AND usuarioId = ?')
    .get(partido.grupoId, usuarioId);

  if (sancionado?.estaSancionado) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, '🚫 Estás sancionado. No podés anotarte hasta que un admin te perdone.');
    return;
  }

  const existente = db
    .prepare("SELECT * FROM Inscripciones WHERE partidoId = ? AND usuarioId = ?")
    .get(partidoId, usuarioId);

  const cupo = tipo === 'titular' ? partido.cupoTitulares : partido.cupoSuplentes;
  const ocupados = db
    .prepare("SELECT COUNT(*) AS total FROM Inscripciones WHERE partidoId = ? AND estado = 'anotado' AND tipo = ?")
    .get(partidoId, tipo).total;

  if (ocupados >= cupo) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, `❌ No hay cupos de ${tipo}.`);
    return;
  }

  const crypto = require('node:crypto');
  if (existente) {
    db.prepare("UPDATE Inscripciones SET estado = 'anotado', tipo = ? WHERE id = ?").run(tipo, existente.id);
  } else {
    const orden = db
      .prepare("SELECT COALESCE(MAX(orden), 0) + 1 AS orden FROM Inscripciones WHERE partidoId = ? AND tipo = ?")
      .get(partidoId, tipo).orden;
    db.prepare(
      "INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, 'anotado', ?, ?, datetime('now'))"
    ).run(crypto.randomUUID(), partidoId, usuarioId, tipo, orden);
  }

  const tipoTexto = tipo === 'titular' ? '⚪ Titular' : '⚫ Suplente';
  await whatsappConfig.enviarMensajeDirecto?.(jid, `✅ Te anotaste como *${tipoTexto}* para el partido.`);
}

async function bajarsePartido(jid, usuarioId, grupoId) {
  const partido = obtenerProximoPartido(grupoId);
  if (!partido) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'No hay partido abierto.');
    return;
  }

  const inscripcion = db
    .prepare("SELECT * FROM Inscripciones WHERE partidoId = ? AND usuarioId = ? AND estado = 'anotado'")
    .get(partido.id, usuarioId);

  if (!inscripcion) {
    await whatsappConfig.enviarMensajeDirecto?.(jid, 'No estás anotado en este partido.');
    return;
  }

  db.prepare("UPDATE Inscripciones SET estado = 'dado_de_baja' WHERE id = ?").run(inscripcion.id);
  db.prepare('UPDATE UsuariosGrupos SET estaSancionado = 1 WHERE grupoId = ? AND usuarioId = ?').run(grupoId, usuarioId);

  await whatsappConfig.enviarMensajeDirecto?.(jid, '❌ Te diste de baja. *Quedaste sancionado* para el próximo partido. Un admin debe perdonarte para volver a anotarte.');
}

async function manejarMensajeDirecto(jid, texto, usuarioId) {
  const textoLower = texto.toLowerCase().trim();

  if (textoLower === 'menu' || textoLower === 'menú' || textoLower === 'ayuda' || textoLower === 'hola' || textoLower === 'buenas' || textoLower === 'start') {
    await mostrarMenuPrincipal(jid, usuarioId);
    return true;
  }

  if (textoLower === 'volver' || textoLower === 'atras' || textoLower === 'atrás') {
    await mostrarMenuPrincipal(jid, usuarioId);
    return true;
  }

  // Respuesta numérica a un menú de texto enviado antes
  if (/^\d+$/.test(textoLower)) {
    const opciones = opcionesPendientesPorChat.get(jid);
    if (!opciones) {
      await mostrarMenuPrincipal(jid, usuarioId);
      return true;
    }
    const opcion = opciones[Number(textoLower) - 1];
    if (!opcion) {
      await whatsappConfig.enviarMensajeDirecto?.(jid, `Opción inválida. Elegí un número del 1 al ${opciones.length}, o escribí "menu".`);
      return true;
    }
    if (opcion.tipo === 'fila') {
      await procesarSeleccionMenu(jid, usuarioId, opcion.id);
    } else {
      await procesarBoton(jid, usuarioId, opcion.id);
    }
    return true;
  }

  return false;
}

module.exports = {
  mostrarMenuPrincipal,
  mostrarMenuGrupo,
  procesarSeleccionMenu,
  procesarBoton,
  manejarMensajeDirecto,
  enviarListaInteractiva,
  enviarBotonesInteractivos,
};