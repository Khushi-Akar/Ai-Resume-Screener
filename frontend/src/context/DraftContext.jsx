import { createContext, useContext, useState } from 'react';

const DraftContext = createContext(null);

export function DraftProvider({ children }) {
  const [draftResumeFile, setDraftResumeFile] = useState(null);
  const [draftJobTitle, setDraftJobTitle] = useState('');
  const [draftJobDescription, setDraftJobDescription] = useState('');
  const [draftSourcePath, setDraftSourcePath] = useState(null);
  const [draftMode, setDraftMode] = useState(null);

  const clearDraft = () => {
    setDraftResumeFile(null);
    setDraftJobTitle('');
    setDraftJobDescription('');
    setDraftSourcePath(null);
    setDraftMode(null);
  };

  return (
    <DraftContext.Provider
      value={{
        draftResumeFile,
        setDraftResumeFile,
        draftJobTitle,
        setDraftJobTitle,
        draftJobDescription,
        setDraftJobDescription,
        draftSourcePath,
        setDraftSourcePath,
        draftMode,
        setDraftMode,
        clearDraft,
      }}
    >
      {children}
    </DraftContext.Provider>
  );
}

export function useDraft() {
  const context = useContext(DraftContext);
  if (!context) {
    throw new Error('useDraft must be used within a DraftProvider');
  }
  return context;
}
