import { useState, useEffect, useCallback } from 'react';
import clsx from 'clsx';
import { useAuth } from '../context/AuthContext';
import { useGrupo } from '../context/GrupoContext';
import {
  obtenerSaldo,
  obtenerSaldoCasa,
  obtenerRankingPuntos,
  obtenerEstadisticasPuntos,
} from '../services/apuestasApi';
import MovimientosPuntosList from '../components/MovimientosPuntosList';
import ReglasPuntos from '../components/ReglasPuntos';
import PuntosConfig from '../components/PuntosConfig';
import styles from './Puntos.module.css';

const TABS_BASE = [
  { id: 'movimientos', label: 'Movimientos', icono: '📋' },
  { id: 'ranking', label: 'Ranking', icono: '🏆' },
  { id: 'stats', label: 'Estadísticas', icono: '📊' },
  { id: 'reglas', label: 'Reglas', icono: '📖' },
];

const TAB_CONFIGURACION = { id: 'configuracion', label: 'Configuración', icono: '⚙️' };

const PERIODOS = [
  { id: 'semana', label: 'Esta Semana' },
  { id: 'mes', label: 'Este Mes' },
  { id: 'total', label: 'Total' },
];

export default function Puntos() {
  const { perfil } = useAuth();
  const { grupoActivo } = useGrupo();
  const tabs = grupoActivo?.rol === 'admin' ? [...TABS_BASE, TAB_CONFIGURACION] : TABS_BASE;

  // Header data
  const [saldo, setSaldo] = useState(0);
  const [saldoCasa, setSaldoCasa] = useState(0);

  // Stats data
  const [stats, setStats] = useState({
    semana: { rendimiento: 0, apuestas: 0, neto: 0 },
    mes: { rendimiento: 0, apuestas: 0, neto: 0 },
    total: { rendimiento: 0, apuestas: 0, neto: 0 },
  });

  // Ranking data
  const [ranking, setRanking] = useState([]);
  const [periodoRanking, setPeriodoRanking] = useState('mes');
  const [cargandoRanking, setCargandoRanking] = useState(false);

  // Stats detail data
  const [estadisticas, setEstadisticas] = useState(null);
  const [cargandoStats, setCargandoStats] = useState(false);

  // Active tab
  const [tabActivo, setTabActivo] = useState('movimientos');

  // Loading states
  const [cargandoInicial, setCargandoInicial] = useState(true);
  const [error, setError] = useState('');

  const cargarDatosIniciales = useCallback(async () => {
    if (!grupoActivo) return;
    setCargandoInicial(true);
    setError('');
    try {
      const [saldoData, saldoCasaData] = await Promise.all([
        obtenerSaldo(grupoActivo.id),
        obtenerSaldoCasa(grupoActivo.id),
      ]);
      setSaldo(saldoData.saldo || 0);
      setSaldoCasa(saldoCasaData.saldo || 0);
    } catch (err) {
      setError(err.message || 'Error al cargar datos iniciales');
    } finally {
      setCargandoInicial(false);
    }
  }, [grupoActivo]);

  const cargarStats = useCallback(async () => {
    if (!grupoActivo) return;
    setCargandoStats(true);
    try {
      const [semana, mes, total] = await Promise.all([
        obtenerEstadisticasPuntos(grupoActivo.id, 'semana'),
        obtenerEstadisticasPuntos(grupoActivo.id, 'mes'),
        obtenerEstadisticasPuntos(grupoActivo.id, 'total'),
      ]);
      setStats({
        semana: {
          rendimiento: semana.totalRendimiento || 0,
          apuestas: semana.totalApuestas || 0,
          neto: (semana.totalRendimiento || 0) + (semana.totalApuestas || 0),
        },
        mes: {
          rendimiento: mes.totalRendimiento || 0,
          apuestas: mes.totalApuestas || 0,
          neto: (mes.totalRendimiento || 0) + (mes.totalApuestas || 0),
        },
        total: {
          rendimiento: total.totalRendimiento || 0,
          apuestas: total.totalApuestas || 0,
          neto: (total.totalRendimiento || 0) + (total.totalApuestas || 0),
        },
      });
      setEstadisticas(total);
    } catch (err) {
      setError(err.message || 'Error al cargar estadísticas');
    } finally {
      setCargandoStats(false);
    }
  }, [grupoActivo]);

  const cargarRanking = useCallback(async (periodo = 'mes') => {
    if (!grupoActivo) return;
    setCargandoRanking(true);
    try {
      const data = await obtenerRankingPuntos(grupoActivo.id, periodo);
      setRanking(data.ranking || []);
    } catch (err) {
      setError(err.message || 'Error al cargar ranking');
    } finally {
      setCargandoRanking(false);
    }
  }, [grupoActivo]);

  useEffect(() => {
    cargarDatosIniciales();
  }, [cargarDatosIniciales]);

  useEffect(() => {
    cargarStats();
  }, [cargarStats]);

  useEffect(() => {
    cargarRanking(periodoRanking);
  }, [cargarRanking, periodoRanking]);

  const handleCambiarTab = (tabId) => {
    setTabActivo(tabId);
  };

  const handleCambiarPeriodo = (periodo) => {
    setPeriodoRanking(periodo);
  };

  const getStatCardData = (periodo) => {
    const s = stats[periodo];
    return {
      rendimiento: s.rendimiento,
      apuestas: s.apuestas,
      neto: s.neto,
    };
  };

  if (cargandoInicial) {
    return (
      <div className={styles.contenedorCargando}>
        <div className={styles.spinner} />
        <p className={styles.cargandoTexto}>Cargando puntos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.contenedorError}>
        <p className={styles.mensajeError}>{error}</p>
        <button className={styles.botonReintentar} onClick={cargarDatosIniciales}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className={clsx(styles.puntos, 'pageEnter')}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerIzquierda}>
          <h1 className={styles.titulo}>Puntos</h1>
          <p className={styles.subtitulo}>Tu rendimiento y balance de puntos</p>
        </div>
        <div className={styles.saldosContenedor}>
          <div className={styles.saldoContenedor}>
            <span className={styles.saldoEtiqueta}>Saldo</span>
            <span className={styles.saldoValor}>{saldo.toLocaleString()} <span className={styles.saldoUnidad}>pts</span></span>
          </div>
          <div className={styles.casaContenedor}>
            <span className={styles.casaEtiqueta}>Pozo de la casa</span>
            <span className={styles.casaValor}>{saldoCasa.toLocaleString()} <span className={styles.casaUnidad}>pts</span></span>
          </div>
        </div>
      </header>

      {/* Stats Row */}
      <div className={styles.statsRow}>
        {PERIODOS.map((periodo) => {
          const data = getStatCardData(periodo.id);
          return (
            <div key={periodo.id} className={styles.statCard}>
              <div className={styles.statCardHeader}>
                <span className={styles.statCardTitulo}>{periodo.label}</span>
              </div>
              <div className={styles.statCardValores}>
                <div className={clsx(styles.statItem, styles.rendimiento)}>
                  <span className={styles.statLabel}>Rendimiento</span>
                  <span className={styles.statValor}>{data.rendimiento.toLocaleString()}</span>
                </div>
                <div className={clsx(styles.statItem, styles.apuestas)}>
                  <span className={styles.statLabel}>Apuestas</span>
                  <span className={styles.statValor}>{data.apuestas.toLocaleString()}</span>
                </div>
                <div className={clsx(styles.statItem, styles.neto)}>
                  <span className={styles.statLabel}>Neto</span>
                  <span className={styles.statValor}>{data.neto.toLocaleString()}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className={styles.tabs} role="tablist" aria-label="Secciones de puntos">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={tabActivo === tab.id}
            className={clsx(
              styles.tab,
              tabActivo === tab.id && styles.tabActivo
            )}
            onClick={() => handleCambiarTab(tab.id)}
          >
            <span className={styles.tabIcono} aria-hidden="true">{tab.icono}</span>
            <span className={styles.tabLabel}>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className={styles.tabContent}>
        {tabActivo === 'movimientos' && (
          <div className={styles.tabPanel} role="tabpanel" id="movimientos-panel">
            <MovimientosPuntosList />
          </div>
        )}

        {tabActivo === 'ranking' && (
          <div className={styles.tabPanel} role="tabpanel" id="ranking-panel">
            <div className={styles.rankingHeader}>
              <h3 className={styles.rankingTitulo}>Ranking por Rendimiento</h3>
              <div className={styles.periodoSelector} role="group" aria-label="Período del ranking">
                {PERIODOS.map((periodo) => (
                  <button
                    key={periodo.id}
                    className={clsx(
                      styles.periodoBoton,
                      periodoRanking === periodo.id && styles.periodoActivo
                    )}
                    onClick={() => handleCambiarPeriodo(periodo.id)}
                  >
                    {periodo.label}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.rankingContenedor}>
              {cargandoRanking ? (
                <div className={styles.rankingCargando}>
                  <div className={styles.spinnerChico} />
                  <span>Cargando ranking...</span>
                </div>
              ) : ranking.length === 0 ? (
                <div className={styles.rankingVacio}>
                  <p>No hay datos de ranking para este período</p>
                </div>
              ) : (
                <table className={styles.rankingTabla} role="table">
                  <thead>
                    <tr>
                      <th scope="col" className={styles.rankingTh}>Pos.</th>
                      <th scope="col" className={styles.rankingTh}>Jugador</th>
                      <th scope="col" className={styles.rankingThPts}>Pts Rendimiento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranking.map((jugador, index) => (
                      <tr key={jugador.usuarioId} className={clsx(styles.rankingTr, index < 3 && styles.rankingTop)}>
                        <td className={styles.rankingPos}>
                          <span className={clsx(styles.posicion, index === 0 && styles.oro, index === 1 && styles.plata, index === 2 && styles.bronce)}>
                            {index + 1}
                          </span>
                        </td>
                        <td className={styles.rankingNombre}>
                          {jugador.nombre}
                          {jugador.usuarioId === perfil?.uid && (
                            <span className={styles.yoBadge}>(Tú)</span>
                          )}
                        </td>
                        <td className={styles.rankingPuntos}>{jugador.puntosRendimiento.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tabActivo === 'stats' && (
          <div className={styles.tabPanel} role="tabpanel" id="stats-panel">
            <h3 className={styles.statsTitulo}>Desglose de Puntos por Tipo</h3>
            {cargandoStats ? (
              <div className={styles.statsCargando}>
                <div className={styles.spinnerChico} />
                <span>Cargando estadísticas...</span>
              </div>
            ) : estadisticas && estadisticas.desglose ? (
              <div className={styles.statsDesglose}>
                {Object.entries(estadisticas.desglose).map(([tipo, valor]) => {
                  const config = {
                    rendimiento_gol: { label: 'Goles', icono: '⚽', color: 'green' },
                    rendimiento_asistencia: { label: 'Asistencias', icono: '🎯', color: 'blue' },
                    rendimiento_mvp: { label: 'MVP', icono: '🏆', color: 'yellow' },
                    rendimiento_valoracion: { label: 'Valoración ≥ 8', icono: '⭐', color: 'purple' },
                    rendimiento_victoria: { label: '1ª Victoria semanal', icono: '🥇', color: 'orange' },
                  }[tipo] || { label: tipo, icono: '📝', color: 'gray' };
                  const puntos = valor.totalGanado || 0;
                  return (
                    <div key={tipo} className={clsx(styles.statBar, styles[config.color])}>
                      <div className={styles.statBarInfo}>
                        <span className={styles.statBarIcono} aria-hidden="true">{config.icono}</span>
                        <span className={styles.statBarLabel}>{config.label}</span>
                      </div>
                      <div className={styles.statBarValor}>
                        <span className={styles.statBarNumero}>{puntos.toLocaleString()} pts</span>
                        <div className={styles.barContainer}>
                          <div
                            className={styles.barFill}
                            style={{ width: `${Math.min(100, (puntos / (estadisticas.totalRendimiento || 1)) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className={styles.statsVacio}>
                <p>No hay datos de estadísticas disponibles</p>
              </div>
            )}
            <div className={styles.statsTotales}>
              <div className={clsx(styles.totalCard, styles.totalRendimiento)}>
                <span className={styles.totalLabel}>Total Rendimiento</span>
                <span className={styles.totalValor}>{estadisticas?.totalRendimiento?.toLocaleString() || 0} pts</span>
              </div>
              <div className={clsx(styles.totalCard, styles.totalApuestas)}>
                <span className={styles.totalLabel}>Total Apuestas</span>
                <span className={styles.totalValor}>{estadisticas?.totalApuestas?.toLocaleString() || 0} pts</span>
              </div>
            </div>
          </div>
        )}

        {tabActivo === 'reglas' && (
          <div className={styles.tabPanel} role="tabpanel" id="reglas-panel">
            <ReglasPuntos />
          </div>
        )}

        {tabActivo === 'configuracion' && (
          <div className={styles.tabPanel} role="tabpanel" id="configuracion-panel">
            <PuntosConfig grupoId={grupoActivo.id} />
          </div>
        )}
      </div>
    </div>
  );
}