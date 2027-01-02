import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  ExternalLink,
  Info,
  Play,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import logoSymbolUrl from '../../../branding/identity/logo-symbol.svg';

export const WELCOME_DISMISSED_KEY = 'autolab_welcome_dismissed';
export const AUTHOR_NAME = 'Isiaka Mosudi';
export const AUTHOR_LINKEDIN_URL = 'https://www.linkedin.com/in/isiaka-mosudi/';
export const AUTHOR_AFFILIATION = 'University of Applied Science (FH Technikum) Wien';
export const PROJECT_REPO_URL = 'https://github.com/imosudi/autolab-sim';

export type WelcomeModalTab = 'overview' | 'guide' | 'about';

/**
 * Safely reads the welcome-modal dismissal preference from localStorage.
 * Returns false if storage is unavailable or inaccessible.
 */
export function isWelcomeDismissed(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Safely persists the welcome-modal dismissal preference to localStorage.
 */
export function markWelcomeDismissed(): void {
  try {
    window.localStorage.setItem(WELCOME_DISMISSED_KEY, 'true');
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

export interface WelcomeModalProps {
  isOpen: boolean;
  initialTab?: WelcomeModalTab;
  onDismiss: () => void;
  onLaunchExample: () => void;
  onCompileWithGemini: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  initialTab = 'overview',
  onDismiss,
  onLaunchExample,
  onCompileWithGemini,
}) => {
  const [activeTab, setActiveTab] = useState<WelcomeModalTab>(initialTab);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const suppressFocusRestoreRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    suppressFocusRestoreRef.current = false;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    primaryButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (!suppressFocusRestoreRef.current) {
        previousFocusRef.current?.focus();
      }
    };
  }, [isOpen, onDismiss]);

  if (!isOpen) {
    return null;
  }

  const handleCompileClick = (): void => {
    suppressFocusRestoreRef.current = true;
    onCompileWithGemini();
  };

  return (
    <div
      className="welcome-backdrop"
      data-testid="welcome-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onDismiss();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="welcome-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
        aria-describedby="welcome-modal-description"
        data-testid="welcome-modal"
      >
        <div className="welcome-header">
          <div className="welcome-brand">
            <img src={logoSymbolUrl} alt="AutoLab" className="welcome-logo" />
            <div>
              <h2 id="welcome-modal-title" className="welcome-title">
                AutoLab
              </h2>
              <p className="welcome-tagline">
                <em>Describe. Simulate. Experiment.</em>
              </p>
            </div>
          </div>

          <button
            type="button"
            className="welcome-close-btn"
            aria-label="Close welcome dialog"
            onClick={onDismiss}
          >
            <X size={16} />
          </button>
        </div>

        <div className="welcome-tabs" role="tablist" aria-label="AutoLab information tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`welcome-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <Sparkles size={13} />
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'guide'}
            className={`welcome-tab-btn ${activeTab === 'guide' ? 'active' : ''}`}
            onClick={() => setActiveTab('guide')}
          >
            <BookOpen size={13} />
            User Guide
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'about'}
            className={`welcome-tab-btn ${activeTab === 'about' ? 'active' : ''}`}
            onClick={() => setActiveTab('about')}
          >
            <Info size={13} />
            About &amp; Author
          </button>
        </div>

        {activeTab === 'overview' && (
          <>
            <p id="welcome-modal-description" className="welcome-description">
              Natural-language-driven discrete-event IoT &amp; edge network simulator with
              live fault injection, AI root-cause diagnosis, and A/B experiments.
            </p>

            <div className="welcome-steps" aria-label="Three-step workflow">
              <div className="welcome-step">
                <div className="welcome-step-label mono">01 — Describe</div>
                <p className="welcome-step-text">
                  Gemini compiles natural-language descriptions into validated simulation
                  JSON using Structured Outputs.
                </p>
              </div>

              <div className="welcome-step-arrow" aria-hidden="true">
                <ArrowRight size={15} />
              </div>

              <div className="welcome-step">
                <div className="welcome-step-label mono">02 — Simulate</div>
                <p className="welcome-step-text">
                  A deterministic TypeScript discrete-event simulation engine executes the
                  scenario inside a Web Worker.
                </p>
              </div>

              <div className="welcome-step-arrow" aria-hidden="true">
                <ArrowRight size={15} />
              </div>

              <div className="welcome-step">
                <div className="welcome-step-label mono">03 — Experiment</div>
                <p className="welcome-step-text">
                  Inject faults, investigate root causes with Gemini, and apply
                  counterfactual patches to create Experiment B for comparison.
                </p>
              </div>
            </div>

            <div className="welcome-disclosure">
              <p>
                Built from scratch during the Build the Future with the Gemini API Hackathon
                (Dec 31, 2026 – Jan 10, 2027).
              </p>
              <p>
                No signup or API key required—live AI calls run through a stateless Flask
                proxy.
              </p>
            </div>
          </>
        )}

        {activeTab === 'guide' && (
          <div className="welcome-guide" id="welcome-modal-description">
            <div className="welcome-guide-item">
              <strong className="mono">1. Create or Load a Scenario</strong>
              <p>
                Describe an IoT/edge topology in the left <em>Describe Scenario</em> box
                and click <strong>Compile with Gemini</strong>, choose from 12 validated
                <strong> Reference Presets</strong>, or enable <strong>Manual Topology Mode</strong>{' '}
                to add and connect nodes directly.
              </p>
            </div>
            <div className="welcome-guide-item">
              <strong className="mono">2. Inspect &amp; Arrange the Canvas</strong>
              <p>
                Drag nodes with your mouse, zoom or fit the viewport using the dark
                bottom-left controls, and click <strong>Reset Layout</strong> anytime to
                organise tiers cleanly (Sensors → Gateways → Broker → Cloud).
              </p>
            </div>
            <div className="welcome-guide-item">
              <strong className="mono">3. Run, Pause &amp; Step Deterministically</strong>
              <p>
                Use <strong>PLAY</strong>, <strong>PAUSE</strong>, <strong>STEP</strong>{' '}
                (one discrete event at a time), and speed modes (<code>1×</code>,{' '}
                <code>2×</code>, <code>5×</code>, <code>REAL-TIME</code>). Speed adjusts
                visual pacing only—simulation outcomes remain strictly identical for a
                given seed.
              </p>
            </div>
            <div className="welcome-guide-item">
              <strong className="mono">4. Inject Live Faults</strong>
              <p>
                Click any node or edge on the canvas to toggle <code>UP/DOWN</code> state
                or change link packet loss, bandwidth, and latency at the current virtual
                clock. Scheduled and live faults appear separately in the bottom timeline.
              </p>
            </div>
            <div className="welcome-guide-item">
              <strong className="mono">5. Diagnose, Run Experiment B &amp; Export</strong>
              <p>
                Click <strong>Diagnose with Gemini</strong> to inspect evidence-backed root
                causes, apply the suggested counterfactual patch to spawn{' '}
                <strong>Experiment B</strong> (keeping Experiment A immutable), compare
                deltas in <strong>A/B Compare</strong>, and download JSON or CSV datasets
                from <strong>Export</strong>.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'about' && (
          <div className="welcome-about" id="welcome-modal-description">
            <div className="welcome-author-card">
              <div className="welcome-author-row">
                <User size={15} className="welcome-author-icon" />
                <div>
                  <div className="welcome-author-label">Author</div>
                  <a
                    href={AUTHOR_LINKEDIN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="welcome-link"
                  >
                    {AUTHOR_NAME}
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>

              <div className="welcome-author-row">
                <Building2 size={15} className="welcome-author-icon" />
                <div>
                  <div className="welcome-author-label">Affiliation</div>
                  <div className="welcome-author-value">{AUTHOR_AFFILIATION}</div>
                </div>
              </div>

              <div className="welcome-author-row">
                <ExternalLink size={15} className="welcome-author-icon" />
                <div>
                  <div className="welcome-author-label">Project Repository</div>
                  <a
                    href={PROJECT_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="welcome-link mono"
                  >
                    {PROJECT_REPO_URL}
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            </div>

            <div className="welcome-about-section">
              <h4>About AutoLab</h4>
              <p>
                AutoLab is an engineering-focused discrete-event simulation workstation for
                modelling connected IoT and edge-computing systems, injecting controlled
                network faults, and evaluating counterfactual design changes.
              </p>
              <p>
                Its architecture strictly separates AI assistance from simulation truth:
                Google Gemini powers structured scenario compilation (<code>/api/compile</code>)
                and root-cause analysis (<code>/api/diagnose</code>) via a stateless Python
                Flask proxy, while all packet scheduling, queueing, edge filtering, QoS 0/1
                retransmissions, and metrics are computed deterministically by the
                TypeScript DES engine inside a browser Web Worker.
              </p>
            </div>

            <div className="welcome-disclosure">
              <p>
                Built from scratch during the Build the Future with the Gemini API Hackathon
                (Dec 31, 2026 – Jan 10, 2027). Released under the MIT Licence.
              </p>
            </div>
          </div>
        )}

        <div className="welcome-actions">
          <button
            ref={primaryButtonRef}
            type="button"
            className="btn btn-primary"
            data-testid="welcome-launch-btn"
            onClick={onLaunchExample}
          >
            <Play size={14} />
            Launch with Example Scenario
          </button>
          <button
            type="button"
            className="btn"
            data-testid="welcome-compile-btn"
            onClick={handleCompileClick}
          >
            <Sparkles size={14} />
            Compile with Gemini
          </button>
        </div>
      </div>
    </div>
  );
};
