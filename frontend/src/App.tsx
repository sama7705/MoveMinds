import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BluetoothProvider } from './bluetooth/BluetoothContext';
import { CameraProvider } from './camera/CameraContext';
import { DEV_TOOLS } from './config';
import { AppLayout } from './components/AppLayout';
import { ResultsProvider } from './game/ResultsContext';
import { GestureProvider, useGesture } from './gesture/GestureContext';
import { CameraSetupPage } from './pages/CameraSetupPage';
import { CategoryPage } from './pages/CategoryPage';
import { GameplayPage } from './pages/GameplayPage';
import { RationalePage } from './pages/RationalePage';
import { ResultsPage } from './pages/ResultsPage';
import { WelcomePage } from './pages/WelcomePage';
import { AdminPage } from './pages/AdminPage';
import { TeacherPage } from './pages/TeacherPage';
import { LearningProvider } from './learning/LearningContext';
import { RealtimeProvider } from './realtime/RealtimeContext';
import { ComfortProvider } from './settings/ComfortContext';

/** Developer-only gesture recognition demo; the dynamic import is dropped from production builds. */
const GestureLabPage = DEV_TOOLS ? lazy(() => import('./pages/GestureLabPage')) : null;

/** Error prevention: learning screens are only reachable after the movement test. */
function RequireCalibration({ children }: { children: ReactNode }) {
  const { calibrated } = useGesture();
  return calibrated ? children : <Navigate to="/setup" replace />;
}

export default function App() {
  return (
    <ComfortProvider>
      <CameraProvider>
        <GestureProvider>
          <BluetoothProvider>
          <LearningProvider>
          <RealtimeProvider>
            <ResultsProvider>
              <BrowserRouter>
                <Routes>
                  {/* Teacher and admin interfaces: mouse + keyboard, PIN sign-in, no gesture layer. */}
                  <Route path="teacher" element={<TeacherPage />} />
                  <Route path="admin" element={<AdminPage />} />
                  <Route element={<AppLayout />}>
                    <Route index element={<WelcomePage />} />
                    <Route path="setup" element={<CameraSetupPage />} />
                    <Route path="categories" element={<RequireCalibration><CategoryPage /></RequireCalibration>} />
                    <Route path="play/:categoryId" element={<RequireCalibration><GameplayPage /></RequireCalibration>} />
                    <Route path="results" element={<RequireCalibration><ResultsPage /></RequireCalibration>} />
                    <Route path="rationale" element={<RationalePage />} />
                    {GestureLabPage && (
                      <Route path="dev/gestures" element={<Suspense fallback={null}><GestureLabPage /></Suspense>} />
                    )}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </BrowserRouter>
            </ResultsProvider>
          </RealtimeProvider>
          </LearningProvider>
          </BluetoothProvider>
        </GestureProvider>
      </CameraProvider>
    </ComfortProvider>
  );
}
