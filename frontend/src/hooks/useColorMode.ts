import { useContext } from 'react';
import { ColorModeContext, type ColorModeContextType } from '@/context/ColorModeContext';

export function useColorMode(): ColorModeContextType {
  const context = useContext(ColorModeContext);
  if (!context) throw new Error('useColorMode must be used inside ColorModeProvider');
  return context;
}
