import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGrupo } from '../context/GrupoContext';
import api from '../services/api';
import { rutaGrupo } from '../utils/rutasGrupo';
import styles from './RecapBanner.module.css';

export default function RecapBanner({ onClose }) {
  const { grupoActivo } = useGrupo();
  const navigate = useNavigate();
  const [bannerData, setBannerData] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [cerrado, setCerrado] = useState(false);

  useEffect(() => {
    async function cargarBanner() {
      if (!grupoActivo) return;
      setCargando(true);
      try {
        const { data } = await api.get(rutaGrupo(grupoActivo.id, '/recap/banner'));
        setBannerData(data);
      } catch (err) {
        console.error('Error cargando banner recap:', err);
      } finally {
        setCargando(false);
      }
    }
    cargarBanner();
  }, [grupoActivo]);

  if (cerrado || cargando || !bannerData || !bannerData.mostrar) {
    return null;
  }

  const irAlRecap = () => navigate(`/recap/${grupoActivo.id}`);

  const handleClose = (e) => {
    e.stopPropagation();
    setCerrado(true);
    if (onClose) onClose();
  };

  const resumen = bannerData.resumen || {};
  const rating = Number(resumen.ratingPromedio) || 0;
  const stats = [
    { label: 'Partidos', value: resumen.partidosJugados ?? 0 },
    { label: 'Goles', value: resumen.golesTotales ?? 0 },
    { label: 'Rating', value: rating > 0 ? rating.toFixed(1) : '—' },
  ];

  return (
    <section className={styles.banner} aria-label="Recap de fin de temporada">
      <div className={styles.glow} aria-hidden="true" />

      <button
        type="button"
        className={styles.cerrar}
        onClick={handleClose}
        aria-label="Cerrar banner de recap"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>

      <div className={styles.cabecera}>
        <div className={styles.icono} aria-hidden="true">🏆</div>
        <div className={styles.textos}>
          <span className={styles.eyebrow}>Wrapped {bannerData.temporada}</span>
          <h3 className={styles.titulo}>Tu temporada ya está lista</h3>
          <p className={styles.subtitulo}>{bannerData.mensaje}</p>
        </div>
      </div>

      <div className={styles.stats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.stat}>
            <span className={styles.statValor}>{stat.value}</span>
            <span className={styles.statLabel}>{stat.label}</span>
          </div>
        ))}
        {resumen.tuPremio && (
          <div className={styles.premio}>
            <span className={styles.statLabel}>Tu premio</span>
            <span className={styles.premioValor}>{resumen.tuPremio}</span>
          </div>
        )}
      </div>

      <button type="button" className={styles.cta} onClick={irAlRecap}>
        Ver mi recap
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 5l7 7-7 7" />
        </svg>
      </button>
    </section>
  );
}
