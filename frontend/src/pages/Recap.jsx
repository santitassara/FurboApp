import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGrupo } from '../context/GrupoContext';
import api from '../services/api';
import { rutaGrupo } from '../utils/rutasGrupo';
import clsx from 'clsx';
import styles from './Recap.module.css';

const CONCEPTS = [
  { id: 'stories', label: 'Historias', icon: '📖' },
  { id: 'match', label: 'Partido del Año', icon: '⚽' },
  { id: 'trophies', label: 'Sala de Trofeos', icon: '🏆' },
  { id: 'general', label: 'General', icon: '📊' },
  { id: 'top5', label: 'Top 5 Grupo', icon: '🥇' },
];

const ICONS = {
  pasto: {
    cover: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /><path d="M19.1 11a5 5 0 0 0-7.6 0" /><line x1="12" y1="21" x2="12" y2="21" /></svg>,
    partidos: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20V16" /></svg>,
    racha: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>,
    titular: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2" /><path d="M8 21h8M12 17v4" /></svg>,
    sancion: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>,
    mvp: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" /></svg>,
    apuestas: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z" /><path d="M21 3.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z" /></svg>,
    veterano: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>,
    final: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2v20" /></svg>,
  },
  timeline: {
    debut: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>,
    racha: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>,
    baja: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" /></svg>,
    vuelta: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
    final: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>,
  },
  trophy: {
    campeon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 20h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2Z" /><path d="M10 4v4M14 4v4" /><path d="M4 14h16" /></svg>,
    motor: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>,
    titular: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2" /><path d="M8 21h8M12 17v4" /></svg>,
    veterano: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>,
    asistencia: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>,
    leccion: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>,
    invicto: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>,
    inmaculada: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>,
  },
  top5: {
    pichichi: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 20h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2Z" /><path d="M10 4v4M14 4v4" /><path d="M4 14h16" /></svg>,
    asistidor: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
    motor: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>,
    mvp: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>,
    apuestas: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z" /><path d="M21 3.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z" /></svg>,
  },
  general: {
    cancha: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>,
    pichichi: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" /></svg>,
  },
};

function getIconClass(color, prefix = 'icon') {
  const map = {
    pasto: `${prefix}Pasto`,
    tarjeta: `${prefix}Tarjeta`,
    albiceleste: `${prefix}Albiceleste`,
    sancion: `${prefix}Sancion`,
  };
  return map[color] || `${prefix}Pasto`;
}

function getPercentileClass(color) {
  const map = {
    pasto: 'percentilePasto',
    tarjeta: 'percentileTarjeta',
    albiceleste: 'percentileAlbiceleste',
    sancion: 'percentileSancion',
  };
  return map[color] || 'percentilePasto';
}

function getEventIconClass(color) {
  const map = {
    pasto: 'iconPastoEvent',
    tarjeta: 'iconTarjetaEvent',
    albiceleste: 'iconAlbicelesteEvent',
    sancion: 'iconSancionEvent',
  };
  return map[color] || 'iconPastoEvent';
}

function getMarkerClass(color) {
  const map = {
    pasto: 'markerPasto',
    tarjeta: 'markerTarjeta',
    albiceleste: 'markerAlbiceleste',
    sancion: 'markerSancion',
  };
  return map[color] || 'markerPasto';
}

function getTop5IconClass(color) {
  const map = {
    pasto: 'iconPastoTop5',
    tarjeta: 'iconTarjetaTop5',
    albiceleste: 'iconAlbicelesteTop5',
  };
  return map[color] || 'iconPastoTop5';
}

function getPosClass(pos) {
  const map = {
    DC: 'posDC',
    MC: 'posMC',
    MI: 'posMI',
    MD: 'posMD',
    POR: 'posPOR',
  };
  return map[pos] || 'posDC';
}

// Elemento que aparece con animación cuando entra en pantalla. Cada uno maneja su propio
// estado, así la clase visible sobrevive a los re-renders del padre.
function Reveal({
  as: Tag = 'div',
  className,
  baseClassName = styles.reveal,
  visibleClassName = styles.revealVisible,
  children,
  ...rest
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -5% 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <Tag ref={ref} className={clsx(baseClassName, className, visible && visibleClassName)} {...rest}>
      {children}
    </Tag>
  );
}

