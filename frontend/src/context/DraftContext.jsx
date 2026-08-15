import { createContext, useContext, useState } from 'react';

const DraftContext = createContext(null);

export function DraftProvider({ children }) {
  const [draftResumeFile, setDraftResumeFile] = useState(null);
  const [draftJobTitle, setDraftJobTitle] = useState('');
  const [draftJobDescription, setDraftJobDescription] = useState('');
  const [draftSourcePath, setDraftSourcePath] = useState(null);
  const [draftMode, setDraftMode] = useState(null);

  // Quiz draft states
  const [draftQuizJobTitle, setDraftQuizJobTitle] = useState('');
  const [draftQuizSelectedSubjects, setDraftQuizSelectedSubjects] = useState([]);
  const [draftQuizQuestions, setDraftQuizQuestions] = useState([]);
  const [draftQuizCurrentIndex, setDraftQuizCurrentIndex] = useState(0);
  const [draftQuizAnswers, setDraftQuizAnswers] = useState({});
  const [draftQuizResults, setDraftQuizResults] = useState({});
  const [draftQuizPhase, setDraftQuizPhase] = useState('intake');
  const [draftQuizTotalTimeLeft, setDraftQuizTotalTimeLeft] = useState(0);
  const [draftQuizQuestionStatuses, setDraftQuizQuestionStatuses] = useState({});

  const clearDraft = () => {
    setDraftResumeFile(null);
    setDraftJobTitle('');
    setDraftJobDescription('');
    setDraftSourcePath(null);
    setDraftMode(null);

    // Reset quiz draft states
    setDraftQuizJobTitle('');
    setDraftQuizSelectedSubjects([]);
    setDraftQuizQuestions([]);
    setDraftQuizCurrentIndex(0);
    setDraftQuizAnswers({});
    setDraftQuizResults({});
    setDraftQuizPhase('intake');
    setDraftQuizTotalTimeLeft(0);
    setDraftQuizQuestionStatuses({});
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
        draftQuizJobTitle,
        setDraftQuizJobTitle,
        draftQuizSelectedSubjects,
        setDraftQuizSelectedSubjects,
        draftQuizQuestions,
        setDraftQuizQuestions,
        draftQuizCurrentIndex,
        setDraftQuizCurrentIndex,
        draftQuizAnswers,
        setDraftQuizAnswers,
        draftQuizResults,
        setDraftQuizResults,
        draftQuizPhase,
        setDraftQuizPhase,
        draftQuizTotalTimeLeft,
        setDraftQuizTotalTimeLeft,
        draftQuizQuestionStatuses,
        setDraftQuizQuestionStatuses,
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
