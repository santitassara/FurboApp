const { crearDbDeTest } = require('../helpers/testDb');

const mockDb = crearDbDeTest();
jest.mock('../../src/config/db', () => ({ db: mockDb }));

const crypto = require('node:crypto');
const usuariosService = require('../../src/services/usuariosService');
const partidosService = require('../../src/services/partidosService');
const resultadosService = require('../../src/services/resultadosService');
const rewardPointsService = require('../../src/services/rewardPointsService');

const GRUPO_ID = 'grupo-test-1';

async function setupTestData() {
  // Clean up
  mockDb.exec('DELETE FROM MovimientosPuntos');
  mockDb.exec('DELETE FROM UsuarioPuntos');
  mockDb.exec('DELETE FROM ConfiguracionPuntos WHERE id=1');
  mockDb.exec('DELETE FROM Apuestas');
  mockDb.exec('DELETE FROM Goles');
  mockDb.exec('DELETE FROM Resultados');
  mockDb.exec('DELETE FROM RendimientosJugador');
  mockDb.exec('DELETE FROM VotosMvp');
  mockDb.exec('DELETE FROM Inscripciones');
  mockDb.exec('DELETE FROM Partidos');
  mockDb.exec('DELETE FROM UsuariosGrupos');
  mockDb.exec('DELETE FROM Grupos');
  mockDb.exec('DELETE FROM Usuarios');
  mockDb.exec('DELETE FROM Invitados');
  mockDb.exec('DELETE FROM CasaPuntos');

  // Recreate ConfiguracionPuntos with defaults
  mockDb.prepare("INSERT INTO ConfiguracionPuntos (id, actualizadoEn) VALUES (1, datetime('now'))").run();

  // Create grupo
  mockDb.prepare(`
    INSERT INTO Grupos (id, nombre, codigoInvitacion, creadoPor, fechaCreacion, modo, whatsappGrupoJid)
    VALUES (?, 'Grupo Test', 'TEST-001', 'admin-1', '2026-01-01T00:00:00.000Z', 'convocatoria', null)
  `).run(GRUPO_ID);

  // Create admin user
  await usuariosService.sincronizarUsuario({
    uid: 'admin-1',
    email: 'admin@test.com',
    nombre: 'Admin User',
    emailVerificado: true,
  });

  // Create regular users
  await usuariosService.sincronizarUsuario({
    uid: 'user-1',
    email: 'user1@test.com',
    nombre: 'User Uno',
    emailVerificado: true,
  });

  await usuariosService.sincronizarUsuario({
    uid: 'user-2',
    email: 'user2@test.com',
    nombre: 'User Dos',
    emailVerificado: true,
  });

  await usuariosService.sincronizarUsuario({
    uid: 'user-3',
    email: 'user3@test.com',
    nombre: 'User Tres',
    emailVerificado: true,
  });

  // Create match with full capacity
  const partido = await partidosService.crearPartido({
    fecha: '2099-01-01T20:00:00.000Z',
    cupoTitulares: 2,
    cupoSuplentes: 1,
    creadoPor: 'admin-1',
    grupoId: GRUPO_ID,
  });

  // Add inscriptions
  mockDb.prepare(`
    INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, tipo, orden, fechaInscripcion, posicionPrincipal, equipo)
    VALUES (?, ?, ?, 'anotado', 'titular', ?, '2026-01-01T00:00:00.000Z', 'delantero', ?)
  `).run('ins-1', partido.id, 'user-1', 1, 'A');
  mockDb.prepare(`
    INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, tipo, orden, fechaInscripcion, posicionPrincipal, equipo)
    VALUES (?, ?, ?, 'anotado', 'titular', ?, '2026-01-01T00:00:00.000Z', 'delantero', ?)
  `).run('ins-2', partido.id, 'user-2', 1, 'B');
  mockDb.prepare(`
    INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, tipo, orden, fechaInscripcion, posicionPrincipal, equipo)
    VALUES (?, ?, ?, 'anotado', 'suplente', ?, '2026-01-01T00:00:00.000Z', 'mediocampista', ?)
  `).run('ins-3', partido.id, 'user-3', 2, 'A');

  // Set formation (final)
  mockDb.prepare(`
    UPDATE Inscripciones SET
      equipo = CASE WHEN usuarioId = 'user-1' THEN 'A' WHEN usuarioId = 'user-2' THEN 'B' ELSE 'A' END,
      linea = 'delantera',
      ordenLinea = 1,
      lado = 'centro'
    WHERE partidoId = ?
  `).run(partido.id);

  // Close team voting
  mockDb.prepare("UPDATE Partidos SET votacionEquiposCerrada = 1 WHERE id = ?").run(partido.id);

  // Initialize CasaPuntos
  mockDb.prepare("INSERT INTO CasaPuntos (id, saldo, actualizadoEn) VALUES (1, 0, datetime('now'))").run();

  return { partido, grupoId: GRUPO_ID };
}

