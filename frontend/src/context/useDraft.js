import { createContext, useContext } from 'react';

export const DraftContext = createContext(null);

export function useDraft() {
  const context = useContext(DraftContext);
  if (!context) {
    throw new Error('useDraft must be used within a DraftProvider');
  }
  return context;
}
