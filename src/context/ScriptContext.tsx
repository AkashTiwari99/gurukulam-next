'use client';

import * as React from 'react';
import { Script, SUPPORTED_SCRIPTS } from '@/lib/transliterate';
import { TranslationKey, getTranslation, getHtmlLang } from '@/lib/i18n';

interface ScriptContextValue {
  script: Script;
  setScript: (script: Script) => void;
  t: (key: TranslationKey) => string;
}

const ScriptContext = React.createContext<ScriptContextValue | undefined>(undefined);

const STORAGE_KEY = 'gurukulam_script';

export function ScriptProvider({ children }: { children: React.ReactNode }) {
  // Always default to 'devanagari' on initial render for zero hydration mismatch
  const [script, setScriptState] = React.useState<Script>('devanagari');

  // Load user preference on client mount
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Script | null;
      if (
        saved &&
        SUPPORTED_SCRIPTS.some((s) => s.id === saved)
      ) {
        setScriptState(saved);
        if (typeof document !== 'undefined') {
          document.documentElement.lang = getHtmlLang(saved);
        }
      }
    } catch (_) {}
  }, []);

  const setScript = React.useCallback((newScript: Script) => {
    setScriptState(newScript);
    try {
      localStorage.setItem(STORAGE_KEY, newScript);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = getHtmlLang(newScript);
      }
    } catch (_) {}
  }, []);

  const t = React.useCallback(
    (key: TranslationKey): string => {
      return getTranslation(script, key);
    },
    [script]
  );

  const value = React.useMemo(() => ({ script, setScript, t }), [script, setScript, t]);

  return (
    <ScriptContext.Provider value={value}>
      {children}
    </ScriptContext.Provider>
  );
}

export function useScript(): ScriptContextValue {
  const context = React.useContext(ScriptContext);
  if (!context) {
    return {
      script: 'devanagari',
      setScript: () => {},
      t: (key: TranslationKey) => getTranslation('devanagari', key),
    };
  }
  return context;
}

export function useTranslation() {
  const { script, setScript, t } = useScript();
  return { script, setScript, t };
}
