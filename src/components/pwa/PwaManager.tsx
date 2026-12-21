'use client';

import * as React from 'react';
import { Download, Share2, PlusSquare, X, Check } from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface IosWindow extends Window {
  readonly MSStream?: unknown;
}

interface StandaloneNavigator extends Navigator {
  readonly standalone?: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners: Array<() => void> = [];

export function promptPwaInstall(): Promise<boolean> {
  if (deferredPrompt) {
    return deferredPrompt.prompt().then(() => {
      return deferredPrompt!.userChoice.then((choice) => {
        const accepted = choice.outcome === 'accepted';
        deferredPrompt = null;
        notifyListeners();
        return accepted;
      });
    });
  }
  return Promise.resolve(false);
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const userAgent = window.navigator.userAgent.toLowerCase();
  const win: IosWindow = window;
  return /iphone|ipad|ipod/.test(userAgent) && win.MSStream === undefined;
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav: StandaloneNavigator = window.navigator;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function usePwa() {
  const [canInstall, setCanInstall] = React.useState(false);
  const [installed, setInstalled] = React.useState(false);
  const [isIos, setIsIos] = React.useState(false);

  React.useEffect(() => {
    setCanInstall(!!deferredPrompt);
    setInstalled(isStandalone());
    setIsIos(isIosDevice());

    const update = () => {
      setCanInstall(!!deferredPrompt);
      setInstalled(isStandalone());
    };

    listeners.push(update);
    return () => {
      const idx = listeners.indexOf(update);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }, []);

  return { canInstall, installed, isIos, promptPwaInstall };
}

export function PwaRegister() {
  React.useEffect(() => {
    // Register Service Worker for PWA offline and installability
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
      const swUrl = `${basePath}/sw.js`;
      navigator.serviceWorker
        .register(swUrl)
        .then((reg) => {
          console.log('PWA Service Worker registered:', reg.scope);
        })
        .catch((err) => {
          console.warn('PWA Service Worker registration notice:', err);
        });
    }

    // Capture install prompt event
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      notifyListeners();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    const handleAppInstalled = () => {
      deferredPrompt = null;
      notifyListeners();
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  return null;
}

export function InstallAppButton({
  variant = 'drawer',
  className = '',
}: {
  variant?: 'drawer' | 'navbar';
  className?: string;
}) {
  const { canInstall, installed, isIos } = usePwa();
  const { script } = useTranslation();
  const fontClass = getScriptFontClass(script);

  const [showIosModal, setShowIosModal] = React.useState(false);
  const [installSuccess, setInstallSuccess] = React.useState(false);

  // If already installed as standalone app, show subtle status or hide
  if (installed || installSuccess) {
    if (variant === 'navbar') return null;
    return (
      <div className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-accent-soft/40 border border-accent/20 text-accent text-xs font-medium">
        <Check className="w-3.5 h-3.5" />
        <span className={fontClass}>
          {script === 'english' ? 'App Installed' : transliterate('ऐप इंस्टॉल है', script)}
        </span>
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (isIos) {
      setShowIosModal(true);
      return;
    }

    if (canInstall) {
      const success = await promptPwaInstall();
      if (success) {
        setInstallSuccess(true);
      }
    } else {
      // If browser doesn't support beforeinstallprompt or isn't firing yet, show guidance
      setShowIosModal(true);
    }
  };

  const buttonText =
    script === 'english'
      ? 'Install App'
      : transliterate('ऐप इंस्टॉल करें', script);

  return (
    <>
      {variant === 'navbar' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`h-9 px-2.5 rounded-full border border-accent/40 bg-accent-soft/30 hover:bg-accent text-accent hover:text-on-accent flex items-center space-x-1.5 text-xs font-semibold transition-all duration-200 shadow-subtle focus:outline-none min-h-[36px] ${className}`}
          title="Install Gurukulam App (Offline / Standalone)"
          aria-label="Install App"
        >
          <Download className="w-3.5 h-3.5" />
          <span className={`hidden md:inline xl:hidden 2xl:inline ${fontClass}`}>{buttonText}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`w-full flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl bg-accent text-on-accent font-semibold text-xs hover:bg-accent-hover active:scale-[0.99] transition-all shadow-subtle min-h-[42px] ${fontClass} ${className}`}
        >
          <Download className="w-4 h-4" />
          <span>{buttonText}</span>
        </button>
      )}

      {/* iOS & Desktop Installation Guide Modal */}
      {showIosModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
          onClick={() => setShowIosModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-surface rounded-3xl border border-border-strong shadow-elevated p-6 space-y-4 animate-scaleUp text-textPrimary"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-[10px]">
                  GURU
                </div>
                <h3 className={`font-bold text-sm sm:text-base ${fontClass}`}>
                  {script === 'english'
                    ? 'Install Gurukulam App'
                    : transliterate('गुरुकुलम् ऐप इंस्टॉल करें', script)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                className="p-1.5 rounded-full hover:bg-subtle text-textMuted hover:text-textPrimary transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-textSecondary leading-relaxed">
              {isIos ? (
                <>
                  iPhone / iPad (iOS Safari) par is app ko install karne ke liye:
                </>
              ) : (
                <>
                  Phone, Tablet, Windows, Mac ya Linux par Gurukulam ko ek standalone app ki tarah chalaane ke liye:
                </>
              )}
            </p>

            <div className="space-y-3 bg-subtle/60 p-3.5 rounded-2xl border border-border-subtle text-xs">
              {isIos ? (
                <>
                  <div className="flex items-start space-x-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Safari mein neeche <strong>Share icon</strong> (
                      <Share2 className="w-3.5 h-3.5 inline mx-0.5 text-accent" />
                      ) par tap karein.
                    </span>
                  </div>
                  <div className="flex items-start space-x-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Menu mein neeche scroll karke <strong>Add to Home Screen</strong> (
                      <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-accent" />
                      ) chunein.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start space-x-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Browser address bar mein <strong>Install Icon (⊕)</strong> ya browser menu (⋮) kholiye.
                    </span>
                  </div>
                  <div className="flex items-start space-x-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong>&quot;Install Gurukulam&quot;</strong> ya <strong>&quot;Add to Home Screen&quot;</strong> par click karein.
                    </span>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="w-full py-2.5 rounded-xl bg-accent text-on-accent font-semibold text-xs hover:bg-accent-hover transition-colors"
            >
              Theek Hai (Got it)
            </button>
          </div>
        </div>
      )}
    </>
  );
}
