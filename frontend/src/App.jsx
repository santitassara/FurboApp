import { Navigate, Route, Routes } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { useGrupo } from './context/GrupoContext';
import Login from './pages/Login';
import OlvidePassword from './pages/OlvidePassword';
import RestablecerPassword from './pages/RestablecerPassword';
import SeleccionarGrupo from './pages/SeleccionarGrupo';
import Home from './pages/Home';
import Perfil from './pages/Perfil';
import PerfilJugador from './pages/PerfilJugador';
import Jugadores from './pages/Jugadores';
import UltimosPartidos from './pages/UltimosPartidos';
import AdminPanel from './pages/AdminPanel';
import AdminUsuarios from './pages/AdminUsuarios';
import MiEquipo from './pages/MiEquipo';
import Apostar from './pages/Apostar';
import MisApuestas from './pages/MisApuestas';
import MisPremios from './pages/MisPremios';
import Puntos from './pages/Puntos';
import Recap from './pages/Recap';
import RutaPrivada from './components/RutaPrivada';
import RutaAdmin from './components/RutaAdmin';
import RutaSuperAdmin from './components/RutaSuperAdmin';
import Layout from './components/Layout';
import Boton from './components/Boton';
import InstallAppPrompt from './components/InstallAppPrompt';
import './components/InstallAppPrompt.module.css';
import styles from './App.module.css';

export default function App() {
  const { perfil, cargando, errorAuth, cerrarSesion } = useAuth();
  const { grupoActivo, cargandoGrupos } = useGrupo();

  useEffect(() => {
    window.__furboInstallPrompt = new InstallAppPrompt({
      dismissDaysAndroid: 7,
      dismissDaysIos: 7,
    });
  }, []);

  if (cargando) {
    return <div className={styles.contenedorCargando}>Cargando…</div>;
  }

  if (errorAuth) {
    return (
      <div className={styles.contenedorError}>
        <p className={styles.mensajeError}>{errorAuth}</p>
        <Boton onClick={cerrarSesion}>Reintentar (salir e ingresar de nuevo)</Boton>
      </div>
    );
  }

  if (perfil && !cargandoGrupos && !grupoActivo) {
    return (
      <Routes>
        <Route path="*" element={<SeleccionarGrupo />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={perfil ? <Navigate to="/inicio" replace /> : <Login />} />
      <Route path="/olvide-password" element={<OlvidePassword />} />
      <Route path="/restablecer-password" element={<RestablecerPassword />} />
      <Route path="/grupos" element={<RutaPrivada><SeleccionarGrupo /></RutaPrivada>} />
      <Route
        path="/inicio"
        element={
          <RutaPrivada>
            <Layout>
              <Home />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/perfil"
        element={
          <RutaPrivada>
            <Layout>
              <Perfil />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/jugadores"
        element={
          <RutaPrivada>
            <Layout>
              <Jugadores />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/jugadores/:uid"
        element={
          <RutaPrivada>
            <Layout>
              <PerfilJugador />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/historial"
        element={
          <RutaPrivada>
            <Layout>
              <UltimosPartidos />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/apuestas"
        element={
          <RutaPrivada>
            <Layout>
              <Apostar />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/mis-apuestas"
        element={
          <RutaPrivada>
            <Layout>
              <MisApuestas />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/mis-premios"
        element={
          <RutaPrivada>
            <Layout>
              <MisPremios />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/puntos"
        element={
          <RutaPrivada>
            <Layout>
              <Puntos />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/recap/:grupoId"
        element={
          <RutaPrivada>
            <Layout>
              <Recap />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/mi-equipo/:partidoId"
        element={
          <RutaPrivada>
            <Layout>
              <MiEquipo />
            </Layout>
          </RutaPrivada>
        }
      />
      <Route
        path="/admin"
        element={
          <RutaAdmin>
            <Layout>
              <AdminPanel />
            </Layout>
          </RutaAdmin>
        }
      />
      <Route
        path="/admin/usuarios"
        element={
          <RutaSuperAdmin>
            <Layout>
              <AdminUsuarios />
            </Layout>
          </RutaSuperAdmin>
        }
      />
    </Routes>
  );
}
