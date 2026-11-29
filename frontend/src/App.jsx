import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout.jsx';
import { AppProvider } from './context/AppProvider.jsx';
import { LanguageProvider } from './context/LanguageProvider.jsx';
import { VoiceProvider } from './context/VoiceProvider.jsx';
import Appointments from './pages/Appointments.jsx';
import Booking from './pages/Booking.jsx';
import Emergency from './pages/Emergency.jsx';
import Guidance from './pages/Guidance.jsx';
import Home from './pages/Home.jsx';
import Hospital from './pages/Hospital.jsx';
import Language from './pages/Language.jsx';
import NotFound from './pages/NotFound.jsx';
import Opd from './pages/Opd.jsx';
import Results from './pages/Results.jsx';
import DoctorVisits from './pages/DoctorVisits.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AppProvider>
          <VoiceProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="language" element={<Language />} />
                <Route path="results" element={<Results />} />
                <Route path="hospitals/:id" element={<Hospital />} />
                <Route path="hospitals/:id/opd" element={<Opd />} />
                <Route path="hospitals/:id/book" element={<Booking />} />
                <Route path="appointments" element={<Appointments />} />
                <Route path="doctor-visits" element={<DoctorVisits />} />
                <Route path="guidance" element={<Guidance />} />
                <Route path="emergency" element={<Emergency />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </VoiceProvider>
        </AppProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}
