import { useState, useEffect, useCallback } from 'react';
import clsx from 'clsx';
import { obtenerMovimientosPuntos } from '../services/apuestasApi';
import { useGrupo } from '../context/GrupoContext';
import styles from './MovimientosPuntosList.module.css';

const FILTROS = [
  { id: 'todos', label: 'Todos' },
  { id: 'rendimiento', label: 'Rendimiento' },
  { id: 'apuestas', label: 'Apuestas' },
  { id: 'premios', label: 'Premios' },
];

const ORIGEN_CONFIG = {
  rendimiento_gol: { icono: '⚽', label: 'Rendimiento', color: 'rendimiento' },
  rendimiento_asistencia: { icono: '🎯', label: 'Rendimiento', color: 'rendimiento' },
  rendimiento_mvp: { icono: '🏆', label: 'Rendimiento', color: 'rendimiento' },
  rendimiento_valoracion: { icono: '⭐', label: 'Rendimiento', color: 'rendimiento' },
  rendimiento_victoria: { icono: '🥇', label: 'Rendimiento', color: 'rendimiento' },
  apuesta_ganada: { icono: '🎲', label: 'Apuesta ganada', color: 'apuestas' },
  premio_canjeado: { icono: '🎁', label: 'Premio canjeado', color: 'gastos' },
  reembolso: { icono: '🔄', label: 'Reembolso', color: 'reembolso' },
  gasto: { icono: '💸', label: 'Gasto', color: 'gastos' },
};

export default function MovimientosPuntosList() {
  const { grupoActivo } = useGrupo();
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [pagina, setPagina] = useState(1);
  const [filtroActivo, setFiltroActivo] = useState('todos');
  const [hayMas, setHayMas] = useState(false);

  const cargarMovimientos = useCallback(async (page = 1, append = false) => {
    if (!grupoActivo) return;

    if (!append) setCargando(true);
    setError('');

    try {
      const params = { page, limit: 20 };
      if (filtroActivo !== 'todos') {
        params.origen = filtroActivo;
      }

      const data = await obtenerMovimientosPuntos(grupoActivo.id, params);

      if (append) {
        setMovimientos(prev => [...prev, ...data.movimientos]);
      } else {
        setMovimientos(data.movimientos);
      }
      setPagina(data.pagination.page);
      setHayMas(data.pagination.page < data.pagination.totalPages);
    } catch (err) {
      setError(err.message || 'Error al cargar movimientos');
    } finally {
      setCargando(false);
    }
  }, [grupoActivo, filtroActivo]);

  useEffect(() => {
    cargarMovimientos(1, false);
  }, [cargarMovimientos]);

  const handleCambiarFiltro = useCallback((filtro) => {
    setFiltroActivo(filtro);
    setPagina(1);
    cargarMovimientos(1, false);
  }, [cargarMovimientos]);

  const handleCargarMas = useCallback(() => {
    if (!cargando && hayMas) {
      cargarMovimientos(pagina + 1, true);
    }
  }, [cargando, hayMas, pagina, cargarMovimientos]);

  const formatearFecha = (fechaISO) => {
    const fecha = new Date(fechaISO);
    return fecha.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const obtenerColorMonto = (monto) => {
    return monto >= 0 ? styles.montoPositivo : styles.montoNegativo;
  };

  const formatearMonto = (monto) => {
    const signo = monto >= 0 ? '+' : '';
    return `${signo}${monto.toLocaleString()}`;
  };

  if (cargando && movimientos.length === 0) {
    return (
      <div className={styles.cargando}>
        <div className={styles.spinner} />
        <p>Cargando movimientos...</p>
      </div>
    );
  }

  if (error && movimientos.length === 0) {
    return (
      <div className={styles.error}>
        <p>{error}</p>
        <button className={styles.botonReintentar} onClick={() => cargarMovimientos(1, false)}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className={styles.contenedor} data-testid="movimientos-list">
      {/* Filtros */}
      <div className={styles.filtros} role="tablist" aria-label="Filtrar movimientos">
        {FILTROS.map((filtro) => (
          <button
            key={filtro.id}
            role="tab"
            aria-selected={filtroActivo === filtro.id}
            className={clsx(
              styles.filtroBoton,
              filtroActivo === filtro.id && styles.filtroActivo
            )}
            onClick={() => handleCambiarFiltro(filtro.id)}
          >
            {filtro.label}
          </button>
        ))}
      </div>

      {/* Lista de movimientos */}
      <div className={styles.lista} role="list">
        {movimientos.length === 0 ? (
          <div className={styles.vacio}>
            <p>No hay movimientos para mostrar</p>
          </div>
        ) : (
          <>
            {movimientos.map((mov) => {
              const config = ORIGEN_CONFIG[mov.origen] || { icono: '📝', label: mov.origen, color: 'neutro' };
              return (
                <div key={mov.id} className={styles.item} role="listitem">
                  <div className={clsx(styles.origen, styles[config.color])}>
                    <span className={styles.icono} aria-hidden="true">{config.icono}</span>
                    <span className={styles.origenLabel}>{config.label}</span>
                  </div>
                  <div className={styles.descripcion}>{mov.descripcion}</div>
                  <div className={clsx(styles.monto, obtenerColorMonto(mov.monto))}>
                    {formatearMonto(mov.monto)}
                  </div>
                  <div className={styles.fecha}>{formatearFecha(mov.fecha)}</div>
                </div>
              );
            })}
            {hayMas && (
              <button
                className={styles.cargarMas}
                onClick={handleCargarMas}
                disabled={cargando}
              >
                {cargando ? 'Cargando...' : 'Cargar más'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}