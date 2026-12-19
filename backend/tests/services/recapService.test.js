const { crearDbDeTest } = require('../helpers/testDb');

const mockDb = crearDbDeTest();
jest.mock('../../src/config/db', () => ({ db: mockDb }));

const recapService = require('../../src/services/recapService');

const GRUPO = 'grupo-recap';
const OTRO_GRUPO = 'grupo-otro';
let contador = 0;
const id = (prefijo) => `${prefijo}-${++contador}`;

function usuario(uid, nombre = uid) {
  mockDb
    .prepare(`INSERT INTO Usuarios (uid, nombre, email, fechaCreacion) VALUES (?, ?, ?, '2026-01-01T00:00:00.000Z')`)
    .run(uid, nombre, `${uid}@test.com`);
  mockDb
    .prepare(
      `INSERT INTO UsuariosGrupos (id, grupoId, usuarioId, rol, estaSancionado, fechaIngreso)
       VALUES (?, ?, ?, 'jugador', 0, '2026-01-01T00:00:00.000Z')`
    )
    .run(id('ug'), GRUPO, uid);
}

function partido(fecha, { grupoId = GRUPO, estado = 'jugado', cupoTitulares = 10 } = {}) {
  const pid = id('p');
  mockDb
    .prepare(
      `INSERT INTO Partidos (id, fecha, estado, creadoPor, grupoId, cupoTitulares, cupoSuplentes)
       VALUES (?, ?, ?, 'admin', ?, ?, 2)`
    )
    .run(pid, fecha, estado, grupoId, cupoTitulares);
  mockDb
    .prepare(`INSERT INTO Resultados (id, partidoId, jugadorDestacadoId, fechaCarga) VALUES (?, ?, NULL, ?)`)
    .run(id('r'), pid, fecha);
  return pid;
}

function anotar(pid, uid, { tipo = 'titular', equipo = null, estado = 'anotado' } = {}) {
  mockDb
    .prepare(
      `INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, tipo, orden, fechaInscripcion, equipo)
       VALUES (?, ?, ?, ?, ?, 1, '2026-01-01T00:00:00.000Z', ?)`
    )
    .run(id('i'), pid, uid, estado, tipo, equipo);
}

function gol(pid, uid, { asistencia = null, enContra = 0 } = {}) {
  mockDb
    .prepare(
      `INSERT INTO Goles (id, partidoId, usuarioId, asistenciaUsuarioId, equipo, minuto, enContra)
       VALUES (?, ?, ?, ?, 'A', 10, ?)`
    )
    .run(id('g'), pid, uid, asistencia, enContra);
}

function votoMvp(pid, votante, { jugadorId = null, invitadoId = null }) {
  mockDb
    .prepare(`INSERT INTO VotosMvp (id, partidoId, votanteId, jugadorId, invitadoId, fecha) VALUES (?, ?, ?, ?, ?, '2026-01-01T00:00:00.000Z')`)
    .run(id('v'), pid, votante, jugadorId, invitadoId);
}

function sancion(pid, uid, motivo = 'Roja') {
  mockDb
    .prepare(`INSERT INTO SancionesPartido (id, partidoId, usuarioId, motivo) VALUES (?, ?, ?, ?)`)
    .run(id('s'), pid, uid, motivo);
}

beforeEach(() => {
  for (const tabla of [
    'Goles',
    'RendimientosJugador',
    'VotosMvp',
    'SancionesPartido',
    'Resultados',
    'Inscripciones',
    'Partidos',
    'UsuariosGrupos',
    'Grupos',
    'Usuarios',
    'Apuestas',
  ]) {
    mockDb.exec(`DELETE FROM ${tabla}`);
  }
  for (const g of [GRUPO, OTRO_GRUPO]) {
    mockDb
      .prepare(
        `INSERT INTO Grupos (id, nombre, codigoInvitacion, creadoPor, fechaCreacion)
         VALUES (?, ?, ?, 'admin', '2026-01-01T00:00:00.000Z')`
      )
      .run(g, g, `COD-${g}`);
  }
  ['ana', 'beto', 'caro', 'dani'].forEach((u) => usuario(u, u.toUpperCase()));
});