export default function Recap() {
  const { grupoId } = useParams();
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const { grupoActivo } = useGrupo();
  const [recapData, setRecapData] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [activeConcept, setActiveConcept] = useState('stories');
  const [storySlide, setStorySlide] = useState(0);
  const [visibleSlides, setVisibleSlides] = useState(new Set([0]));
  const storyContainerRef = useRef(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareContent, setShareContent] = useState('');

  useEffect(() => {
    async function cargarRecap() {
      if (!grupoActivo || grupoActivo.id !== grupoId) return;
      setCargando(true);
      setError('');
      try {
        const { data } = await api.get(rutaGrupo(grupoId, '/recap'));
        setRecapData(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setCargando(false);
      }
    }
    cargarRecap();
  }, [grupoId, grupoActivo]);

  // Story slides: se revelan al entrar en pantalla y actualizan el slide activo (dots + barra de progreso).
  // Depende de `cargando`/`activeConcept` porque el contenedor no existe hasta que hay datos y la pestaña está activa.
  useEffect(() => {
    if (cargando || activeConcept !== 'stories') return undefined;
    const container = storyContainerRef.current;
    if (!container) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisibleSlides(new Set(Array.from(container.querySelectorAll('[data-slide]'), (_, i) => i)));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const index = Number(entry.target.dataset.slide) - 1;
          if (entry.intersectionRatio >= 0.15) {
            setVisibleSlides((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
          }
          if (entry.intersectionRatio >= 0.5) {
            setStorySlide(index);
          }
        });
      },
      { threshold: [0, 0.15, 0.5, 0.75] }
    );

    container.querySelectorAll('[data-slide]').forEach((slide) => observer.observe(slide));
    return () => observer.disconnect();
  }, [cargando, activeConcept, recapData]);

  if (!grupoActivo || grupoActivo.id !== grupoId) {
    return <div className={styles.contenedorCargando}>Cargando…</div>;
  }

  if (cargando) {
    return <div className={styles.contenedorCargando}>Cargando recap de temporada…</div>;
  }

  if (error) {
    return (
      <div className={styles.contenedorError}>
        <p className={styles.mensajeError}>{error}</p>
        <button className={styles.botonVolver} onClick={() => navigate('/inicio')}>
          Volver al inicio
        </button>
      </div>
    );
  }

  if (!recapData || recapData.temporada === 'Sin datos') {
    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyIcon}>⚽</div>
        <h2>Todavía no hay datos para el recap</h2>
        <p>Juega partidos esta temporada para generar tu recap de fin de año.</p>
        <button className={styles.botonVolver} onClick={() => navigate('/inicio')}>
          Volver al inicio
        </button>
      </div>
    );
  }

  const miEstadistica = recapData.miEstadistica || {};
  const premios = recapData.premios || {};
  const apuestas = recapData.apuestas || {};
  const equipoIdeal = recapData.equipoIdeal || {};
  const percentiles = miEstadistica.percentiles || {};
  const totalPartidos = recapData.statsGenerales?.totalPartidos ?? (recapData.partidos || []).length;
  const anio = recapData.temporada;
  const pj = miEstadistica.pj || 0;
  const goles = miEstadistica.goles || 0;
  const asistencias = miEstadistica.asistencias || 0;
  const mvps = miEstadistica.mvps || 0;
  const sanciones = miEstadistica.sanciones || 0;
  const rachaMax = miEstadistica.rachaMax || 0;
  const asistenciasPct = miEstadistica.asistenciaPct ?? Math.round(pj / Math.max(totalPartidos, 1) * 100);
  const titularPct = pj > 0 ? Math.round((miEstadistica.pjTitular || 0) / pj * 100) : 0;
  const apuestasGanadas = apuestas.apuestasGanadas || 0;
  const apuestasResueltas = apuestas.apuestasResueltas || 0;
  const winRate = Number(apuestas.winRate) || 0;
  const plural = (n, singular, pluralTxt = `${singular}s`) => `${n} ${n === 1 ? singular : pluralTxt}`;
  // Solo mostramos "Top X%" cuando realmente destaca (mitad superior del grupo).
  const top = (pct, sufijo = 'del grupo') => (pct && pct <= 50 ? `Top ${pct}% ${sufijo}` : null);

  const storiesSlides = [
    {
      key: 'cover',
      title: `Tu Temporada <span class="${styles.gradientText}">${anio}</span>`,
      subtitle: `${plural(pj, 'partido')}. ${goles} goles. ${asistencias} asistencias. ${plural(mvps, 'MVP')}.`,
      icon: ICONS.pasto.cover,
      stat: { value: pj, label: 'Partidos jugados' },
      percentile: top(percentiles.pj),
      color: 'pasto',
    },
    {
      key: 'partidos',
      title: 'Partidos Jugados',
      subtitle: totalPartidos > 0
        ? `Estuviste en ${pj} de las ${totalPartidos} fechas jugadas (${asistenciasPct}%).`
        : 'Todavía no hubo partidos jugados esta temporada.',
      icon: ICONS.pasto.partidos,
      stat: { value: pj, label: `de ${totalPartidos} posibles` },
      percentile: top(percentiles.pj),
      color: 'pasto',
    },
    {
      key: 'goles',
      title: 'Goles y Asistencias',
      subtitle: goles + asistencias > 0
        ? `${plural(goles, 'gol', 'goles')} y ${plural(asistencias, 'asistencia')} en ${plural(pj, 'partido')}.`
        : 'Esta temporada no te tocó aparecer en el marcador.',
      icon: ICONS.pasto.titular,
      stat: { value: `${goles} + ${asistencias}`, label: 'Goles + asistencias' },
      percentile: top(percentiles.goles, 'en goles') || top(percentiles.asistencias, 'en asistencias'),
      color: 'albiceleste',
    },
    {
      key: 'racha',
      title: 'Racha Máxima',
      subtitle: rachaMax > 1 ? 'Partidos consecutivos sin faltar.' : 'Partidos consecutivos sin faltar. El año que viene, más.',
      icon: ICONS.pasto.racha,
      stat: { value: rachaMax, label: 'Partidos consecutivos' },
      percentile: top(percentiles.rachaMax, 'en constancia'),
      color: 'tarjeta',
    },
    {
      key: 'sanciones',
      title: 'Compromiso',
      subtitle: sanciones === 0
        ? 'Ninguna sanción en toda la temporada. Impecable.'
        : `${plural(sanciones, 'sanción', 'sanciones')} en la temporada.`,
      icon: ICONS.pasto.sancion,
      stat: { value: sanciones, label: 'Sanciones recibidas' },
      percentile: miEstadistica.grupoSinSancionesPct != null
        ? `${miEstadistica.grupoSinSancionesPct}% del grupo sin sanciones`
        : null,
      color: 'sancion',
    },
    {
      key: 'mvp',
      title: 'MVPs del Año',
      subtitle: mvps > 0 ? 'Partidos en los que fuiste la figura.' : 'Esta temporada el MVP se te escapó.',
      icon: ICONS.pasto.mvp,
      stat: { value: mvps, label: 'Veces MVP' },
      percentile: top(percentiles.mvps),
      color: 'tarjeta',
    },
    {
      key: 'apuestas',
      title: 'Apuestas',
      subtitle: apuestasResueltas > 0
        ? `Acertaste ${apuestasGanadas} de ${apuestasResueltas} apuestas resueltas.`
        : 'No tuviste apuestas resueltas esta temporada.',
      icon: ICONS.pasto.apuestas,
      stat: { value: `${apuestasGanadas}/${apuestasResueltas}`, label: 'Acertadas' },
      percentile: apuestasResueltas > 0
        ? [`${winRate.toFixed(0)}% acierto`, top(apuestas.percentil)].filter(Boolean).join(' · ')
        : null,
      color: 'albiceleste',
    },
    {
      key: 'veterano',
      title: 'Historia en el Grupo',
      subtitle: `${plural(miEstadistica.temporadas || 0, 'temporada')}. ${plural(miEstadistica.totalPartidosHistoricos || 0, 'partido')} en total.`,
      icon: ICONS.pasto.veterano,
      stat: { value: miEstadistica.temporadas || 0, label: 'Temporadas jugadas' },
      percentile: null,
      color: 'pasto',
    },
    {
      key: 'final',
      title: `Temporada <span class="${styles.gradientText}">Completa</span>`,
      subtitle: `${plural(pj, 'partido')}. ${asistenciasPct}% asistencia. ${plural(mvps, 'MVP')}. ${apuestasGanadas} apuestas acertadas. Nos vemos la próxima.`,
      icon: ICONS.pasto.final,
      stat: { value: pj, label: 'Partidos totales' },
      percentile: null,
      color: 'pasto',
      isFinal: true,
    },
  ];

  const fechaCorta = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  const aporte = (e) => [
    e.goles ? plural(e.goles, 'gol', 'goles') : null,
    e.asistencias ? plural(e.asistencias, 'asistencia') : null,
    e.mvp ? 'MVP' : null,
  ].filter(Boolean).join(', ');
  const EVENTO = {
    debut: (e) => ({
      title: 'Debut de Temporada',
      desc: `Tu primer partido del año${e.rival ? ` vs ${e.rival}` : ''}.${aporte(e) ? ` ${aporte(e)}.` : ''}`,
      icon: ICONS.timeline.debut,
      stats: [{ value: e.titular ? 'Titular' : 'Suplente', label: 'Rol' }, { value: e.goles + e.asistencias, label: 'G + A' }],
      color: 'pasto',
    }),
    figura: (e) => ({
      title: 'Tu Mejor Partido',
      desc: `${aporte(e)}${e.rival ? ` vs ${e.rival}` : ''}.`,
      icon: ICONS.timeline.vuelta,
      stats: [{ value: e.goles, label: 'Goles' }, { value: e.asistencias, label: 'Asistencias' }],
      color: 'albiceleste',
    }),
    racha: (e) => ({
      title: 'Racha Máxima',
      desc: `${e.valor} partidos seguidos sin faltar (fechas ${e.desdeJornada} a ${e.jornada}).`,
      icon: ICONS.timeline.racha,
      stats: [{ value: e.valor, label: 'Seguidos' }],
      color: 'pasto',
    }),
    sancion: (e) => ({
      title: 'Sanción',
      desc: e.motivo || 'Sanción registrada en el partido.',
      icon: ICONS.timeline.baja,
      stats: [{ value: sanciones, label: sanciones === 1 ? 'Sanción en el año' : 'Sanciones en el año' }],
      color: 'tarjeta',
    }),
    final: (e) => ({
      title: 'Pitido Final',
      desc: e.jugo
        ? `Cerraste la temporada en cancha.${aporte(e) ? ` ${aporte(e)}.` : ''}`
        : 'Último partido de la temporada.',
      icon: ICONS.timeline.final,
      stats: [{ value: pj, label: 'Partidos jugados' }, { value: `${asistenciasPct}%`, label: 'Asistencia' }],
      color: 'tarjeta',
    }),
  };
  const timelineEvents = (recapData.timeline || [])
    .filter((e) => EVENTO[e.tipo])
    .map((e) => ({
      key: `${e.tipo}-${e.jornada}`,
      time: `${e.minuto}' — Fecha ${e.jornada} (${fechaCorta(e.fecha)})`,
      ...EVENTO[e.tipo](e),
    }));

  const esMio = (premio) => Boolean(premio && perfil?.uid && premio.usuarioId === perfil.uid);

  const trophies = [
    { id: 1, name: 'Pichichi', desc: premios.pichichi ? `Máximo goleador: ${premios.pichichi.nombre} (${premios.pichichi.goles})` : 'Máximo goleador de la temporada', icon: ICONS.trophy.campeon, unlocked: esMio(premios.pichichi), lockedReason: `Hiciste ${plural(goles, 'gol', 'goles')}.`, rank: esMio(premios.pichichi) ? 1 : null },
    { id: 2, name: 'El Motor', desc: `${rachaMax} partidos consecutivos sin faltar`, icon: ICONS.trophy.motor, unlocked: rachaMax >= 5, lockedReason: `Racha de 5+ partidos. La tuya: ${rachaMax}.`, rank: null },
    { id: 3, name: 'Titular Indiscutible', desc: `${titularPct}% de partidos como titular`, icon: ICONS.trophy.titular, unlocked: pj >= 3 && titularPct >= 80, lockedReason: 'Jugá 80%+ de tus partidos como titular (mín. 3).', rank: null },
    { id: 4, name: 'Veterano', desc: `${plural(miEstadistica.temporadas || 0, 'temporada')}, ${plural(miEstadistica.totalPartidosHistoricos || 0, 'partido')}`, icon: ICONS.trophy.veterano, unlocked: (miEstadistica.temporadas || 0) >= 2, lockedReason: 'Jugá 2+ temporadas en el grupo.', rank: null },
    { id: 5, name: 'Asistencia Perfecta', desc: `${asistenciasPct}% de asistencia`, icon: ICONS.trophy.asistencia, unlocked: totalPartidos > 0 && asistenciasPct >= 90, lockedReason: `Necesitás 90%+. Tenés ${asistenciasPct}%.`, rank: null },
    { id: 6, name: 'Fair Play', desc: 'Temporada sin sanciones', icon: ICONS.trophy.leccion, unlocked: pj > 0 && sanciones === 0, lockedReason: `${plural(sanciones, 'sanción', 'sanciones')} esta temporada.`, rank: null },
    { id: 7, name: 'MVP Hunter', desc: `${plural(mvps, 'vez', 'veces')} MVP`, icon: ICONS.trophy.invicto, unlocked: mvps >= 2, lockedReason: `Ganá 2+ MVPs. Tenés ${mvps}.`, rank: null },
    { id: 8, name: 'Racha Inmaculada', desc: '10+ partidos seguidos sin faltar', icon: ICONS.trophy.inmaculada, unlocked: rachaMax >= 10, lockedReason: `Tu máxima racha fue ${rachaMax}. ¡A por la siguiente!`, rank: null },
  ];

  const tipoFutbol = recapData.tipoFutbol || { futbol5: 0, futbol7: 0, futbol11: 0 };
  const tipoPrincipal = Object.entries(tipoFutbol).reduce((a, b) => (a[1] >= b[1] ? a : b));
  const tipoLabels = { futbol5: 'Fútbol 5', futbol7: 'Fútbol 7', futbol11: 'Fútbol 11' };

  const titularesIdeal = equipoIdeal.titulares || [];
  const porPosicion = (pos) => titularesIdeal.filter((t) => t.posicion === pos);
  const filasEquipoIdeal = [
    { pos: 'DEL', label: 'DC', jugadores: porPosicion('DEL') },
    { pos: 'MED', label: 'MC', jugadores: porPosicion('MED') },
    { pos: 'DEF', label: 'DEF', jugadores: porPosicion('DEF') },
    { pos: 'POR', label: 'POR', jugadores: porPosicion('POR') },
  ].filter((f) => f.jugadores.length > 0);

  const top5 = [
    { rank: 1, category: 'Pichichi', desc: 'Máximo goleador', icon: ICONS.top5.pichichi, premio: premios.pichichi, value: premios.pichichi && plural(premios.pichichi.goles, 'gol', 'goles'), color: 'tarjeta' },
    { rank: 2, category: 'Mejor Asistidor', desc: 'Más pases de gol', icon: ICONS.top5.asistidor, premio: premios.asistidor, value: premios.asistidor && plural(premios.asistidor.asistencias, 'asistencia'), color: 'albiceleste' },
    { rank: 3, category: 'El Motor', desc: 'Mejor % asistencia', icon: ICONS.top5.motor, premio: premios.motor, value: premios.motor && `${premios.motor.asistenciaPct}% (${premios.motor.pj} PJ)`, color: 'pasto' },
    { rank: 4, category: 'Rey del MVP', desc: 'Más veces MVP', icon: ICONS.top5.mvp, premio: premios.mvp, value: premios.mvp && plural(premios.mvp.mvps, 'MVP'), color: 'tarjeta' },
    { rank: 5, category: 'Apuestas King', desc: 'Mejor % acierto (mín. 3)', icon: ICONS.top5.apuestas, premio: premios.apostador, value: premios.apostador && `${Number(premios.apostador.porcentajeAcierto).toFixed(0)}%`, color: 'albiceleste' },
  ].map((item) => ({
    ...item,
    winner: item.premio?.nombre || 'Sin ganador',
    value: item.value || '—',
    isMe: esMio(item.premio),
  }));

  const openShareModal = (type) => {
    let text = '';
    switch (type) {
      case 'story-cover':
        text = `Mi temporada ${anio} en ${grupoActivo.nombre}: ${miEstadistica.pj || 0} partidos, ${miEstadistica.goles || 0} goles, ${miEstadistica.mvps || 0} MVPs 🏆`;
        break;
      case 'story-final':
        text = `Temporada completa en ${grupoActivo.nombre}: ${miEstadistica.pj || 0} partidos, ${asistenciasPct}% asistencia, ${miEstadistica.mvps || 0} MVPs, ${apuestas.apuestasGanadas || 0} apuestas acertadas ⚽`;
        break;
      case 'match-timeline':
        text = `Mi partido del año en ${grupoActivo.nombre}: ${miEstadistica.pj || 0} jugados, ${miEstadistica.sanciones || 0} sanciones, racha de ${miEstadistica.rachaMax || 0} 🏆`;
        break;
      case 'trophy-room':
        text = `Mi sala de trofeos en ${grupoActivo.nombre}: ${trophies.filter(t => t.unlocked).length} trofeos desbloqueados de ${trophies.length} 🏆`;
        break;
      case 'general':
        text = `Mi temporada ${anio} en ${grupoActivo.nombre}: ${goles} goles, ${asistencias} asistencias, ${titularPct}% titular ⚽`;
        break;
      case 'top5':
        text = `Top 5 del grupo en ${grupoActivo.nombre}: ${top5.filter(t => t.isMe).length} categorías ganadas 🥇`;
        break;
      default:
        text = `Mi recap de ${anio} en ${grupoActivo.nombre} ⚽`;
    }
    setShareContent(text);
    setShowShareModal(true);
  };

  const renderStories = () => (
    <section className={clsx(styles.storiesConcept, activeConcept === 'stories' && styles.conceptSectionActive)} role="tabpanel" aria-labelledby="concept1-label">
      <div className={styles.storyProgress} aria-hidden="true">
        <div className={styles.storyProgressBar} style={{ transform: `scaleX(${((storySlide + 1) / storiesSlides.length).toFixed(2)})` }} />
      </div>

      <div className={styles.storyContainer} ref={storyContainerRef}>
        {storiesSlides.map((slide, index) => (
          <article
            key={slide.key}
            className={clsx(
              styles.storySlide,
              visibleSlides.has(index) && styles.storySlideVisible
            )}
            data-slide={index + 1}
          >
            <span className={styles.slideNumber}>{String(index + 1).padStart(2, '0')}</span>
            <div className={clsx(styles.slideIcon, styles[getIconClass(slide.color)])}>
              {slide.icon}
            </div>
            <h1 className={styles.slideTitle} dangerouslySetInnerHTML={{ __html: slide.title }} />
            <p className={styles.slideSubtitle}>{slide.subtitle}</p>
            <div className={styles.slideStat}>
              <span className={clsx(styles.statBig, visibleSlides.has(index) && styles.statBigAnimate, slide.color !== 'pasto' && styles[`gradient${slide.color.charAt(0).toUpperCase() + slide.color.slice(1)}`])}>
                {slide.stat.value}
              </span>
              <span className={styles.statLabel}>{slide.stat.label}</span>
            </div>
            {slide.percentile && (
              <div className={clsx(styles.statPercentile, styles[getPercentileClass(slide.color)], visibleSlides.has(index) && styles.statPercentileShow)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>
                <span>{slide.percentile}</span>
              </div>
            )}
            {slide.isFinal && (
              <div className={styles.slideShare}>
                <button className={clsx(styles.btn, styles.btnPrimario)} onClick={() => openShareModal('story-final')}>Compartir mi Recap</button>
                <button className={clsx(styles.btn, styles.btnSecundario)} onClick={() => openShareModal('story-final')}>Descargar</button>
              </div>
            )}
          </article>
        ))}
      </div>

      <nav className={styles.storyNav} aria-label="Navegación de historias">
        {storiesSlides.map((_, i) => (
          <button
            key={i}
            className={clsx(styles.storyNavDot, i === storySlide && styles.storyNavDotActive)}
            onClick={() => {
              const container = storyContainerRef.current;
              if (container) {
                const slides = container.querySelectorAll(`.${styles.storySlide}`);
                if (slides[i]) {
                  slides[i].scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
                }
              }
              setStorySlide(i);
            }}
            aria-label={`Slide ${i + 1}`}
          />
        ))}
      </nav>
    </section>
  );

  const renderMatchTimeline = () => (
    <section className={clsx(styles.matchTimelineSection, activeConcept === 'match' && styles.conceptSectionActive)} role="tabpanel" aria-labelledby="concept2-label">
      <div className={styles.matchTimeline}>
        <Reveal as="header" className={clsx(styles.matchHeader)}>
          <span className={styles.matchBadge}>Partido del Año</span>
          <h1 className={styles.matchTitle}>Tu Temporada<br />como un Partido</h1>
          <p className={styles.matchSubtitle}>{totalPartidos} jornadas en 90 minutos. Cada jugada, una historia.</p>
        </Reveal>

        <div className={styles.timeline} id="timeline">
          {timelineEvents.length === 0 && (
            <p className={styles.matchSubtitle}>No jugaste partidos esta temporada.</p>
          )}
          {timelineEvents.map((event, index) => (
            <Reveal as="article"
              key={event.key}
              className={clsx(
                styles.timelineEvent,
                styles[`stagger${(index % 5) + 1}`]
              )}
              visibleClassName={clsx(styles.revealVisible, styles.timelineEventVisible)}
            >
              <div className={clsx(styles.eventMarker, styles[getMarkerClass(event.color)])}>
                {event.icon}
              </div>
              <div className={styles.eventCard}>
                <div className={clsx(styles.eventIcon, styles[getEventIconClass(event.color)])}>
                  {event.icon}
                </div>
                <div>
                  <div className={styles.eventTime}>{event.time}</div>
                  <h3 className={styles.eventTitle}>{event.title}</h3>
                  <p className={styles.eventDesc}>{event.desc}</p>
                  <div className={styles.eventStats}>
                    {event.stats.map((stat, i) => (
                      <div key={i} className={styles.eventStat}>
                        <span className={styles.eventStatValue}>{stat.value}</span>
                        <span className={styles.eventStatLabel}>{stat.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal as="div" className={clsx(styles.matchResult, styles.stagger5)}>
          <div className={styles.resultLabel}>Marcador Final</div>
          <div className={styles.resultScore}>{pj} - {sanciones} - {rachaMax}</div>
          <p style={{ marginTop: '0.5rem', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>Jugados · Sanciones · Racha máx</p>
          <div className={styles.slideShare}>
            <button className={clsx(styles.btn, styles.btnTarjeta)} onClick={() => openShareModal('match-timeline')}>Compartir Partido</button>
            <button className={clsx(styles.btn, styles.btnSecundario)} onClick={() => openShareModal('match-timeline')}>Descargar</button>
          </div>
        </Reveal>
      </div>
    </section>
  );

  const renderTrophies = () => (
    <section className={clsx(styles.trophyRoomSection, activeConcept === 'trophies' && styles.conceptSectionActive)} role="tabpanel" aria-labelledby="concept3-label">
      <div className={styles.trophyRoom}>
        <Reveal as="header" className={clsx(styles.roomHeader)}>
          <h1 className={styles.roomTitle}>Sala de<br />Trofeos</h1>
          <p className={styles.roomSubtitle}>Tus logros de la temporada. Desbloqueados. Coleccionables. Tuyos.</p>
        </Reveal>

        <div className={styles.trophyGrid}>
          {trophies.map((trophy, index) => (
            <Reveal as="article"
              key={trophy.id}
              className={clsx(
                styles.trophyCard,
                styles[`stagger${(index % 5) + 1}`],
                trophy.rank && styles[`rank${trophy.rank}`],
                !trophy.unlocked && styles.trophyLocked
              )}
              tabIndex={0}
            >
              {trophy.rank && <span className={styles.trophyRank}>{trophy.rank}</span>}
              <div className={clsx(styles.trophyIcon, trophy.unlocked && styles.trophyIconUnlocked)}>
                {trophy.icon}
              </div>
              <h3 className={styles.trophyName}>{trophy.name}</h3>
              <p className={styles.trophyDesc}>{trophy.desc}</p>
              {trophy.unlocked && (
                <span className={styles.trophyUnlockedBadge}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  Desbloqueado
                </span>
              )}
              {!trophy.unlocked && (
                <div className={styles.lockOverlay}>
                  <svg className={styles.lockIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                  <p className={styles.lockText}>{trophy.lockedReason}</p>
                </div>
              )}
            </Reveal>
          ))}
        </div>

        <Reveal as="div" className={clsx(styles.shareFinal, styles.stagger4)}>
          <div className={styles.shareCardPreview}>
            <h3 className={styles.sharePreviewTitle}>Tu Tarjeta de Temporada</h3>
            <p className={styles.sharePreviewSubtitle}>Lista para compartir en historias</p>
            <div className={styles.shareStats}>
              <div className={styles.shareStat}><span className={styles.shareStatValue}>{trophies.filter(t => t.unlocked).length}</span><span className={styles.shareStatLabel}>Trofeos</span></div>
              <div className={styles.shareStat}><span className={styles.shareStatValue}>{miEstadistica.pj || 0}</span><span className={styles.shareStatLabel}>Partidos</span></div>
              <div className={styles.shareStat}><span className={styles.shareStatValue}>{asistenciasPct}%</span><span className={styles.shareStatLabel}>Asistencia</span></div>
            </div>
          </div>
          <div className={styles.slideShare}>
            <button className={clsx(styles.btn, styles.btnTarjeta)} onClick={() => openShareModal('trophy-room')}>Compartir mi Sala</button>
            <button className={clsx(styles.btn, styles.btnSecundario)} onClick={() => openShareModal('trophy-room')}>Descargar Imagen</button>
          </div>
        </Reveal>
      </div>
    </section>
  );

  const renderGeneral = () => (
    <section className={clsx(styles.generalSection, activeConcept === 'general' && styles.conceptSectionActive)} role="tabpanel" aria-labelledby="concept4-label">
      <div className={styles.generalContainer}>
        <Reveal as="header" className={clsx(styles.generalHeader)}>
          <h1 className={styles.roomTitle}>General<br />de Temporada</h1>
          <p className={styles.roomSubtitle}>Tu resumen completo: formación, pichichi y tipo de fútbol</p>
        </Reveal>

        <Reveal as="article" className={clsx(styles.generalCard, styles.stagger1)}>
          <div className={styles.tipoFutbolCard}>
            <div className={clsx(styles.slideIconSmall, styles.iconPasto)}>
              {ICONS.general.cancha}
            </div>
            <div>
              <h3 className={styles.tipoFutbolTitle}>{tipoLabels[tipoPrincipal[0]]}</h3>
              <p className={styles.tipoFutbolDesc}>{tipoPrincipal[1]} de {totalPartidos} partidos · {totalPartidos > 0 ? Math.round(tipoPrincipal[1] / totalPartidos * 100) : 0}% de la temporada</p>
            </div>
          </div>
          <div className={styles.tipoFutbolTags}>
            {Object.entries(tipoFutbol).map(([key, value]) => (
              <span key={key} className={clsx(styles.tipoFutbolTag, key === tipoPrincipal[0] ? styles.tipoFutbolTagPrimary : styles.tipoFutbolTagSecondary)}>
                {tipoLabels[key]}: {value}P
              </span>
            ))}
          </div>
        </Reveal>

        <Reveal as="article" className={clsx(styles.equipoIdealCard, styles.stagger2)}>
          <h3 className={styles.equipoIdealTitle}>Equipo Ideal de la Temporada</h3>
          {filasEquipoIdeal.length === 0 ? (
            <p className={styles.tipoFutbolDesc}>Todavía no hay datos suficientes para armar el equipo ideal.</p>
          ) : (
            <div className={styles.equipoIdealFormation}>
              {filasEquipoIdeal.map((fila) => (
                <div key={fila.pos} className={styles.equipoIdealRow}>
                  {fila.jugadores.map((j) => (
                    <div key={j.usuarioId} className={clsx(styles.playerCard, j.usuarioId === perfil?.uid && styles.generalPlayerMe)}>
                      <span className={clsx(styles.playerPos, styles[getPosClass(fila.label === 'DEF' ? 'MD' : fila.label)])}>{fila.label}</span>
                      <div className={styles.playerName}>{j.nombre}</div>
                      <div className={styles.playerStats}>
                        {[
                          j.rating != null ? `${j.rating} rating` : null,
                          `${j.goles} G`,
                          `${j.asistencias} A`,
                          j.mvps ? `${j.mvps} MVP` : null,
                          `${j.pj}/${totalPartidos} PJ`,
                        ].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Reveal>

        <Reveal as="article" className={clsx(styles.pichichiCard, styles.stagger3)}>
          <div className={styles.pichichiContent}>
            <div className={clsx(styles.slideIconMedium, styles.iconTarjeta)}>
              {ICONS.general.pichichi}
            </div>
            <div>
              <h3 className={styles.pichichiTitle}>PICHICHI DE TEMPORADA</h3>
              {premios.pichichi ? (
                <>
                  <div className={styles.pichichiName}>
                    {esMio(premios.pichichi) ? 'Vos' : premios.pichichi.nombre} — {plural(premios.pichichi.goles, 'gol', 'goles')}
                  </div>
                  <p className={styles.pichichiDesc}>
                    {(premios.pichichi.goles / Math.max(premios.pichichi.pj || 1, 1)).toFixed(2)} gol/partido
                  </p>
                  <div className={styles.pichichiBreakdown}>
                    <span><strong>PJ:</strong> {premios.pichichi.pj}</span>
                    <span><strong>Asistencias:</strong> {premios.pichichi.asistencias}</span>
                    <span><strong>MVPs:</strong> {premios.pichichi.mvps}</span>
                  </div>
                </>
              ) : (
                <div className={styles.pichichiName}>Sin goles registrados</div>
              )}
              {!esMio(premios.pichichi) && (
                <p className={styles.pichichiDesc}>Tus números: {plural(goles, 'gol', 'goles')} en {plural(pj, 'partido')}.</p>
              )}
            </div>
          </div>
        </Reveal>

        <Reveal as="div" className={clsx(styles.slideShare, styles.stagger4)}>
          <button className={clsx(styles.btn, styles.btnTarjeta)} onClick={() => openShareModal('general')}>Compartir General</button>
          <button className={clsx(styles.btn, styles.btnSecundario)} onClick={() => openShareModal('general')}>Descargar</button>
        </Reveal>
      </div>
    </section>
  );

  const renderTop5 = () => (
    <section className={clsx(styles.top5Section, activeConcept === 'top5' && styles.conceptSectionActive)} role="tabpanel" aria-labelledby="concept5-label">
      <div className={styles.top5Container}>
        <Reveal as="header" className={clsx(styles.top5Header)}>
          <h1 className={styles.roomTitle}>Top 5<br />del Grupo</h1>
          <p className={styles.roomSubtitle}>Los mejores de la temporada. ¿Estás en la lista?</p>
        </Reveal>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {top5.map((item, index) => (
            <Reveal as="article"
              key={item.rank}
              className={clsx(
                styles.top5Card,
                styles[`stagger${(index % 5) + 1}`],
                item.isMe && styles.top5CardMe
              )}
              style={{ borderLeftColor: `var(--color-${item.color})` }}
            >
              <div className={styles.top5Rank}>{item.rank}</div>
              <div className={clsx(styles.top5Icon, styles[getTop5IconClass(item.color)])}>
                {item.icon}
              </div>
              <div className={styles.top5Info}>
                <h3 className={styles.top5Category}>{item.category}</h3>
                <p className={styles.top5Desc}>{item.desc}</p>
              </div>
              <div className={styles.top5Winner}>
                <div className={styles.top5WinnerName} style={{ color: `var(--color-${item.color})` }}>{item.winner}{item.isMe && <span style={{ marginLeft: '0.5rem', fontSize: '1rem' }}>👑</span>}</div>
                <div className={styles.top5WinnerValue}>{item.value}</div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal as="div" className={clsx(styles.shareFinal, styles.stagger4)}>
          <div className={styles.top5SharePreview}>
            <h3 className={styles.top5ShareTitle}>Podio del Grupo</h3>
            <p className={styles.top5ShareSubtitle}>5 categorías. {top5.filter(t => t.isMe).length} tuyas.</p>
            <div className={styles.shareStats}>
              <div className={styles.shareStat}><span className={clsx(styles.shareStatValue, styles.gradientTarjeta)}>{top5.filter(t => t.isMe).length}</span><span className={styles.shareStatLabel}>Tus tops</span></div>
              <div className={styles.shareStat}><span className={clsx(styles.shareStatValue, styles.gradientPasto)}>{goles}</span><span className={styles.shareStatLabel}>Goles</span></div>
              <div className={styles.shareStat}><span className={clsx(styles.shareStatValue, styles.gradientPasto)}>{asistencias}</span><span className={styles.shareStatLabel}>Asistencias</span></div>
            </div>
          </div>
          <div className={styles.slideShare}>
            <button className={clsx(styles.btn, styles.btnTarjeta)} onClick={() => openShareModal('top5')}>Compartir Top 5</button>
            <button className={clsx(styles.btn, styles.btnSecundario)} onClick={() => openShareModal('top5')}>Descargar Imagen</button>
          </div>
        </Reveal>
      </div>
    </section>
  );

  const renderActiveConcept = () => {
    switch (activeConcept) {
      case 'stories':
        return renderStories();
      case 'match':
        return renderMatchTimeline();
      case 'trophies':
        return renderTrophies();
      case 'general':
        return renderGeneral();
      case 'top5':
        return renderTop5();
      default:
        return renderStories();
    }
  };

  return (
    <div className={styles.contenedor}>
      <div className={styles.topBar}>
        <button type="button" className={styles.botonAtras} onClick={() => navigate('/inicio')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 19l-7-7 7-7" /></svg>
          Inicio
        </button>
        <span className={styles.topBarTemporada}>Recap {anio}</span>
      </div>

      <nav className={styles.conceptSelector} role="tablist" aria-label="Seleccionar concepto de recap">
        {CONCEPTS.map((concept) => (
          <button
            key={concept.id}
            role="tab"
            aria-selected={activeConcept === concept.id}
            className={clsx(styles.conceptBtn, activeConcept === concept.id && styles.conceptBtnActive)}
            onClick={() => { setActiveConcept(concept.id); setStorySlide(0); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          >
            {concept.icon} {concept.label}
          </button>
        ))}
      </nav>

      {renderActiveConcept()}

      <div className={styles.pieRecap}>
        <button type="button" className={styles.botonAtras} onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          Volver arriba
        </button>
      </div>

      {/* Share Modal */}
      <div className={clsx(styles.shareModal, showShareModal && styles.shareModalOpen)} onClick={() => setShowShareModal(false)}>
        <div className={styles.shareModalContent} onClick={(e) => e.stopPropagation()}>
          <h2 className={styles.shareModalTitle}>Compartir</h2>
          <p className={styles.shareModalSubtitle}>Tu recap listo para compartir</p>
          <div className={styles.shareOptions}>
            <button className={styles.shareOption} onClick={() => { navigator.share?.({ title: 'Mi Recap FurboApp', text: shareContent }); setShowShareModal(false); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></svg>
              Compartir nativo
            </button>
            <button className={styles.shareOption} onClick={() => { navigator.clipboard.writeText(shareContent); setShowShareModal(false); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
              Copiar texto
            </button>
            <button className={styles.shareOption} onClick={() => { setShowShareModal(false); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
              Descargar imagen
            </button>
          </div>
          <button className={styles.shareModalClose} onClick={() => setShowShareModal(false)}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}