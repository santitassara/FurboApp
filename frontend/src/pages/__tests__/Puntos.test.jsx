import { render, screen, waitFor, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import Puntos from '../Puntos';
import { AuthProvider } from '../../context/AuthContext';
import { GrupoProvider } from '../../context/GrupoContext';
import * as apuestasApi from '../../services/apuestasApi';

function renderWithProviders(ui) {
  return render(
    <BrowserRouter>
      <AuthProvider>
        <GrupoProvider>{ui}</GrupoProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

describe('Puntos page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Setup default mocks for this test file
    apuestasApi.obtenerSaldo.mockResolvedValue({ saldo: 1250 });
    apuestasApi.obtenerSaldoCasa.mockResolvedValue({ saldo: 5000 });
    apuestasApi.obtenerConfigPuntos.mockResolvedValue({
      puntosPorGol: 15,
      puntosPorAsistencia: 10,
      puntosPorMVP: 25,
      puntosPorValoracionPromedio: 5,
      puntosPorPrimeraVictoria: 20,
      maxPuntosPorPartido: 60,
      maxPuntosPorSemana: 150,
      porcentajeCasaRendimiento: 0.30,
    });
    apuestasApi.obtenerMovimientosPuntos.mockResolvedValue({
      movimientos: [
        { id: '1', origen: 'rendimiento_gol', monto: 30, descripcion: '2 goles vs Rival', fecha: '2026-12-15T22:30:00Z' },
        { id: '2', origen: 'apuesta_ganada', monto: 180, descripcion: 'Apuesta ganada', fecha: '2026-12-14T20:00:00Z' },
      ],
      pagination: { page: 1, totalPages: 1, total: 2 },
    });
    apuestasApi.obtenerRankingPuntos.mockResolvedValue([
      { usuarioId: '1', nombre: 'Juan', puntosRendimiento: 150 },
      { usuarioId: '2', nombre: 'Pedro', puntosRendimiento: 120 },
    ]);
    apuestasApi.obtenerEstadisticasPuntos.mockResolvedValue({
      totalRendimiento: 340,
      totalApuestas: 120,
      desglose: {
        rendimiento_gol: 150,
        rendimiento_asistencia: 50,
        rendimiento_mvp: 100,
        rendimiento_valoracion: 20,
        rendimiento_victoria: 20,
      },
    });
  });

  test('renders saldo, stats cards, movements list, ranking, rules', async () => {
    renderWithProviders(<Puntos />);

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Cargando puntos...')).not.toBeInTheDocument();
    });

    // Check header elements - use flexible matchers since text is split across elements
    await waitFor(() => expect(screen.getByText((content) => content.includes('1,250'))).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Pozo de la casa')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText((content) => content.includes('5,000'))).toBeInTheDocument());

    // Check stats cards
    await waitFor(() => expect(screen.getByText('Esta Semana')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Este Mes')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Total')).toBeInTheDocument());

    // Check stats values (from the mock)
    await waitFor(() => expect(screen.getByText('340')).toBeInTheDocument()); // Total rendimiento
    await waitFor(() => expect(screen.getByText('120')).toBeInTheDocument()); // Total apuestas

    // Check tabs
    await waitFor(() => expect(screen.getByRole('tab', { name: /Movimientos/i })).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('tab', { name: /Ranking/i })).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('tab', { name: /Estadísticas/i })).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('tab', { name: /Reglas/i })).toBeInTheDocument());

    // Check that MovimientosPuntosList is rendered
    await waitFor(() => expect(screen.getByTestId('movimientos-list')).toBeInTheDocument());
  });

  test('renders ranking when ranking tab is clicked', async () => {
    renderWithProviders(<Puntos />);

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Cargando puntos...')).not.toBeInTheDocument();
    });

    // Click on Ranking tab
    const rankingTab = screen.getByRole('tab', { name: /Ranking/i });
    await act(async () => {
      rankingTab.click();
    });

    // Wait for ranking to load
    await waitFor(() => {
      expect(screen.getByText('Ranking por Rendimiento')).toBeInTheDocument();
    });

    // Check ranking data
    await waitFor(() => expect(screen.getByText('Juan')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Pedro')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('150')).toBeInTheDocument());
  });

  test('renders reglas when reglas tab is clicked', async () => {
    renderWithProviders(<Puntos />);

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Cargando puntos...')).not.toBeInTheDocument();
    });

    // Click on Reglas tab
    const reglasTab = screen.getByRole('tab', { name: /Reglas/i });
    await act(async () => {
      reglasTab.click();
    });

    // Wait for reglas to load
    await waitFor(() => {
      expect(screen.getByTestId('reglas-puntos')).toBeInTheDocument();
    });
  });

  test('renders stats when stats tab is clicked', async () => {
    renderWithProviders(<Puntos />);

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Cargando puntos...')).not.toBeInTheDocument();
    });

    // Click on Stats tab
    const statsTab = screen.getByRole('tab', { name: /Estadísticas/i });
    await act(async () => {
      statsTab.click();
    });

    // Wait for stats to load
    await waitFor(() => {
      expect(screen.getByText('Desglose de Puntos por Tipo')).toBeInTheDocument();
    });

    // Check stats data
    await waitFor(() => expect(screen.getByText('Total Rendimiento')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Total Apuestas')).toBeInTheDocument());
  });
});