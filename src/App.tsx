import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Download,
  Globe,
  Laptop,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Phone,
  Pill,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type ConfirmationResult } from 'firebase/auth';
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from './firebase';

type AppView = 'landing' | 'workspace';
type WorkspaceTab = 'chat' | 'adr' | 'drugs' | 'diseases';
type AuthMode = 'email' | 'phone';

interface ChatMessage {
  role: 'assistant' | 'user';
  text: string;
}

const NARANJO_QUESTIONS = [
  { id: 1, text: 'Are there previous conclusive reports on this reaction?', yes: 1, no: 0 },
  { id: 2, text: 'Did the adverse event appear after the suspected drug was administered?', yes: 2, no: -1 },
  { id: 3, text: 'Did the adverse reaction improve when the drug was discontinued or a specific antagonist was given?', yes: 1, no: 0 },
  { id: 4, text: 'Did the adverse reaction reappear when the drug was readministered?', yes: 2, no: -1 },
  { id: 5, text: 'Are there alternative causes (other than the drug) that could on their own have caused the reaction?', yes: -1, no: 2 },
  { id: 6, text: 'Did the reaction reappear when a placebo was given?', yes: -1, no: 1 },
  { id: 7, text: 'Was the drug detected in blood (or other fluids) in concentrations known to be toxic?', yes: 1, no: 0 },
  { id: 8, text: 'Was the reaction more severe when the dose was increased or less severe when decreased?', yes: 1, no: 0 },
  { id: 9, text: 'Did the patient have a similar reaction to the same or similar drugs in any previous exposure?', yes: 1, no: 0 },
  { id: 10, text: 'Was the adverse event confirmed by any objective evidence?', yes: 1, no: 0 },
];

const DRUG_SAFETY_DATA = [
  {
    name: 'Vancomycin',
    category: 'Glycopeptide Antibiotic',
    warning: 'Nephrotoxicity & Ototoxicity Risk',
    monitoring: 'Monitor AUC/MIC (target 400–600 mg·h/L), serum creatinine, and urine output daily.',
    contraindications: 'Known hypersensitivity; use caution with concurrent aminoglycosides or piperacillin-tazobactam.',
  },
  {
    name: 'Warfarin',
    category: 'Vitamin K Antagonist Anticoagulant',
    warning: 'Boxed Warning: Major or Fatal Bleeding',
    monitoring: 'Check INR regularly (target 2.0–3.0 for most indications); screen CYP2C9/VKORC1 interactions.',
    contraindications: 'Active bleeding, pregnancy, severe uncontrolled hypertension, recent CNS surgery.',
  },
  {
    name: 'Amiodarone',
    category: 'Class III Antiarrhythmic',
    warning: 'Boxed Warning: Pulmonary Toxicity, Hepatotoxicity & Proarrhythmia',
    monitoring: 'Baseline and periodic PFTs, chest X-ray, LFTs, TSH/free T4, and ECG (QTc interval).',
    contraindications: 'Cardiogenic shock, severe sinus-node dysfunction, second- or third-degree AV block without pacemaker.',
  },
  {
    name: 'Metformin',
    category: 'Biguanide Antihyperglycemic',
    warning: 'Boxed Warning: Metformin-Associated Lactic Acidosis (MALA)',
    monitoring: 'Assess eGFR before initiation and annually; monitor Vitamin B12 levels on long-term therapy.',
    contraindications: 'Severe renal impairment (eGFR < 30 mL/min/1.73 m²), acute or chronic metabolic acidosis.',
  },
];

