const crypto = require('node:crypto');
const { crearDbDeTest } = require('../helpers/testDb');

const mockDb = crearDbDeTest();
jest.mock('../../src/config/db', () => ({ db: mockDb }));

// Mock token verification BEFORE requiring app
jest.mock('../../src/utils/verificarTokenValor', () => {
  return jest.fn(async (token) => {
    const uid = token.replace('test-token-', '');
    // Verify user exists in DB
    const user = mockDb.prepare('SELECT * FROM Usuarios WHERE uid = ?').get(uid);
    if (!user) return null;
    return { uid, email: user.email, nombre: user.nombre };
  });
});

const request = require('supertest');
const app = require('../../src/app');
const usuariosService = require('../../src/services/usuariosService');
const gruposService = require('../../src/services/gruposService');
const partidosService = require('../../src/services/partidosService');
const inscripcionesService = require('../../src/services/inscripcionesService');
const rewardPointsService = require('../../src/services/rewardPointsService');

const GRUPO_ID = 'grupo-test-1';

async function setupTestData() {
  // Clean up
  mockDb.exec('DELETE FROM Apuestas');
  mockDb.exec('DELETE FROM MovimientosPuntos');
  mockDb.exec('DELETE FROM UsuarioPuntos');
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

  // Create grupo
  mockDb.prepare(`
    INSERT INTO Grupos (id, nombre, codigoInvitacion, creadoPor, fechaCreacion, modo)
    VALUES (?, 'Grupo Test', 'TEST-001', 'admin-1', '2026-01-01T00:00:00.000Z', 'convocatoria')
  `).run(GRUPO_ID);

  // Create admin user
  await usuariosService.sincronizarUsuario({
    uid: 'admin-1',
    email: 'admin@test.com',
    nombre: 'Admin User',
    emailVerificado: true,
  });
  // Add admin to group
  mockDb.prepare(`
    INSERT INTO UsuariosGrupos (id, grupoId, usuarioId, rol, estaSancionado, fechaIngreso)
    VALUES (?, ?, 'admin-1', 'admin', 0, '2026-01-01T00:00:00.000Z')
  `).run(crypto.randomUUID(), GRUPO_ID);

  // Create regular users
  await usuariosService.sincronizarUsuario({
    uid: 'user-1',
    email: 'user1@test.com',
    nombre: 'User Uno',
    emailVerificado: true,
  });
  mockDb.prepare(`
    INSERT INTO UsuariosGrupos (id, grupoId, usuarioId, rol, estaSancionado, fechaIngreso)
    VALUES (?, ?, 'user-1', 'jugador', 0, '2026-01-01T00:00:00.000Z')
  `).run(crypto.randomUUID(), GRUPO_ID);

  await usuariosService.sincronizarUsuario({
    uid: 'user-2',
    email: 'user2@test.com',
    nombre: 'User Dos',
    emailVerificado: true,
  });
  mockDb.prepare(`
    INSERT INTO UsuariosGrupos (id, grupoId, usuarioId, rol, estaSancionado, fechaIngreso)
    VALUES (?, ?, 'user-2', 'jugador', 0, '2026-01-01T00:00:00.000Z')
  `).run(crypto.randomUUID(), GRUPO_ID);

  await usuariosService.sincronizarUsuario({
    uid: 'user-3',
    email: 'user3@test.com',
    nombre: 'User Tres',
    emailVerificado: true,
  });
  mockDb.prepare(`
    INSERT INTO UsuariosGrupos (id, grupoId, usuarioId, rol, estaSancionado, fechaIngreso)
    VALUES (?, ?, 'user-3', 'jugador', 0, '2026-01-01T00:00:00.000Z')
  `).run(crypto.randomUUID(), GRUPO_ID);

  // Create a match for testing ranking/movements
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

  // Set formation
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

  // Add some initial points movements for testing
  const now = new Date().toISOString();
  mockDb.prepare(`
    INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mov-1', 'user-1', GRUPO_ID, partido.id, 'rendimiento_gol', 15, 100, 115, '1 gol', now);
  mockDb.prepare(`
    INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mov-2', 'user-1', GRUPO_ID, partido.id, 'rendimiento_asistencia', 10, 115, 125, '1 asistencia', now);
  mockDb.prepare(`
    INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mov-3', 'user-2', GRUPO_ID, partido.id, 'rendimiento_gol', 30, 100, 130, '2 goles', now);
  mockDb.prepare(`
    INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mov-4', 'user-3', GRUPO_ID, null, 'inicial', 100, 0, 100, 'Saldo inicial', now);

  // Update UsuarioPuntos to reflect the movements
  mockDb.prepare(`
    INSERT OR REPLACE INTO UsuarioPuntos (usuarioId, saldo, actualizadoEn, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios, ultimaActualizacionRendimiento)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('user-1', 125, now, 25, 0, 0, now);
  mockDb.prepare(`
    INSERT OR REPLACE INTO UsuarioPuntos (usuarioId, saldo, actualizadoEn, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios, ultimaActualizacionRendimiento)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('user-2', 130, now, 30, 0, 0, now);
  mockDb.prepare(`
    INSERT OR REPLACE INTO UsuarioPuntos (usuarioId, saldo, actualizadoEn, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios, ultimaActualizacionRendimiento)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('user-3', 100, now, 0, 0, 0, now);

  // Add some apuesta movements
  mockDb.prepare(`
    INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mov-5', 'user-1', GRUPO_ID, partido.id, 'apuesta_ganada', 50, 125, 175, 'Apuesta ganada', now);
  mockDb.prepare(`
    INSERT OR REPLACE INTO UsuarioPuntos (usuarioId, saldo, actualizadoEn, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios, ultimaActualizacionRendimiento)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('user-1', 175, now, 25, 50, 0, now);

  // Add a premio movement
  mockDb.prepare(`
    INSERT INTO MovimientosPuntos (id, usuarioId, grupoId, partidoId, origen, monto, saldoAnterior, saldoNuevo, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mov-6', 'user-1', GRUPO_ID, null, 'premio_compra', -30, 175, 145, 'Compra premio', now);
  mockDb.prepare(`
    INSERT OR REPLACE INTO UsuarioPuntos (usuarioId, saldo, actualizadoEn, totalGanadoRendimiento, totalGanadoApuestas, totalGastadoPremios, ultimaActualizacionRendimiento)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('user-1', 145, now, 25, 50, 30, now);

  // Make the match 'jugado' for ranking tests
  mockDb.prepare("UPDATE Partidos SET estado = 'jugado' WHERE id = ?").run(partido.id);

  return { partido, grupoId: GRUPO_ID };
}

describe('Puntos API Routes', () => {
  let testData;
  let agent;

  beforeEach(async () => {
    testData = await setupTestData();
    agent = request.agent(app);
  });

  // Helper to get auth header for a user
  function getAuthHeader(uid) {
    return { Authorization: `Bearer test-token-${uid}` };
  }

  describe('GET /api/grupos/:grupoId/puntos/config', () => {
    test('returns config for member', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(res.body).toHaveProperty('puntosPorGol');
      expect(res.body).toHaveProperty('puntosPorAsistencia');
      expect(res.body).toHaveProperty('puntosPorMVP');
      expect(res.body).toHaveProperty('puntosPorValoracionPromedio');
      expect(res.body).toHaveProperty('puntosPorPrimeraVictoria');
      expect(res.body).toHaveProperty('maxPuntosPorPartido');
      expect(res.body).toHaveProperty('maxPuntosPorSemana');
      expect(res.body).toHaveProperty('porcentajeCasaRendimiento');
      expect(res.body).toHaveProperty('activo');
    });

    test('401 without token', async () => {
      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .expect(401);
    });

    test('403 non-member', async () => {
      await usuariosService.sincronizarUsuario({
        uid: 'outsider',
        email: 'outsider@test.com',
        nombre: 'Outsider',
        emailVerificado: true,
      });

      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .set(getAuthHeader('outsider'))
        .expect(403);
    });
  });

  describe('PUT /api/grupos/:grupoId/puntos/config', () => {
    test('admin can update config', async () => {
      const res = await agent
        .put(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .set(getAuthHeader('admin-1'))
        .send({ puntosPorGol: 20, maxPuntosPorPartido: 80 })
        .expect(200);

      expect(res.body.puntosPorGol).toBe(20);
      expect(res.body.maxPuntosPorPartido).toBe(80);
      // Other fields should remain unchanged
      expect(res.body.puntosPorAsistencia).toBe(10);
    });

    test('403 non-admin', async () => {
      await agent
        .put(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .set(getAuthHeader('user-1'))
        .send({ puntosPorGol: 20 })
        .expect(403);
    });

    test('400 invalid values (negative)', async () => {
      await agent
        .put(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .set(getAuthHeader('admin-1'))
        .send({ puntosPorGol: -5 })
        .expect(400);
    });

    test('400 invalid values (non-numeric)', async () => {
      await agent
        .put(`/api/grupos/${GRUPO_ID}/puntos/config`)
        .set(getAuthHeader('admin-1'))
        .send({ maxPuntosPorPartido: 'abc' })
        .expect(400);
    });
  });

  describe('GET /api/grupos/:grupoId/puntos/movimientos', () => {
    test('returns paginated movements for current user', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(Array.isArray(res.body.movimientos)).toBe(true);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination).toHaveProperty('page');
      expect(res.body.pagination).toHaveProperty('limit');
      expect(res.body.pagination).toHaveProperty('total');
      expect(res.body.movimientos.length).toBeGreaterThan(0);

      // Check movement structure
      const mov = res.body.movimientos[0];
      expect(mov).toHaveProperty('id');
      expect(mov).toHaveProperty('origen');
      expect(mov).toHaveProperty('monto');
      expect(mov).toHaveProperty('saldoAnterior');
      expect(mov).toHaveProperty('saldoNuevo');
      expect(mov).toHaveProperty('descripcion');
      expect(mov).toHaveProperty('fecha');
    });

    test('filters by origen', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos?origen=rendimiento_gol`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(res.body.movimientos.length).toBeGreaterThan(0);
      expect(res.body.movimientos.every(m => m.origen === 'rendimiento_gol')).toBe(true);
    });

    test('filters by fechaDesde', async () => {
      const fechaDesde = new Date(Date.now() - 86400000).toISOString(); // yesterday
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos?fechaDesde=${fechaDesde}`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(res.body.movimientos.length).toBeGreaterThan(0);
    });

    test('filters by fechaHasta', async () => {
      const fechaHasta = new Date(Date.now() + 86400000).toISOString(); // tomorrow
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos?fechaHasta=${fechaHasta}`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(res.body.movimientos.length).toBeGreaterThan(0);
    });

    test('pagination works with page and limit', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos?page=1&limit=2`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(res.body.movimientos.length).toBeLessThanOrEqual(2);
      expect(res.body.pagination.page).toBe(1);
      expect(res.body.pagination.limit).toBe(2);
    });

    test('returns 401 without auth token', async () => {
      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos`)
        .expect(401);
    });

    test('returns 403 for non-member', async () => {
      await usuariosService.sincronizarUsuario({
        uid: 'outsider',
        email: 'outsider@test.com',
        nombre: 'Outsider',
        emailVerificado: true,
      });

      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos`)
        .set(getAuthHeader('outsider'))
        .expect(403);
    });
  });

  describe('GET /api/grupos/:grupoId/puntos/movimientos/:usuarioId (admin)', () => {
    test('admin can see other user movements', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos/user-2`)
        .set(getAuthHeader('admin-1'))
        .expect(200);

      expect(Array.isArray(res.body.movimientos)).toBe(true);
      expect(res.body.movimientos.length).toBeGreaterThan(0);
      // All movements should be for user-2
      expect(res.body.movimientos.every(m => m.usuarioId === 'user-2')).toBe(true);
    });

    test('403 non-admin', async () => {
      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos/user-2`)
        .set(getAuthHeader('user-1'))
        .expect(403);
    });

    test('404 for non-existent user in group', async () => {
      // Create a user not in the group
      await usuariosService.sincronizarUsuario({
        uid: 'user-not-in-group',
        email: 'notingroup@test.com',
        nombre: 'Not In Group',
        emailVerificado: true,
      });

      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/movimientos/user-not-in-group`)
        .set(getAuthHeader('admin-1'))
        .expect(404);
    });
  });

  describe('GET /api/grupos/:grupoId/puntos/ranking', () => {
    test('returns ranking rendimiento semana', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking?periodo=semana`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(Array.isArray(res.body.ranking)).toBe(true);
      expect(res.body.ranking.length).toBeGreaterThan(0);
      expect(res.body.ranking[0]).toHaveProperty('usuarioId');
      expect(res.body.ranking[0]).toHaveProperty('nombre');
      expect(res.body.ranking[0]).toHaveProperty('puntosRendimiento');
      expect(res.body.ranking[0]).toHaveProperty('posicion');
    });

    test('returns ranking rendimiento mes', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking?periodo=mes`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(Array.isArray(res.body.ranking)).toBe(true);
    });

    test('returns ranking rendimiento total', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking?periodo=total`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(Array.isArray(res.body.ranking)).toBe(true);
    });

    test('defaults to total when periodo not specified', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(Array.isArray(res.body.ranking)).toBe(true);
    });

    test('returns 400 for invalid periodo', async () => {
      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking?periodo=invalido`)
        .set(getAuthHeader('user-1'))
        .expect(400);
    });

    test('returns 401 without auth token', async () => {
      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking`)
        .expect(401);
    });

    test('returns 403 for non-member', async () => {
      await usuariosService.sincronizarUsuario({
        uid: 'outsider',
        email: 'outsider@test.com',
        nombre: 'Outsider',
        emailVerificado: true,
      });

      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/ranking`)
        .set(getAuthHeader('outsider'))
        .expect(403);
    });
  });

  describe('GET /api/grupos/:grupoId/puntos/estadisticas', () => {
    test('returns user stats: totalRendimiento, totalApuestas, desglose por tipo', async () => {
      const res = await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/estadisticas`)
        .set(getAuthHeader('user-1'))
        .expect(200);

      expect(res.body).toHaveProperty('totalRendimiento');
      expect(res.body).toHaveProperty('totalApuestas');
      expect(res.body).toHaveProperty('desglose');

      expect(res.body.desglose).toHaveProperty('rendimiento_gol');
      expect(res.body.desglose).toHaveProperty('rendimiento_asistencia');
      expect(res.body.desglose).toHaveProperty('rendimiento_mvp');
      expect(res.body.desglose).toHaveProperty('rendimiento_valoracion');
      expect(res.body.desglose).toHaveProperty('rendimiento_victoria');
      expect(res.body.desglose).toHaveProperty('apuesta_ganada');
      expect(res.body.desglose).toHaveProperty('apuesta_perdida');
      expect(res.body.desglose).toHaveProperty('apuesta_reembolso');
      expect(res.body.desglose).toHaveProperty('premio_compra');
      expect(res.body.desglose).toHaveProperty('premio_reembolso');
      expect(res.body.desglose).toHaveProperty('admin_ajuste');
      expect(res.body.desglose).toHaveProperty('inicial');
    });

    test('returns 401 without auth token', async () => {
      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/estadisticas`)
        .expect(401);
    });

    test('returns 403 for non-member', async () => {
      await usuariosService.sincronizarUsuario({
        uid: 'outsider',
        email: 'outsider@test.com',
        nombre: 'Outsider',
        emailVerificado: true,
      });

      await agent
        .get(`/api/grupos/${GRUPO_ID}/puntos/estadisticas`)
        .set(getAuthHeader('outsider'))
        .expect(403);
    });
  });
});