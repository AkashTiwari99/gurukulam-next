'use client';

import * as React from 'react';

export type WorkbenchMode = 'student' | 'researcher';

interface WorkbenchContextValue {
  mode: WorkbenchMode;
  setMode: (mode: WorkbenchMode) => void;
  toggleMode: () => void;
}

const MODE_KEY = 'gurukulam_workbench_mode';

const WorkbenchContext = React.createContext<WorkbenchContextValue | null>(null);

export function WorkbenchProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = React.useState<WorkbenchMode>('student');

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODE_KEY);
      if (saved === 'student' || saved === 'researcher') {
        setModeState(saved);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  const setMode = React.useCallback((next: WorkbenchMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(MODE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleMode = React.useCallback(() => {
    setMode(mode === 'student' ? 'researcher' : 'student');
  }, [mode, setMode]);

  const value = React.useMemo(
    () => ({ mode, setMode, toggleMode }),
    [mode, setMode, toggleMode]
  );

  return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>;
}

export function useWorkbench(): WorkbenchContextValue {
  const ctx = React.useContext(WorkbenchContext);
  if (!ctx) {
    throw new Error('useWorkbench must be used inside WorkbenchProvider');
  }
  return ctx;
}
