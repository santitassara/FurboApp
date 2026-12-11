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
  const partidosTemporada = recapData.partidos || [];
  const totalPartidos = partidosTemporada.length;
  const anio = recapData.temporada;
  const asistenciasPct = Math.round((miEstadistica.pj || 0) / Math.max(totalPartidos, 1) * 100);
  const titularPct = Math.round((miEstadistica.pjTitular || 0) / Math.max(miEstadistica.pj || 1, 1) * 100);

  const storiesSlides = [
    {
      key: 'cover',
      title: `Tu Temporada <span class="${styles.gradientText}">${anio}</span>`,
      subtitle: `${miEstadistica.pj || 0} partidos. ${asistenciasPct}% asistencia. ${miEstadistica.mvps || 0} MVPs. ${apuestas.apuestasGanadas || 0}/${totalPartidos} apuestas. Top 15%.`,
      icon: ICONS.pasto.cover,
      stat: { value: miEstadistica.pj || 0, label: 'Partidos jugados' },
      percentile: 'Top 15% del grupo',
      color: 'pasto',
    },
    {
      key: 'partidos',
      title: 'Partidos Jugados',
      subtitle: `De ${totalPartidos} fechas programadas, no fallaste casi nunca.`,
      icon: ICONS.pasto.partidos,
      stat: { value: miEstadistica.pj || 0, label: `de ${totalPartidos} posibles` },
      percentile: 'Mejor que el 85% del grupo',
      color: 'pasto',
    },
    {
      key: 'racha',
      title: 'Racha Máxima',
      subtitle: 'Partidos consecutivos sin faltar. Consistencia pura.',
      icon: ICONS.pasto.racha,
      stat: { value: miEstadistica.rachaMax || 0, label: 'Partidos consecutivos' },
      percentile: 'Top 10% en constancia',
      color: 'tarjeta',
    },
    {
      key: 'titular',
      title: 'Titular vs Suplente',
      subtitle: 'El 11 inicial te espera casi siempre.',
      icon: ICONS.pasto.titular,
      stat: { value: `${titularPct}%`, label: 'como titular' },
      percentile: 'Top 20% más alineados',
      color: 'albiceleste',
    },
    {
      key: 'sanciones',
      title: 'Compromiso',
      subtitle: 'Una baja tardía en la J12. Una sanción. Aprendiste.',
      icon: ICONS.pasto.sancion,
      stat: { value: miEstadistica.sanciones || 0, label: 'Sanciones recibidas' },
      percentile: '90% del grupo sin sanciones',
      color: 'sancion',
    },
    {
      key: 'mvp',
      title: 'MVPs del Año',
      subtitle: 'Tus compañeros te votaron. El rating lo confirma.',
      icon: ICONS.pasto.mvp,
      stat: { value: miEstadistica.mvps || 0, label: 'Veces MVP' },
      percentile: 'Top 10% mejor valorado',
      color: 'tarjeta',
    },
    {
      key: 'apuestas',
      title: 'Apuestas',
      subtitle: 'Acertaste quién la rompe. La intuición no falla.',
      icon: ICONS.pasto.apuestas,
      stat: { value: `${apuestas.apuestasGanadas || 0}/${totalPartidos}`, label: 'Acertadas' },
      percentile: `${apuestas.winRate?.toFixed(0) || 0}% acierto · Top 25%`,
      color: 'albiceleste',
    },
    {
      key: 'veterano',
      title: 'Veterano del Grupo',
      subtitle: `${miEstadistica.temporadas || 0} temporadas. ${miEstadistica.totalPartidosHistoricos || 0} partidos. El que más sabe de esto.`,
      icon: ICONS.pasto.veterano,
      stat: { value: miEstadistica.temporadas || 0, label: 'Temporadas completas' },
      percentile: 'Top 5% más antiguos',
      color: 'pasto',
    },
    {
      key: 'final',
      title: `Temporada <span class="${styles.gradientText}">Completa</span>`,
      subtitle: `${miEstadistica.pj || 0} partidos. ${asistenciasPct}% asistencia. ${miEstadistica.mvps || 0} MVPs. ${apuestas.apuestasGanadas || 0} apuestas. Nos vemos la próxima.`,
      icon: ICONS.pasto.final,
      stat: { value: miEstadistica.pj || 0, label: 'Partidos totales' },
      percentile: null,
      color: 'pasto',
      isFinal: true,
    },
  ];

  const timelineEvents = [
    {
      time: "1' — Jornada 1 (Marzo)",
      title: 'El Debut de Temporada',
      desc: 'Primer partido del año. Titular. 90 minutos. Victoria 3-1. Empezaste con el pie derecho.',
      icon: ICONS.timeline.debut,
      stats: [{ value: 'Titular', label: 'Rol' }, { value: '90\'', label: 'Minutos' }],
      color: 'pasto',
    },
    {
      time: "35' — Jornada 7 (Mayo)",
      title: 'Racha Perfecta',
      desc: `${miEstadistica.rachaMax || 7} partidos seguidos sin faltar. El grupo te nombró "El Motor". Consistencia pura.`,
      icon: ICONS.timeline.racha,
      stats: [{ value: miEstadistica.rachaMax || 7, label: 'Seguidos' }, { value: '100%', label: 'Asistencia' }],
      color: 'pasto',
    },
    {
      time: "67' — Jornada 12 (Julio)",
      title: 'La Baja Tardía',
      desc: 'Te bajaste a 2 horas del partido. Sanción automática. Jornada 13 te la perdiste.',
      icon: ICONS.timeline.baja,
      stats: [{ value: miEstadistica.sanciones || 1, label: 'Sanción' }, { value: '0', label: 'Reincidencias' }],
      color: 'tarjeta',
    },
    {
      time: "82' — Jornada 14 (Oct)",
      title: 'Volviste Fuerte',
      desc: 'Tras la sanción, 2 partidos seguidos de titular. El grupo te recibió con aplausos.',
      icon: ICONS.timeline.vuelta,
      stats: [{ value: '2', label: 'Titulares seguidos' }, { value: '100%', label: 'Asistencia post-sanción' }],
      color: 'albiceleste',
    },
    {
      time: "90' — Final (Nov)",
      title: 'Pitido Final: Campeones',
      desc: `Tu grupo levantó el trofeo. ${totalPartidos} partidos, ${asistenciasPct}% asistencia tuya. El motor del equipo.`,
      icon: ICONS.timeline.final,
      stats: [{ value: '🏆', label: 'Campeón' }, { value: miEstadistica.pj || 0, label: 'Partidos jugados' }],
      color: 'tarjeta',
    },
  ];

  const trophies = [
    { id: 1, name: 'Campeón de Invierno', desc: `Tu grupo levantó el trofeo tras ${totalPartidos} jornadas`, icon: ICONS.trophy.campeon, unlocked: true, rank: 1 },
    { id: 2, name: 'El Motor', desc: `${miEstadistica.rachaMax || 0} partidos consecutivos sin faltar. Top 10%`, icon: ICONS.trophy.motor, unlocked: true, rank: 2 },
    { id: 3, name: 'Titular Indiscutible', desc: `${titularPct}% de partidos como titular. Top 20%`, icon: ICONS.trophy.titular, unlocked: true, rank: 3 },
    { id: 4, name: 'Veterano', desc: `${miEstadistica.temporadas || 0} temporadas, ${miEstadistica.totalPartidosHistoricos || 0} partidos. Top 5% antigüedad`, icon: ICONS.trophy.veterano, unlocked: true, rank: null },
    { id: 5, name: 'Asistencia Perfecta', desc: `${asistenciasPct}% asistencia global. Mejor que el 85%`, icon: ICONS.trophy.asistencia, unlocked: true, rank: null },
    { id: 6, name: 'Lección Aprendida', desc: `${miEstadistica.sanciones || 0} sanción, 0 reincidencias. Volviste más fuerte`, icon: ICONS.trophy.leccion, unlocked: true, rank: null },
    { id: 7, name: 'Campeón Invicto', desc: 'Ganar todos los partidos de la temporada', icon: ICONS.trophy.invicto, unlocked: false, lockedReason: 'Completa la próxima temporada sin derrotas para desbloquear', rank: null },
    { id: 8, name: 'Racha Inmaculada', desc: '10+ partidos seguidos sin faltar', icon: ICONS.trophy.inmaculada, unlocked: false, lockedReason: `Tu máxima racha fue ${miEstadistica.rachaMax || 0}. ¡A por la siguiente!`, rank: null },
  ];

  const tipoFutbol = recapData.tipoFutbol || { futbol5: 3, futbol7: 10, futbol11: 1 };
  const tipoPrincipal = Object.entries(tipoFutbol).reduce((a, b) => a[1] > b[1] ? a : b);
  const tipoLabels = { futbol5: 'Fútbol 5', futbol7: 'Fútbol 7', futbol11: 'Fútbol 11' };

  const top5 = [
    { rank: 1, category: 'Pichichi', desc: 'Máximo goleador', icon: ICONS.top5.pichichi, winner: premios.pichichi?.nombre || 'Tú', value: `${premios.pichichi?.goles || miEstadistica.goles || 0} goles`, isMe: premios.pichichi?.usuarioId === perfil?.uid, color: 'tarjeta' },
    { rank: 2, category: 'Mejor Asistidor', desc: 'Más pases de gol', icon: ICONS.top5.asistidor, winner: premios.asistidor?.nombre || 'Nico G.', value: `${premios.asistidor?.asistencias || 0} asistencias`, isMe: premios.asistidor?.usuarioId === perfil?.uid, color: 'albiceleste' },
    { rank: 3, category: 'El Motor', desc: 'Mejor % asistencia', icon: ICONS.top5.motor, winner: 'Tú', value: `${asistenciasPct}%`, isMe: true, color: 'pasto' },
    { rank: 4, category: 'Rey del MVP', desc: 'Más votos compañeros', icon: ICONS.top5.mvp, winner: premios.mvp?.nombre || 'Lucas M.', value: `${premios.mvp?.mvps || 0} MVPs`, isMe: premios.mvp?.usuarioId === perfil?.uid, color: 'tarjeta' },
    { rank: 5, category: 'Apuestas King', desc: 'Mejor % acierto', icon: ICONS.top5.apuestas, winner: 'Fede L.', value: `${apuestas.winRate?.toFixed(0) || 0}%`, isMe: false, color: 'albiceleste' },
  ];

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
        text = `Mi sala de trofeos en ${grupoActivo.nombre}: ${trophies.filter(t => t.unlocked).length} trofeos desbloqueados de 8 🏆`;
        break;
      case 'general':
        text = `Mi general de temporada en ${grupoActivo.nombre}: Pichichi con ${miEstadistica.goles || 0} goles, ${titularPct}% titular, formación 2-3-1 ⚽`;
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
          {timelineEvents.map((event, index) => (
            <Reveal as="article"
              key={event.time}
              className={clsx(
                styles.timelineEvent,
                styles[`stagger${index + 1}`]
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
          <div className={styles.resultScore}>{miEstadistica.pj || 0} - {miEstadistica.sanciones || 1} - {miEstadistica.rachaMax || 7}</div>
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
          <h3 className={styles.equipoIdealTitle}>Equipo Ideal — 2-3-1 ({tipoLabels[tipoPrincipal[0]]})</h3>
          <div className={styles.equipoIdealFormation}>
            <div className={styles.equipoIdealRow}>
              <div className={clsx(styles.playerCard, equipoIdeal.titulares?.[8]?.uid === perfil?.uid && styles.generalPlayerMe)}>
                <span className={clsx(styles.playerPos, styles[getPosClass('DC')])}>DC</span>
                <div className={styles.playerName}>{equipoIdeal.titulares?.[8]?.nombre || 'Tú'}</div>
                <div className={styles.playerStats}>{equipoIdeal.titulares?.[8]?.goles || miEstadistica.goles || 12} goles · {equipoIdeal.titulares?.[8]?.mvps || miEstadistica.mvps || 3} MVP</div>
              </div>
            </div>
            <div className={styles.equipoIdealRow}>
              {['MC', 'MI', 'MD'].map((pos, i) => (
                <div key={pos} className={styles.playerCard}>
                  <span className={clsx(styles.playerPos, styles[getPosClass(pos)])}>{pos}</span>
                  <div className={styles.playerName}>{equipoIdeal.titulares?.[4 + i]?.nombre || `Jugador ${i + 1}`}</div>
                  <div className={styles.playerStats}>{equipoIdeal.titulares?.[4 + i]?.asistencias || 5} asist · {equipoIdeal.titulares?.[4 + i]?.mvps || 2} MVP</div>
                </div>
              ))}
            </div>
            <div className={styles.equipoIdealRow}>
              {['DC', 'DC'].map((pos, i) => (
                <div key={pos + i} className={styles.playerCard}>
                  <span className={clsx(styles.playerPos, styles[getPosClass(pos)])}>{pos}</span>
                  <div className={styles.playerName}>{equipoIdeal.titulares?.[1 + i]?.nombre || `Defensa ${i + 1}`}</div>
                  <div className={styles.playerStats}>{equipoIdeal.titulares?.[1 + i]?.rating || 8.5} rating · {equipoIdeal.titulares?.[1 + i]?.pj || 14}/{totalPartidos} PJ</div>
                </div>
              ))}
            </div>
            <div className={styles.equipoIdealRow}>
              <div className={styles.playerCard}>
                <span className={clsx(styles.playerPos, styles[getPosClass('POR')])}>POR</span>
                <div className={styles.playerName}>{equipoIdeal.titulares?.[0]?.nombre || 'Portero'}</div>
                <div className={styles.playerStats}>{equipoIdeal.titulares?.[0]?.rating || 8.0} rating · {equipoIdeal.titulares?.[0]?.pj || 12} vallas</div>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal as="article" className={clsx(styles.pichichiCard, styles.stagger3)}>
          <div className={styles.pichichiContent}>
            <div className={clsx(styles.slideIconMedium, styles.iconTarjeta)}>
              {ICONS.general.pichichi}
            </div>
            <div>
              <h3 className={styles.pichichiTitle}>PICHICHI DE TEMPORADA</h3>
              <div className={styles.pichichiName}>Tú — {miEstadistica.goles || 12} goles</div>
              <p className={styles.pichichiDesc}>+{Math.max(0, (miEstadistica.goles || 12) - 9)} sobre el 2º · {((miEstadistica.goles || 12) / Math.max(miEstadistica.pj || 1, 1)).toFixed(2)} gol/partido</p>
              <div className={styles.pichichiBreakdown}>
                <span><strong>Penaltis:</strong> 2/2</span>
                <span><strong>Pie derecho:</strong> 7</span>
                <span><strong>Pie izquierdo:</strong> 3</span>
                <span><strong>Cabeza:</strong> 2</span>
              </div>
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
              <div className={styles.shareStat}><span className={clsx(styles.shareStatValue, styles.gradientPasto)}>1</span><span className={styles.shareStatLabel}>Pichichi</span></div>
              <div className={styles.shareStat}><span className={clsx(styles.shareStatValue, styles.gradientPasto)}>1</span><span className={styles.shareStatLabel}>Motor</span></div>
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