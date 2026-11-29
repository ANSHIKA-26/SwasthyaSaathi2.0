import { useContext } from 'react';
import { AppContext } from '../context/contexts.js';

// { userId, getUserId, prefs, updatePrefs, booking, startBooking, setBookingField, goToStep, applyServerBooking, confirmBooking, resetBooking }
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside <AppProvider>.');
  return value;
}