const DISEASE_DATA = [
  {
    title: 'Nephrotic Syndrome',
    specialty: 'Nephrology & Clinical Pharmacy',
    criteria: 'Heavy proteinuria (> 3.5 g/24h), hypoalbuminemia (< 3.0 g/dL), peripheral edema, and hyperlipidemia.',
    management: 'Corticosteroids (prednisolone) for minimal change disease, ACEi/ARB for antiproteinuric effect, loop diuretics + salt restriction for edema, and VTE prophylaxis if albumin < 2.0 g/dL.',
  },
  {
    title: 'Stevens-Johnson Syndrome / TEN',
    specialty: 'Pharmacovigilance Emergency',
    criteria: 'Mucocutaneous blistering, atypical target lesions, positive Nikolsky sign, and epidermal detachment (<10% BSA in SJS; >30% in TEN).',
    management: 'Immediate withdrawal of offending drug (allopurinol, carbamazepine, lamotrigine, sulfonamides), burn-unit supportive care, fluid/electrolyte balance, and ophthalmology consult.',
  },
  {
    title: 'Community-Acquired Pneumonia (CAP)',
    specialty: 'Infectious Diseases',
    criteria: 'Acute cough, fever, dyspnea, pleuritic chest pain with new lobar or interstitial infiltrate on chest radiograph; stratify with CURB-65.',
    management: 'Outpatient without comorbidities: Amoxicillin or Doxycycline. Inpatient non-ICU: Beta-lactam (ceftriaxone) + Macrolide (azithromycin) or respiratory fluoroquinolone.',
  },
];

