import styles from './ReglasPuntos.module.css';

const REGLAS = [
  { icono: '⚽', concepto: 'Gol', puntos: 15 },
  { icono: '🎯', concepto: 'Asistencia', puntos: 10 },
  { icono: '🏆', concepto: 'MVP', puntos: 25 },
  { icono: '⭐', concepto: 'Valoración ≥ 8', puntos: 5 },
  { icono: '🥇', concepto: '1ª Victoria de la semana', puntos: 20 },
];

const LIMITES = [
  'Máx 60 pts/partido',
  'Límite semanal 150 pts',
  'Pozo casa 30% excedente',
];

export default function ReglasPuntos() {
  return (
    <div className={styles.contenedor} data-testid="reglas-puntos">
      <h3 className={styles.titulo}>REGLAS DE PUNTOS POR RENDIMIENTO</h3>
      <table className={styles.tabla} role="table">
        <thead>
          <tr>
            <th scope="col" className={styles.th}>Concepto</th>
            <th scope="col" className={styles.thPts}>Puntos</th>
          </tr>
        </thead>
        <tbody>
          {REGLAS.map((regla, index) => (
            <tr key={index} className={styles.tr}>
              <td className={styles.td}>
                <span className={styles.icono} aria-hidden="true">{regla.icono}</span>
                <span>{regla.concepto}</span>
              </td>
              <td className={styles.tdPts}>{regla.puntos} pts</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.limites}>
        {LIMITES.map((limite, index) => (
          <p key={index} className={styles.limite}>
            <span className={styles.limiteIcono} aria-hidden="true">•</span>
            {limite}
          </p>
        ))}
      </div>
    </div>
  );
}