describe('recapService.obtenerRecapTemporada', () => {
  test('MVP: la figura elegida por el admin manda sobre los votos', async () => {
    const p = partido('2026-05-01T20:00:00.000Z');
    votoMvp(p, 'beto', { jugadorId: 'caro' });
    votoMvp(p, 'dani', { jugadorId: 'caro' });
    mockDb.prepare('UPDATE Resultados SET jugadorDestacadoId = ? WHERE partidoId = ?').run('ana', p);

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'caro');

    expect(recap.miEstadistica.mvps).toBe(0);
    expect(recap.premios.mvp.usuarioId).toBe('ana');
  });

  test('MVP: el más votado lo gana; un voto suelto a otro jugador no le da MVP', async () => {
    const p = partido('2026-05-01T20:00:00.000Z');
    votoMvp(p, 'ana', { jugadorId: 'beto' });
    votoMvp(p, 'caro', { jugadorId: 'beto' });
    votoMvp(p, 'beto', { jugadorId: 'dani' });

    const beto = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'beto');
    const dani = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'dani');

    expect(beto.miEstadistica.mvps).toBe(1);
    expect(dani.miEstadistica.mvps).toBe(0);
    expect(beto.premios.mvp.usuarioId).toBe('beto');
  });

  test('MVP: si un invitado es el más votado ningún usuario gana MVP', async () => {
    const p = partido('2026-05-01T20:00:00.000Z');
    votoMvp(p, 'ana', { invitadoId: 'inv-1' });
    votoMvp(p, 'beto', { invitadoId: 'inv-1' });
    votoMvp(p, 'caro', { jugadorId: 'dani' });

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'dani');

    expect(recap.miEstadistica.mvps).toBe(0);
    expect(recap.premios.mvp).toBeNull();
  });

  test('premios y stats solo cuentan la temporada y el grupo pedidos', async () => {
    const viejo = partido('2025-06-01T20:00:00.000Z');
    const otroGrupo = partido('2026-06-01T20:00:00.000Z', { grupoId: OTRO_GRUPO });
    const actual = partido('2026-06-08T20:00:00.000Z');
    for (let i = 0; i < 5; i++) gol(viejo, 'ana');
    for (let i = 0; i < 5; i++) gol(otroGrupo, 'ana');
    gol(actual, 'beto');

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'ana');

    expect(recap.statsGenerales.totalPartidos).toBe(1);
    expect(recap.miEstadistica.goles).toBe(0);
    expect(recap.premios.pichichi.usuarioId).toBe('beto');
    expect(recap.premios.pichichi.goles).toBe(1);
  });

  test('incluye partidos del 31/12 con hora', async () => {
    const p = partido('2026-12-31T22:00:00.000Z');
    gol(p, 'ana', { asistencia: 'beto' });

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'beto');

    expect(recap.statsGenerales.totalPartidos).toBe(1);
    expect(recap.miEstadistica.asistencias).toBe(1);
  });

  test('asistencias: cuentan pases de gol y titulares sin equipo asignado cuentan como partido jugado', async () => {
    const p1 = partido('2026-03-01T20:00:00.000Z');
    const p2 = partido('2026-03-08T20:00:00.000Z');
    anotar(p1, 'ana'); // sin equipo asignado
    anotar(p2, 'ana', { equipo: 'A' });
    gol(p1, 'beto', { asistencia: 'ana' });
    gol(p2, 'beto', { asistencia: 'ana' });
    gol(p2, 'caro', { asistencia: 'ana', enContra: 1 }); // en contra: no es asistencia

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'ana');

    expect(recap.miEstadistica.asistencias).toBe(2);
    expect(recap.miEstadistica.pj).toBe(2);
    expect(recap.miEstadistica.asistenciaPct).toBe(100);
    expect(recap.miEstadistica.rachaMax).toBe(2);
    expect(recap.premios.asistidor.usuarioId).toBe('ana');
  });

  test('sanciones: solo las registradas para el usuario en la temporada', async () => {
    const p1 = partido('2026-03-01T20:00:00.000Z');
    const p2 = partido('2025-03-01T20:00:00.000Z');
    anotar(p1, 'ana');
    anotar(p1, 'beto');
    sancion(p1, 'beto');
    sancion(p2, 'ana');
    anotar(p1, 'caro', { estado: 'dado_de_baja' });

    const ana = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'ana');
    const beto = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'beto');

    expect(ana.miEstadistica.sanciones).toBe(0);
    expect(ana.timeline.some((e) => e.tipo === 'sancion')).toBe(false);
    expect(beto.miEstadistica.sanciones).toBe(1);
    expect(beto.timeline.find((e) => e.tipo === 'sancion').motivo).toBe('Roja');
  });

  test('usuario sin partidos: todo en cero y sin timeline inventada', async () => {
    partido('2026-03-01T20:00:00.000Z');

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'dani');

    expect(recap.miEstadistica).toMatchObject({ pj: 0, goles: 0, asistencias: 0, mvps: 0, sanciones: 0, rachaMax: 0 });
    expect(recap.timeline).toEqual([]);
    expect(recap.premios.pichichi).toBeNull();
  });

  test('rating en escala 1-10 (promedio olímpico por partido)', async () => {
    const p = partido('2026-03-01T20:00:00.000Z');
    anotar(p, 'ana');
    for (const [votante, puntaje] of [['beto', 7], ['caro', 8], ['dani', 9]]) {
      mockDb
        .prepare(`INSERT INTO RendimientosJugador (id, partidoId, jugadorId, puntaje, votanteId) VALUES (?, ?, ?, ?, ?)`)
        .run(id('rj'), p, 'ana', puntaje, votante);
    }

    const recap = await recapService.obtenerRecapTemporada(GRUPO, 2026, 'ana');

    expect(recap.miEstadistica.rating).toBe('8.0');
  });
});
