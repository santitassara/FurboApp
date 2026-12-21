const { crearDbDeTest } = require('../helpers/testDb');

const mockDb = crearDbDeTest();
jest.mock('../../src/config/db', () => ({ db: mockDb }));

const { db } = require('../../src/config/db');

describe('Reward Points DB Migration', () => {
  test('ConfiguracionPuntos table exists with defaults', () => {
    const row = db.prepare('SELECT * FROM ConfiguracionPuntos WHERE id = 1').get();
    expect(row).toBeDefined();
    expect(row.puntosPorGol).toBe(15);
    expect(row.puntosPorAsistencia).toBe(10);
    expect(row.puntosPorMVP).toBe(25);
    expect(row.puntosPorValoracionPromedio).toBe(5);
    expect(row.puntosPorPrimeraVictoria).toBe(20);
    expect(row.maxPuntosPorPartido).toBe(60);
    expect(row.maxPuntosPorSemana).toBe(150);
    expect(row.porcentajeCasaRendimiento).toBe(0.30);
    expect(row.activo).toBe(1);
  });

  test('MovimientosPuntos table exists with correct schema', () => {
    const cols = db.prepare('PRAGMA table_info(MovimientosPuntos)').all();
    const names = cols.map(c => c.name);
    expect(names).toContain('id');
    expect(names).toContain('usuarioId');
    expect(names).toContain('grupoId');
    expect(names).toContain('partidoId');
    expect(names).toContain('origen');
    expect(names).toContain('monto');
    expect(names).toContain('saldoAnterior');
    expect(names).toContain('saldoNuevo');
    expect(names).toContain('metadata');
    expect(names).toContain('descripcion');
    expect(names).toContain('fecha');
  });

  test('UsuarioPuntos has denormalized columns', () => {
    const cols = db.prepare('PRAGMA table_info(UsuarioPuntos)').all();
    const names = cols.map(c => c.name);
    expect(names).toContain('totalGanadoRendimiento');
    expect(names).toContain('totalGanadoApuestas');
    expect(names).toContain('totalGastadoPremios');
    expect(names).toContain('ultimaActualizacionRendimiento');
  });

  test('MovimientosPuntos origen CHECK includes all rendimiento types', () => {
    const createSql = db.prepare(`
      SELECT sql FROM sqlite_master
      WHERE type='table' AND name='MovimientosPuntos'
    `).get().sql;
    expect(createSql).toContain("rendimiento_gol");
    expect(createSql).toContain("rendimiento_asistencia");
    expect(createSql).toContain("rendimiento_mvp");
    expect(createSql).toContain("rendimiento_valoracion");
    expect(createSql).toContain("rendimiento_victoria");
    expect(createSql).not.toContain("rendimiento_fairplay"); // removed per spec
  });
});