describe('rewardPointsService', () => {
  let testData;

  beforeEach(async () => {
    testData = await setupTestData();
  });

  test('obtenerConfig returns defaults', async () => {
    const config = await rewardPointsService.obtenerConfig('any-grupo');
    expect(config.puntosPorGol).toBe(15);
    expect(config.puntosPorAsistencia).toBe(10);
    expect(config.puntosPorMVP).toBe(25);
    expect(config.puntosPorValoracionPromedio).toBe(5);
    expect(config.puntosPorPrimeraVictoria).toBe(20);
    expect(config.maxPuntosPorPartido).toBe(60);
    expect(config.maxPuntosPorSemana).toBe(150);
    expect(config.porcentajeCasaRendimiento).toBe(0.30);
  });

  test('registrarMovimiento increments saldo and creates ledger entry', async () => {
    const result = await rewardPointsService.registrarMovimiento({
      usuarioId: 'user-1',
      grupoId: 'grupo-1',
      partidoId: 'partido-1',
      origen: 'rendimiento_gol',
      monto: 30,
      metadata: { goles: 2 },
      descripcion: '2 goles test'
    });
    expect(result.saldoNuevo).toBe(130);
    const mov = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE usuarioId = ?').get('user-1');
    expect(mov).toBeDefined();
    expect(mov.monto).toBe(30);
    expect(mov.origen).toBe('rendimiento_gol');
    expect(mov.saldoAnterior).toBe(100);
    expect(mov.saldoNuevo).toBe(130);
  });

  // Helper to create a complete test partido
  async function crearPartidoTest(grupoId, creadoPor = 'user-1') {
    const partidoId = crypto.randomUUID();
    mockDb.prepare('INSERT INTO Partidos (id, grupoId, estado, fecha, creadoPor, cupoTitulares, cupoSuplentes) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(partidoId, grupoId, 'jugado', new Date().toISOString(), creadoPor, 2, 1);
    mockDb.prepare('INSERT INTO Resultados (id, partidoId, fechaCarga) VALUES (?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, new Date().toISOString());
    return partidoId;
  }

  // Helper to create invitado
  async function crearInvitadoTest(grupoId, propuestoPor = 'user-1') {
    const invitadoId = 'invitado-' + crypto.randomUUID();
    mockDb.prepare('INSERT INTO Invitados (id, grupoId, nombre, propuestoPor, posicionPrincipal, habilidadPromedio, velocidad, pegada, tocaPase, gambeta, marcaDefensa, fisico, estado, fechaCreacion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(invitadoId, grupoId, 'Invitado Test', propuestoPor, 'delantero', 50, 50, 50, 50, 50, 50, 50, 'aprobado', new Date().toISOString());
    return invitadoId;
  }

  test('procesarRendimientoPartido: 2 goles = 30 pts (15 each)', async () => {
    // Setup: partido jugado, 2 goles del usuario
    const grupoId = 'grupo-1';
    const partidoId = await crearPartidoTest(grupoId);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'A', 10, 0);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'A', 25, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());

    const result = await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    expect(result.procesados).toBe(1);

    const mov = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE usuarioId = ? AND origen = ?').get('user-1', 'rendimiento_gol');
    expect(mov.monto).toBe(30);
    expect(JSON.parse(mov.metadata).goles).toBe(2);
  });

  test('procesarRendimientoPartido: asistencia 1 = 10 pts', async () => {
    const grupoId = 'grupo-1';
    const goleadorId = 'goleador-' + crypto.randomUUID();
    await usuariosService.sincronizarUsuario({
      uid: goleadorId,
      email: 'gol@test.com',
      nombre: 'Goleador',
      emailVerificado: true,
    });

    const partidoId = await crearPartidoTest(grupoId);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, asistenciaUsuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, goleadorId, 'user-1', 'A', 10, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, goleadorId, 'anotado', 'A', 'titular', 2, new Date().toISOString());

    const result = await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    const mov = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE usuarioId = ? AND origen = ?').get('user-1', 'rendimiento_asistencia');
    expect(mov).toBeDefined();
    expect(mov.monto).toBe(10);
  });

  test('procesarRendimientoPartido: MVP = 25 pts', async () => {
    const grupoId = 'grupo-1';
    const partidoId = await crearPartidoTest(grupoId);
    mockDb.prepare('UPDATE Resultados SET jugadorDestacadoId = ? WHERE partidoId = ?').run('user-1', partidoId);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    const mov = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE usuarioId = ? AND origen = ?').get('user-1', 'rendimiento_mvp');
    expect(mov.monto).toBe(25);
  });

  test('procesarRendimientoPartido: valoración >= 8 = 5 pts', async () => {
    const grupoId = 'grupo-1';
    const votanteId = 'votante-' + crypto.randomUUID();
    await usuariosService.sincronizarUsuario({
      uid: votanteId,
      email: 'vot@test.com',
      nombre: 'Votante',
      emailVerificado: true,
    });

    const partidoId = await crearPartidoTest(grupoId);
    // 3 votos: 9, 8, 7 -> promedio olimpico = 8
    mockDb.prepare('INSERT INTO RendimientosJugador (id, partidoId, jugadorId, votanteId, puntaje) VALUES (?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', votanteId, 9);
    mockDb.prepare('INSERT INTO RendimientosJugador (id, partidoId, jugadorId, votanteId, puntaje) VALUES (?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'otro-votante-1', 8);
    mockDb.prepare('INSERT INTO RendimientosJugador (id, partidoId, jugadorId, votanteId, puntaje) VALUES (?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'otro-votante-2', 7);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, votanteId, 'anotado', 'A', 'titular', 2, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    const mov = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE usuarioId = ? AND origen = ?').get('user-1', 'rendimiento_valoracion');
    expect(mov.monto).toBe(5);
  });

  test('procesarRendimientoPartido: primera victoria equipo = 20 pts (solo una vez)', async () => {
    const grupoId = 'grupo-1';
    const partidoId = await crearPartidoTest(grupoId);
    // Equipo A gana 2-0
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'A', 10, 0);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-2', 'A', 20, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-2', 'anotado', 'A', 'titular', 2, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    const mov = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE usuarioId = ? AND origen = ?').get('user-1', 'rendimiento_victoria');
    expect(mov.monto).toBe(20);

    // Segunda victoria: NO dar puntos
    const partidoId2 = await crearPartidoTest(grupoId);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId2, 'user-1', 'A', 10, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId2, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId2, grupoId);
    const count = mockDb.prepare('SELECT COUNT(*) as c FROM MovimientosPuntos WHERE usuarioId = ? AND origen = ?').get('user-1', 'rendimiento_victoria');
    expect(count.c).toBe(1); // Solo una vez
  });

  test('procesarRendimientoPartido: max 60 pts por partido (techo)', async () => {
    // 4 goles = 60 pts, 5to gol no suma
    const grupoId = 'grupo-1';
    const partidoId = await crearPartidoTest(grupoId);
    for (let i = 0; i < 5; i++) {
      mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), partidoId, 'user-1', 'A', 10 + i * 10, 0);
    }
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    const total = mockDb.prepare('SELECT SUM(monto) as total FROM MovimientosPuntos WHERE usuarioId = ? AND partidoId = ? AND monto > 0').get('user-1', partidoId);
    expect(total.total).toBe(60); // Techo
  });

  test('procesarRendimientoPartido: config desactivada no procesa', async () => {
    mockDb.prepare('UPDATE ConfiguracionPuntos SET activo = 0 WHERE id = 1').run();
    const grupoId = 'grupo-1';
    const partidoId = await crearPartidoTest(grupoId);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'A', 10, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());

    const result = await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    expect(result.procesados).toBe(0);
    expect(result.mensaje).toBe('Sistema desactivado');
  });

  test('procesarRendimientoPartido: warn cuando excede límite semanal', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const grupoId = 'grupo-1';
    const partidoId = await crearPartidoTest(grupoId);

    // Ya hay 140 pts de rendimiento esta semana para user-1
    const ahora = new Date().toISOString();
    mockDb.prepare(`
      INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
      VALUES (?, ?, ?, ?, 'rendimiento_gol', 140, 100, 240, 'Puntos previos semana', ?)
    `).run(crypto.randomUUID(), 'user-1', grupoId, partidoId, ahora);

    mockDb.prepare('INSERT INTO Goles (id, partidoId, usuarioId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'A', 10, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, usuarioId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, 'user-1', 'anotado', 'A', 'titular', 1, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('excede límite semanal')
    );

    warnSpy.mockRestore();
  });

  test('procesarRendimientoPartido: invitado (sin usuarioId) no recibe puntos', async () => {
    const grupoId = 'grupo-1';
    const invitadoId = await crearInvitadoTest(grupoId);
    const partidoId = await crearPartidoTest(grupoId);
    mockDb.prepare('INSERT INTO Goles (id, partidoId, invitadoId, equipo, minuto, enContra) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, invitadoId, 'A', 10, 0);
    mockDb.prepare('INSERT INTO Inscripciones (id, partidoId, invitadoId, estado, equipo, tipo, orden, fechaInscripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), partidoId, invitadoId, 'anotado', 'A', 'titular', 1, new Date().toISOString());

    await rewardPointsService.procesarRendimientoPartido(partidoId, grupoId);
    const movs = mockDb.prepare('SELECT * FROM MovimientosPuntos WHERE partidoId = ?').all(partidoId);
    expect(movs.length).toBe(0); // Invitados no tienen UsuarioPuntos
  });
});