-- ConfiguracionPuntos (singleton)
CREATE TABLE ConfiguracionPuntos (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  puntosPorGol INTEGER NOT NULL DEFAULT 15,
  puntosPorAsistencia INTEGER NOT NULL DEFAULT 10,
  puntosPorMVP INTEGER NOT NULL DEFAULT 25,
  puntosPorValoracionPromedio INTEGER NOT NULL DEFAULT 5,
  puntosPorPrimeraVictoria INTEGER NOT NULL DEFAULT 20,
  maxPuntosPorPartido INTEGER NOT NULL DEFAULT 60,
  maxPuntosPorSemana INTEGER NOT NULL DEFAULT 150,
  porcentajeCasaRendimiento REAL NOT NULL DEFAULT 0.30,
  activo INTEGER NOT NULL DEFAULT 1,
  actualizadoEn TEXT NOT NULL
);
INSERT INTO ConfiguracionPuntos (id, actualizadoEn) VALUES (1, datetime('now'));

-- MovimientosPuntos (ledger)
CREATE TABLE MovimientosPuntos (
  id TEXT PRIMARY KEY,
  usuarioId TEXT NOT NULL REFERENCES Usuarios(uid),
  grupoId TEXT REFERENCES Grupos(id),
  partidoId TEXT REFERENCES Partidos(id),
  origen TEXT NOT NULL CHECK (origen IN (
    'inicial', 'apuesta_ganada', 'apuesta_perdida', 'apuesta_reembolso',
    'rendimiento_gol', 'rendimiento_asistencia', 'rendimiento_mvp',
    'rendimiento_valoracion', 'rendimiento_victoria', 'rendimiento_pozo_casa',
    'premio_compra', 'premio_reembolso', 'admin_ajuste'
  )),
  monto INTEGER NOT NULL,
  saldoAnterior INTEGER NOT NULL,
  saldoNuevo INTEGER NOT NULL,
  metadata TEXT,
  descripcion TEXT NOT NULL,
  fecha TEXT NOT NULL
);
CREATE INDEX idx_movimientos_usuario_fecha ON MovimientosPuntos(usuarioId, fecha DESC);
CREATE INDEX idx_movimientos_partido ON MovimientosPuntos(partidoId);
CREATE INDEX idx_movimientos_origen ON MovimientosPuntos(origen);

-- UsuarioPuntos denormalized columns
ALTER TABLE UsuarioPuntos ADD COLUMN totalGanadoRendimiento INTEGER DEFAULT 0;
ALTER TABLE UsuarioPuntos ADD COLUMN totalGanadoApuestas INTEGER DEFAULT 0;
ALTER TABLE UsuarioPuntos ADD COLUMN totalGastadoPremios INTEGER DEFAULT 0;
ALTER TABLE UsuarioPuntos ADD COLUMN ultimaActualizacionRendimiento TEXT;