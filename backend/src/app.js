const path = require('node:path');
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const usuariosRoutes = require('./routes/usuariosRoutes');
const partidosRoutes = require('./routes/partidosRoutes');
const usuariosGrupoRoutes = require('./routes/usuariosGrupoRoutes');
const apuestasRoutes = require('./routes/apuestasRoutes');
const premiosRoutes = require('./routes/premiosRoutes');
const invitadosRoutes = require('./routes/invitadosRoutes');
const programacionesRoutes = require('./routes/programacionesRoutes');
const gruposRoutes = require('./routes/gruposRoutes');
const recapRoutes = require('./routes/recapRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');
const backupRoutes = require('./routes/backupRoutes');
const puntosRoutes = require('./routes/puntosRoutes');
const manejadorErrores = require('./middlewares/manejadorErrores');
const emitirActualizacionGrupo = require('./middlewares/emitirActualizacionGrupo');

const app = express();

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/grupos/:grupoId/partidos', emitirActualizacionGrupo, partidosRoutes);
app.use('/api/grupos/:grupoId/usuarios', emitirActualizacionGrupo, usuariosGrupoRoutes);
app.use('/api/grupos/:grupoId/apuestas', emitirActualizacionGrupo, apuestasRoutes);
app.use('/api/grupos/:grupoId/premios', emitirActualizacionGrupo, premiosRoutes);
app.use('/api/grupos/:grupoId/invitados', emitirActualizacionGrupo, invitadosRoutes);
app.use('/api/grupos/:grupoId/programaciones', emitirActualizacionGrupo, programacionesRoutes);
app.use('/api/grupos/:grupoId/recap', emitirActualizacionGrupo, recapRoutes);
app.use('/api/grupos/:grupoId/puntos', emitirActualizacionGrupo, puntosRoutes);
app.use('/api/grupos', gruposRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/backup', backupRoutes);

app.use(express.static(path.join(__dirname, '../../frontend/dist')));
app.get(/^\/(?!api|uploads|socket\.io).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/dist/index.html'));
});

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use(manejadorErrores);

module.exports = app;
