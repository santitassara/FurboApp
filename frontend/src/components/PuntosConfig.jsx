import { useState, useEffect, useCallback } from 'react';
import clsx from 'clsx';
import {
  obtenerConfigPuntos,
  actualizarConfigPuntos,
} from '../services/apuestasApi';
import styles from './PuntosConfig.module.css';
import Boton from './Boton';

const CAMPOS = [
  {
    clave: 'puntosPorGol',
    label: 'Puntos por gol',
    descripcion: 'Puntos que se otorgan por cada gol anotado',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'puntosPorAsistencia',
    label: 'Puntos por asistencia',
    descripcion: 'Puntos que se otorgan por cada asistencia',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'puntosPorMVP',
    label: 'Puntos por MVP',
    descripcion: 'Puntos que se otorgan al jugador destacado del partido',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'puntosPorValoracionPromedio',
    label: 'Puntos por valoración ≥ 8',
    descripcion: 'Puntos si el promedio olímpico de valoración es 8 o más',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'puntosPorPrimeraVictoria',
    label: 'Puntos por primera victoria',
    descripcion: 'Puntos por la primera victoria del equipo en el grupo',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'maxPuntosPorPartido',
    label: 'Máx puntos por partido',
    descripcion: 'Techo de puntos de rendimiento por jugador en un partido',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'maxPuntosPorSemana',
    label: 'Límite puntos por semana',
    descripcion: 'Máximo de puntos de rendimiento por usuario en 7 días',
    tipo: 'number',
    min: 0,
  },
  {
    clave: 'porcentajeCasaRendimiento',
    label: 'Porcentaje casa rendimiento',
    descripcion: '% del pozo de la casa redistribuido entre jugadores (0 a 1)',
    tipo: 'number',
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    clave: 'activo',
    label: 'Sistema de puntos activo',
    descripcion: 'Si está desactivado, no se otorgan puntos de rendimiento',
    tipo: 'boolean',
  },
];

export default function PuntosConfig({ grupoId }) {
  const [config, setConfig] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const cargarConfig = useCallback(async () => {
    if (!grupoId) return;
    setCargando(true);
    setError('');
    try {
      const config = await obtenerConfigPuntos(grupoId);
      setConfig(config);
    } catch (err) {
      setError(err.message || 'Error al cargar configuración');
    } finally {
      setCargando(false);
    }
  }, [grupoId]);

  useEffect(() => {
    cargarConfig();
  }, [cargarConfig]);

  const handleCambio = (clave, valor) => {
    setConfig((prev) => ({ ...prev, [clave]: valor }));
  };

  const handleGuardar = async (evento) => {
    evento.preventDefault();
    if (!config) return;
    setGuardando(true);
    setError('');
    setMensaje('');
    try {
      const cuerpo = {
        puntosPorGol: Number(config.puntosPorGol),
        puntosPorAsistencia: Number(config.puntosPorAsistencia),
        puntosPorMVP: Number(config.puntosPorMVP),
        puntosPorValoracionPromedio: Number(config.puntosPorValoracionPromedio),
        puntosPorPrimeraVictoria: Number(config.puntosPorPrimeraVictoria),
        maxPuntosPorPartido: Number(config.maxPuntosPorPartido),
        maxPuntosPorSemana: Number(config.maxPuntosPorSemana),
        porcentajeCasaRendimiento: Number(config.porcentajeCasaRendimiento),
        activo: config.activo ? 1 : 0,
      };
      await actualizarConfigPuntos(grupoId, cuerpo);
      setMensaje('Configuración guardada con éxito.');
      await cargarConfig();
    } catch (err) {
      setError(err.message || 'Error al guardar configuración');
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <div className={styles.contenedor}>
        <div className={styles.cargando}>
          <p>Cargando configuración...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.contenedor}>
        <div className={styles.error}>
          <p>{error}</p>
          <Boton onClick={cargarConfig} variante="ghost">Reintentar</Boton>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.contenedor}>
      <h2 className={styles.titulo}>Configuración de Puntos por Rendimiento</h2>
      <p className={styles.subtitulo}>
        Ajustá los valores de puntos y límites para el grupo
      </p>

      {mensaje && <p className={styles.mensajeExito}>{mensaje}</p>}
      {error && <p className={styles.mensajeError}>{error}</p>}

      <form onSubmit={handleGuardar} className={styles.formulario}>
        <div className={styles.camposGrid}>
          {CAMPOS.map((campo) => (
            <div key={campo.clave} className={styles.campo}>
              <label className={styles.label}>
                {campo.label}
              </label>
              <span className={styles.descripcion}>{campo.descripcion}</span>
              {campo.tipo === 'boolean' ? (
                <label className={styles.switchLabel}>
                  <input
                    type="checkbox"
                    checked={Boolean(config[campo.clave])}
                    onChange={(e) => handleCambio(campo.clave, e.target.checked)}
                    className={styles.switchInput}
                  />
                  <span className={styles.switchSlider} />
                </label>
              ) : (
                <input
                  type={campo.tipo}
                  min={campo.min}
                  max={campo.max}
                  step={campo.step}
                  value={config[campo.clave] ?? ''}
                  onChange={(e) => handleCambio(campo.clave, e.target.value)}
                  className={styles.input}
                  required
                />
              )}
            </div>
          ))}
        </div>

        <div className={styles.acciones}>
          <Boton type="submit" variante="primario" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar cambios'}
          </Boton>
        </div>
      </form>
    </div>
  );
}