export function App() {
  const [view, setView] = useState<AppView>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('email');
  const [isRegister, setIsRegister] = useState(false);
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('+91');
  const [otpInput, setOtpInput] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Welcome to Vigilytics Clinical AI. Ask any question about drug-drug interactions, ADR causality assessment, renal dosing, or therapeutic justification.',
    },
  ]);

  const [naranjoAnswers, setNaranjoAnswers] = useState<Record<number, 'yes' | 'no' | 'unknown'>>({});
  const [drugQuery, setDrugQuery] = useState('');
  const [diseaseQuery, setDiseaseQuery] = useState('');

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => {
      if (user) {
        setUserLabel(user.email || user.phoneNumber || user.displayName || 'Signed In');
      } else {
        setUserLabel(null);
      }
    });
  }, []);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    if (!auth || !googleProvider) {
      setUserLabel('demo@vigilytics.app');
      setAuthOpen(false);
      setView('workspace');
      return;
    }
    try {
      setAuthLoading(true);
      await signInWithPopup(auth, googleProvider);
      setAuthOpen(false);
      setView('workspace');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!auth) {
      setUserLabel(emailInput.trim());
      setAuthOpen(false);
      setView('workspace');
      return;
    }
    try {
      setAuthLoading(true);
      if (isRegister) {
        await createUserWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
      } else {
        await signInWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
      }
      setAuthOpen(false);
      setView('workspace');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!auth) {
      setUserLabel(phoneInput.trim());
      setAuthOpen(false);
      setView('workspace');
      return;
    }
    try {
      setAuthLoading(true);
      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'invisible' });
      const result = await signInWithPhoneNumber(auth, phoneInput.trim(), verifier);
      setConfirmationResult(result);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    try {
      setAuthLoading(true);
      await confirmationResult.confirm(otpInput.trim());
      setAuthOpen(false);
      setView('workspace');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (auth) await signOut(auth);
    setUserLabel(null);
  };

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || chatLoading) return;

    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: data.error || 'Error contacting Gemini AI.' },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Backend server unreachable. Make sure the Express server is running (npm start) and GEMINI_API_KEY is set.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const naranjoScore = NARANJO_QUESTIONS.reduce((sum, q) => {
    const ans = naranjoAnswers[q.id];
    if (ans === 'yes') return sum + q.yes;
    if (ans === 'no') return sum + q.no;
    return sum;
  }, 0);

  const naranjoCategory =
    naranjoScore >= 9
      ? 'Definite ADR'
      : naranjoScore >= 5
      ? 'Probable ADR'
      : naranjoScore >= 1
      ? 'Possible ADR'
      : 'Doubtful ADR';

  const filteredDrugs = DRUG_SAFETY_DATA.filter(
    (d) =>
      d.name.toLowerCase().includes(drugQuery.toLowerCase()) ||
      d.category.toLowerCase().includes(drugQuery.toLowerCase())
  );

  const filteredDiseases = DISEASE_DATA.filter(
    (dis) =>
      dis.title.toLowerCase().includes(diseaseQuery.toLowerCase()) ||
      dis.specialty.toLowerCase().includes(diseaseQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#0b0b0e] text-zinc-100 selection:bg-teal-500/30">
      <div id="recaptcha-container" />

      {authOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111116] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Activity className="h-5 w-5 text-teal-400" />
                <h2 className="text-lg font-bold text-white">Sign in to Vigilytics</h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isFirebaseConfigured && (
              <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                Firebase keys are blank in <code>.env</code>—running in instant local preview mode.
              </p>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={authLoading}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 cursor-pointer"
            >
              Continue with Google
            </button>

            <div className="mt-4 flex rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => setAuthMode('email')}
                className={`flex-1 rounded-lg py-1.5 font-medium cursor-pointer ${
                  authMode === 'email' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                Email &amp; Password
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('phone')}
                className={`flex-1 rounded-lg py-1.5 font-medium cursor-pointer ${
                  authMode === 'phone' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                Phone OTP
              </button>
            </div>

            {authMode === 'email' ? (
              <form onSubmit={handleEmailAuth} className="mt-4 space-y-3">
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-teal-500"
                />
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Password (min 6 characters)"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-xl bg-teal-400 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-teal-300 cursor-pointer"
                >
                  {isRegister ? 'Create Account' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsRegister(!isRegister)}
                  className="w-full text-center text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  {isRegister ? 'Already have an account? Sign In' : 'New here? Create an account'}
                </button>
              </form>
            ) : !confirmationResult ? (
              <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
                <div className="relative">
                  <Phone className="absolute top-3 left-3 h-4 w-4 text-zinc-500" />
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pr-3.5 pl-9 text-sm text-white outline-none focus:border-teal-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-xl bg-teal-400 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-teal-300 cursor-pointer"
                >
                  Send SMS OTP
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
                <input
                  type="text"
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-xl bg-teal-400 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-teal-300 cursor-pointer"
                >
                  Verify &amp; Continue
                </button>
              </form>
            )}

            {authError && <p className="mt-3 text-xs text-rose-400">{authError}</p>}
          </div>
        </div>
      )}

      {view === 'landing' ? (
        <>
          <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#0b0b0e]/85 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900">
                  <Activity className="h-4 w-4 text-teal-400" />
                </div>
                <div>
                  <span className="text-base font-bold tracking-tight text-white">Vigilytics</span>
                  <span className="ml-2 hidden rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-medium text-teal-300 sm:inline-block">
                    Pharmacovigilance AI
                  </span>
                </div>
              </div>

              <nav className="hidden items-center gap-6 text-sm text-zinc-400 md:flex">
                <a href="#modules" className="transition hover:text-white">Clinical Modules</a>
                <a href="#platforms" className="transition hover:text-white">PC &amp; Mobile</a>
              </nav>

              <div className="flex items-center gap-2.5">
                {userLabel ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 text-teal-400" />
                    <span className="max-w-[120px] truncate">{userLabel}</span>
                    <LogOut className="h-3 w-3 text-zinc-500" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 cursor-pointer"
                  >
                    <LogIn className="h-3.5 w-3.5 text-teal-400" />
                    Sign In
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setView('workspace')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 cursor-pointer"
                >
                  Open Web App
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </header>

          <section className="border-b border-zinc-800/70">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-12 md:items-center md:py-20">
              <div className="space-y-6 md:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1 text-xs text-zinc-300">
                  <Sparkles className="h-3.5 w-3.5 text-teal-400" />
                  <span>Powered by Gemini AI &amp; Firebase Cloud</span>
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
                  Clinical Pharmacovigilance &amp; Drug Safety Intelligence
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
                  Evaluate adverse drug reactions with the Naranjo scale, verify drug safety profiles,
                  review disease protocols, and consult live Gemini clinical AI across PC and mobile.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setView('workspace')}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-zinc-950 shadow-lg transition hover:bg-zinc-200 cursor-pointer"
                  >
                    <Globe className="h-4 w-4" />
                    Use on Website (PC &amp; Mobile)
                  </button>

                  <a
                    href="/Vigilytics.apk"
                    download="Vigilytics.apk"
                    className="inline-flex items-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/10 px-5 py-3 text-sm font-semibold text-teal-200 transition hover:bg-teal-500/20"
                  >
                    <Download className="h-4 w-4 text-teal-400" />
                    Download Android APK
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                    Google, Email &amp; Phone OTP Authentication
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                    Live Server-Side Gemini AI
                  </span>
                </div>
              </div>

              <div className="md:col-span-5">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 shadow-2xl">
                  <div className="flex items-center gap-4 border-b border-zinc-800 pb-5">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-950">
                      <Activity className="h-7 w-7 text-teal-400" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-white">Vigilytics Platform</h2>
                      <p className="text-xs text-zinc-400">Clinical &amp; ADR Decision Support</p>
                      <span className="mt-1.5 inline-block rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        Online &amp; Ready
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 space-y-3 text-xs text-zinc-300">
                    <div className="flex items-center justify-between rounded-lg border border-zinc-800/90 bg-zinc-950/60 px-3.5 py-2.5">
                      <span className="text-zinc-400">Web App (PC / Mac / iOS)</span>
                      <button
                        type="button"
                        onClick={() => setView('workspace')}
                        className="font-semibold text-white underline underline-offset-4 hover:text-teal-300 cursor-pointer"
                      >
                        Launch Now
                      </button>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-zinc-800/90 bg-zinc-950/60 px-3.5 py-2.5">
                      <span className="text-zinc-400">Android Package (.apk)</span>
                      <a
                        href="/Vigilytics.apk"
                        download="Vigilytics.apk"
                        className="font-semibold text-teal-300 underline underline-offset-4 hover:text-teal-200"
                      >
                        Download APK
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="modules" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8">
              <h2 className="text-2xl font-bold tracking-tight text-white">Core Clinical Modules</h2>
              <p className="mt-1.5 text-sm text-zinc-400">Click any module below to launch it directly in the workspace.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('chat');
                  setView('workspace');
                }}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-left transition hover:border-teal-500/50 cursor-pointer"
              >
                <MessageSquare className="h-6 w-6 text-teal-400" />
                <h3 className="mt-3.5 text-base font-semibold text-white">Vigilytics AI Chat</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Live Gemini AI clinical pharmacology, interaction, and therapeutic justification assistant.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('adr');
                  setView('workspace');
                }}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-left transition hover:border-amber-500/50 cursor-pointer"
              >
                <ShieldAlert className="h-6 w-6 text-amber-400" />
                <h3 className="mt-3.5 text-base font-semibold text-white">ADR Causality Console</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Calculate Naranjo ADR probability scores and grade adverse reaction causality.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('drugs');
                  setView('workspace');
                }}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-left transition hover:border-sky-500/50 cursor-pointer"
              >
                <Pill className="h-6 w-6 text-sky-400" />
                <h3 className="mt-3.5 text-base font-semibold text-white">Drugs &amp; Safety Hub</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Review boxed warnings, contraindications, and laboratory monitoring parameters.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('diseases');
                  setView('workspace');
                }}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-left transition hover:border-purple-500/50 cursor-pointer"
              >
                <BookOpen className="h-6 w-6 text-purple-400" />
                <h3 className="mt-3.5 text-base font-semibold text-white">Disease Reference</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Inspect diagnostic criteria and evidence-based clinical management protocols.
                </p>
              </button>
            </div>
          </section>

          <section id="platforms" className="border-t border-zinc-800/80 bg-zinc-950/60">
            <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
              <div className="grid gap-5 md:grid-cols-3">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
                  <Smartphone className="h-6 w-6 text-teal-400" />
                  <h3 className="mt-4 text-lg font-semibold text-white">Android Mobile</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Install <code className="text-zinc-200">Vigilytics.apk</code> on Android devices for standalone full-screen access.
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
                  <Laptop className="h-6 w-6 text-sky-400" />
                  <h3 className="mt-4 text-lg font-semibold text-white">Windows &amp; Mac PC</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Run directly in Chrome or Edge, or install via the browser address bar as a desktop app.
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
                  <ShieldCheck className="h-6 w-6 text-purple-400" />
                  <h3 className="mt-4 text-lg font-semibold text-white">iPhone &amp; iPad</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Open in Safari and tap <strong>Share → Add to Home Screen</strong> for a native-style icon.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <div className="flex min-h-screen flex-col md:flex-row">
          <aside className="hidden w-64 flex-col justify-between border-r border-zinc-800 bg-[#0e0e13] p-4 md:flex">
            <div>
              <div className="flex items-center gap-2.5 px-2 py-2">
                <Activity className="h-5 w-5 text-teal-400" />
                <span className="text-base font-bold text-white">Vigilytics</span>
              </div>

              <nav className="mt-6 space-y-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium transition cursor-pointer ${
                    activeTab === 'chat' ? 'bg-teal-500/15 text-teal-300' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" />
                  AI Clinical Chat
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('adr')}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium transition cursor-pointer ${
                    activeTab === 'adr' ? 'bg-amber-500/15 text-amber-300' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  <Calculator className="h-4 w-4" />
                  ADR Causality Scale
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('drugs')}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium transition cursor-pointer ${
                    activeTab === 'drugs' ? 'bg-sky-500/15 text-sky-300' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  <Pill className="h-4 w-4" />
                  Drugs &amp; Safety Hub
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('diseases')}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-medium transition cursor-pointer ${
                    activeTab === 'diseases' ? 'bg-purple-500/15 text-purple-300' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  <BookOpen className="h-4 w-4" />
                  Disease Reference
                </button>
              </nav>
            </div>

            <div className="space-y-2 border-t border-zinc-800 pt-4">
              {userLabel && (
                <div className="truncate rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] text-zinc-400">
                  {userLabel}
                </div>
              )}
              <button
                type="button"
                onClick={() => setView('landing')}
                className="flex w-full items-center gap-2 rounded-xl border border-zinc-800 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-900 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Official Website
              </button>
            </div>
          </aside>

          <header className="flex items-center justify-between border-b border-zinc-800 bg-[#0e0e13] px-4 py-3 md:hidden">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-teal-400" />
              <span className="font-bold text-white">Vigilytics</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className="rounded-lg border border-zinc-800 p-2 text-zinc-300"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </header>

          {mobileNavOpen && (
            <div className="space-y-1 border-b border-zinc-800 bg-[#0e0e13] p-3 text-sm md:hidden">
              {(['chat', 'adr', 'drugs', 'diseases'] as WorkspaceTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setMobileNavOpen(false);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left capitalize text-zinc-200 hover:bg-zinc-800"
                >
                  {tab === 'chat' ? 'AI Clinical Chat' : tab === 'adr' ? 'ADR Causality Scale' : tab === 'drugs' ? 'Drugs & Safety Hub' : 'Disease Reference'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setView('landing');
                  setMobileNavOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-left text-teal-400"
              >
                ← Back to Official Website
              </button>
            </div>
          )}

          <main className="flex-1 p-4 sm:p-8">
            {activeTab === 'chat' && (
              <div className="mx-auto flex max-w-3xl flex-col space-y-4">
                <div>
                  <h1 className="text-xl font-bold text-white">Vigilytics AI Clinical Chat</h1>
                  <p className="text-xs text-zinc-400">Connected to live Gemini AI via Express backend.</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    'Check interaction: Warfarin + Amiodarone',
                    'Nephrotic syndrome drug therapy justification',
                    'Vancomycin AUC/MIC nephrotoxicity monitoring',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => sendPrompt(sample)}
                      className="rounded-full border border-zinc-800 bg-zinc-900/70 px-3 py-1 text-xs text-zinc-300 hover:border-teal-500/50 cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>

                <div className="min-h-[340px] max-h-[520px] space-y-3 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`whitespace-pre-wrap rounded-xl p-3.5 text-sm leading-relaxed ${
                        m.role === 'assistant'
                          ? 'border border-zinc-800 bg-zinc-950/80 text-zinc-200'
                          : 'ml-auto max-w-lg bg-teal-500/15 text-teal-100'
                      }`}
                    >
                      {m.text}
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 text-xs text-zinc-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
                      Analyzing clinical query...
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendPrompt(chatInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask any drug safety, ADR, or pharmacology question..."
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-sm text-white outline-none focus:border-teal-500"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-400 px-5 py-3 text-sm font-semibold text-zinc-950 hover:bg-teal-300 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    Ask
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'adr' && (
              <div className="mx-auto max-w-3xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
                  <div>
                    <h1 className="text-xl font-bold text-white">Naranjo ADR Probability Scale</h1>
                    <p className="text-xs text-zinc-300">Answer the 10 clinical criteria to classify ADR causality.</p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-amber-300">Score: {naranjoScore}</div>
                    <div className="text-xs font-semibold text-white">{naranjoCategory}</div>
                  </div>
                </div>

                <div className="space-y-3">
                  {NARANJO_QUESTIONS.map((q) => (
                    <div
                      key={q.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 sm:flex-row sm:items-center"
                    >
                      <p className="text-xs leading-relaxed text-zinc-200 sm:text-sm">
                        <span className="mr-2 font-bold text-zinc-500">{q.id}.</span>
                        {q.text}
                      </p>
                      <div className="flex shrink-0 gap-1.5">
                        {(['yes', 'no', 'unknown'] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => setNaranjoAnswers((prev) => ({ ...prev, [q.id]: choice }))}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition cursor-pointer ${
                              naranjoAnswers[q.id] === choice
                                ? 'bg-amber-400 text-zinc-950'
                                : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'drugs' && (
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="text-xl font-bold text-white">Drugs &amp; Safety Hub</h1>
                    <p className="text-xs text-zinc-400">High-alert drug warnings, contraindications, and monitoring.</p>
                  </div>
                  <div className="relative">
                    <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
                    <input
                      type="text"
                      value={drugQuery}
                      onChange={(e) => setDrugQuery(e.target.value)}
                      placeholder="Search drug or class..."
                      className="rounded-xl border border-zinc-800 bg-zinc-900/70 py-2 pr-4 pl-9 text-xs text-white outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {filteredDrugs.map((drug) => (
                    <div key={drug.name} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-white">{drug.name}</h3>
                        <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] text-sky-300">
                          {drug.category}
                        </span>
                      </div>
                      <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200">
                        {drug.warning}
                      </p>
                      <p className="text-xs text-zinc-300">
                        <strong className="text-white">Monitoring:</strong> {drug.monitoring}
                      </p>
                      <p className="text-xs text-zinc-400">
                        <strong className="text-zinc-200">Contraindications:</strong> {drug.contraindications}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'diseases' && (
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="text-xl font-bold text-white">Clinical Disease Reference</h1>
                    <p className="text-xs text-zinc-400">Diagnostic criteria and pharmacotherapy protocols.</p>
                  </div>
                  <div className="relative">
                    <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
                    <input
                      type="text"
                      value={diseaseQuery}
                      onChange={(e) => setDiseaseQuery(e.target.value)}
                      placeholder="Search condition..."
                      className="rounded-xl border border-zinc-800 bg-zinc-900/70 py-2 pr-4 pl-9 text-xs text-white outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  {filteredDiseases.map((dis) => (
                    <div key={dis.title} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-white">{dis.title}</h3>
                        <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[11px] text-purple-300">
                          {dis.specialty}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300">
                        <strong className="text-white">Diagnostic Criteria:</strong> {dis.criteria}
                      </p>
                      <p className="text-xs text-zinc-300">
                        <strong className="text-white">Management Protocol:</strong> {dis.management}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}

export default App;
