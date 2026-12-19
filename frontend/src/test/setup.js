import '@testing-library/jest-dom';
import { vi } from 'vitest';
import React from 'react';

// Stable mock objects to prevent infinite loops
const mockGrupoActivo = { id: 'test-grupo-id', nombre: 'Test Grupo' };
const mockMisGrupos = [{ id: 'test-grupo-id', nombre: 'Test Grupo' }];
const mockPerfil = { uid: 'test-uid', nombre: 'Test User', email: 'test@test.com' };

// Mock react-router-dom
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({ children, to, ...props }) => React.createElement('a', { href: to, ...props }, children),
  };
});

// Mock firebase
vi.mock('../config/firebase', () => ({
  auth: null,
  googleProvider: null,
}));

// Mock api
vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  SERVER_URL: 'http://localhost:4000',
}));

// Mock context providers
vi.mock('../context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({
    perfil: mockPerfil,
    usuarioFirebase: null,
    cargando: false,
    errorAuth: '',
    iniciarSesion: vi.fn(),
    iniciarSesionConPassword: vi.fn(),
    registrarse: vi.fn(),
    cerrarSesion: vi.fn(),
    refrescarPerfil: vi.fn(),
    actualizarPosicionesPerfil: vi.fn(),
    actualizarMiPerfil: vi.fn(),
    subirFotoPerfil: vi.fn(),
  }),
  TOKEN_KEY: 'furboapp_token',
}));

vi.mock('../context/GrupoContext', () => ({
  GrupoProvider: ({ children }) => children,
  useGrupo: () => ({
    grupoActivo: mockGrupoActivo,
    misGrupos: mockMisGrupos,
    cargandoGrupos: false,
    errorGrupos: '',
    seleccionarGrupo: vi.fn(),
    crearGrupo: vi.fn(),
    unirseAGrupo: vi.fn(),
    abandonarGrupo: vi.fn(),
    refrescarGrupos: vi.fn(),
  }),
  GRUPO_ACTIVO_KEY: 'furboapp_grupo_activo_id',
}));

// Mock servicios - basic mocks, tests will override with specific mocks
vi.mock('../services/apuestasApi', () => ({
  obtenerSaldo: vi.fn().mockResolvedValue({ saldo: 1250 }),
  obtenerSaldoCasa: vi.fn().mockResolvedValue({ saldo: 5000 }),
  obtenerConfigPuntos: vi.fn().mockResolvedValue({
    puntosPorGol: 15,
    puntosPorAsistencia: 10,
    puntosPorMVP: 25,
    puntosPorValoracionPromedio: 5,
    puntosPorPrimeraVictoria: 20,
    maxPuntosPorPartido: 60,
    maxPuntosPorSemana: 150,
    porcentajeCasaRendimiento: 0.30,
  }),
  obtenerMovimientosPuntos: vi.fn().mockResolvedValue({
    movimientos: [],
    pagination: { page: 1, totalPages: 1, total: 0 },
  }),
  obtenerRankingPuntos: vi.fn().mockResolvedValue([]),
  obtenerEstadisticasPuntos: vi.fn().mockResolvedValue({
    totalRendimiento: 0,
    totalApuestas: 0,
    desglose: {},
  }),
}));

// Mock components
vi.mock('../components/MovimientosPuntosList', () => ({
  default: () => React.createElement('div', { 'data-testid': 'movimientos-list' }, 'MovimientosPuntosList'),
}));

vi.mock('../components/ReglasPuntos', () => ({
  default: () => React.createElement('div', { 'data-testid': 'reglas-puntos' }, 'ReglasPuntos'),
}));

// Mock clsx
vi.mock('clsx', () => ({
  default: (...args) => args.filter(Boolean).join(' '),
}));