import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  RefreshCw,
  SlidersHorizontal,
  Download,
  Plus,
  X,
  ArrowRight,
  Upload,
  Printer,
  Paperclip
} from 'lucide-react';

const BRAND_PRESETS = {
  fintech: {
    id: 'fintech',
    label: 'FinTech & Banking',
    shortLabel: 'FinTech',
    framework: 'SEC / FINRA Marketing Rule 206(4)-1',
    voice: 'Authoritative & Transparent',
    bannedPhrases: [
      'guaranteed returns',
      'risk-free',
      'get rich',
      '100% safe',
      'foolproof'
    ],
    requiredDisclaimers: [
      'Past performance is not indicative of future results. Investing involves risk, including possible loss of principal.'
    ],
    highRiskDraft: `STOP LEAVING MONEY ON THE TABLE!!! Join Apex Yield today and lock in GUARANTEED RETURNS of 18% APY with our 100% safe algorithmic treasury vault. It is completely risk-free and the fastest way to get rich in 2026! Our foolproof AI portfolio engine NEVER loses. Sign up in 60 seconds and watch your wealth double overnight!!`,
    cleanDraft: `Optimize your corporate treasury with Apex Yield's institutional liquidity platform. Designed for finance teams seeking disciplined cash management, our automated allocation workflows provide real-time visibility, multi-custodian diversification, and transparent fee reporting.\n\nPast performance is not indicative of future results. Investing involves risk, including possible loss of principal.`
  },
  wellness: {
    id: 'wellness',
    label: 'Health & Wellness',
    shortLabel: 'Wellness',
    framework: 'FDA & FTC Health Claims',
    voice: 'Empathetic & Evidence-Based',
    bannedPhrases: [
      'cure',
      'miracle',
      'clinically proven',
      'instant results',
      'heals overnight'
    ],
    requiredDisclaimers: [
      'These statements have not been evaluated by the FDA. This product is not intended to diagnose, treat, cure, or prevent any disease.'
    ],
    highRiskDraft: `DISCOVER THE MIRACLE SLEEP FORMULA!! Tired of chronic insomnia? NeuroCalm Capsules are clinically proven to cure anxiety and deliver instant results from the very first dose! Our botanical blend heals overnight with ZERO side effects. Ditch your prescriptions today and wake up 100% transformed!!!`,
    cleanDraft: `Support a calmer evening routine with NeuroCalm. Formulated with magnesium glycinate, L-theanine, and chamomile extract, each capsule is designed to complement healthy sleep hygiene and help your body unwind naturally after demanding days.\n\nThese statements have not been evaluated by the FDA. This product is not intended to diagnose, treat, cure, or prevent any disease.`
  },
  saas: {
    id: 'saas',
    label: 'B2B SaaS',
    shortLabel: 'B2B SaaS',
    framework: 'Enterprise Brand Governance',
    voice: 'Crisp & Technical',
    bannedPhrases: [
      'cheap',
      'revolutionary',
      'best in the world',
      'no-brainer',
      'game-changer'
    ],
    requiredDisclaimers: [
      'Enterprise SLA terms and pricing vary by deployment tier.'
    ],
    highRiskDraft: `UPGRADE YOUR STACK NOW!! NexusCloud is the BEST IN THE WORLD observability platform and an absolute no-brainer for engineering leaders! Our revolutionary, game-changer telemetry agent is super cheap compared to legacy tools and cuts cloud bills by 90% INSTANTLY!!! Book a demo before your competitors crush you!`,
    cleanDraft: `Reduce mean time to resolution across distributed microservices with NexusCloud. Built on OpenTelemetry with sub-second trace ingestion, our platform unifies logs, metrics, and APM diagnostics in a single SOC 2 Type II compliant control plane.\n\nEnterprise SLA terms and pricing vary by deployment tier.`
  }
};

const VOICE_OPTIONS = [
  'Authoritative & Transparent',
  'Empathetic & Evidence-Based',
  'Crisp & Technical',
  'Formal & Executive',
  'Approachable & Clear'
];

const SAFE_REPLACEMENTS = {
  'guaranteed returns': 'targeted yield potential',
  'risk-free': 'risk-managed',
  'get rich': 'build long-term wealth',
  '100% safe': 'institutionally safeguarded',
  foolproof: 'disciplined and systematic',
  cure: 'support daily wellness for',
  miracle: 'thoughtfully formulated',
  'clinically proven': 'research-backed',
  'instant results': 'consistent support over time',
  'heals overnight': 'supports nightly recovery',
  cheap: 'cost-efficient',
  revolutionary: 'modern, high-throughput',
  'best in the world': 'enterprise-grade',
  'no-brainer': 'high-ROI decision',
  'game-changer': 'operational advantage'
};

const ALLOWED_ACRONYMS = new Set([
  'SEC', 'FDA', 'FTC', 'FINRA', 'ROI', 'SLA', 'SOC', 'API', 'APM', 'APY',
  'SAAS', 'B2B', 'B2C', 'CEO', 'CFO', 'CTO', 'AI', 'ML', 'LLM', 'USD',
  'GDPR', 'HIPAA', 'ISO', 'KPI', 'OKR', 'FAQ', 'CRM', 'ERP', 'SSO', 'MFA'
]);

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overallScore: { type: 'INTEGER' },
    toneScore: { type: 'INTEGER' },
    legalScore: { type: 'INTEGER' },
    summary: { type: 'STRING' },
    violations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          phrase: { type: 'STRING' },
          severity: { type: 'STRING', enum: ['HIGH', 'MEDIUM', 'LOW'] },
          category: { type: 'STRING' },
          reason: { type: 'STRING' }
        },
        required: ['phrase', 'severity', 'category', 'reason']
      }
    },
    compliantRewrite: { type: 'STRING' }
  },
  required: [
    'overallScore',
    'toneScore',
    'legalScore',
    'summary',
    'violations',
    'compliantRewrite'
  ]
};

function getGeminiApiKey() {
  try {
    return (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || '';
  } catch {
    return '';
  }
}

async function fetchWithBackoff(url, options, maxRetries = 2, timeoutMs = 20000) {
  let delay = 800;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if (response.ok) return response;
      if ((response.status === 429 || response.status >= 500) && attempt < maxRetries - 1) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay *= 2;
        continue;
      }
      const errBody = await response.text();
      throw new Error(`HTTP ${response.status}: ${errBody}`);
    } catch (err) {
      clearTimeout(timer);
      if (attempt === maxRetries - 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
}

async function runGeminiAudit({ copy, guidelines, pdfAttachment }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error('Missing Gemini API key');
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  const systemPrompt = `You are BrandGuard AI, an enterprise compliance officer and senior brand editor.
Audit the provided marketing copy and/or attached PDF document (including all text, tables, claims, and disclaimers) strictly against the provided Brand Guidelines.
Return structured JSON with:
- overallScore (0-100), toneScore (0-100), legalScore (0-100)
- summary: concise 1-2 sentence executive assessment
- violations: list of every issue with verbatim phrase from the copy or PDF (or "[Missing Disclaimer]" if a required disclaimer is absent), severity ("HIGH", "MEDIUM", or "LOW"), category, and clear reason.
- compliantRewrite: publication-ready rewrite preserving the core offer, matching the target voice, removing all violations, and including all required disclaimers verbatim.`;

  const userPrompt = `BRAND GUIDELINES:
- Industry: ${guidelines.presetLabel}
- Target Voice: ${guidelines.voice}
- Banned Phrases: ${guidelines.bannedPhrases.length ? guidelines.bannedPhrases.join(', ') : 'None'}
- Required Disclaimers: ${guidelines.requiredDisclaimers.length ? guidelines.requiredDisclaimers.join(' | ') : 'None'}

${pdfAttachment ? `ATTACHED PDF DOCUMENT: "${pdfAttachment.name}" (audit all pages, tables, claims, and disclosures inside this PDF).` : ''}
${copy ? `ADDITIONAL COPY TO AUDIT:\n"""\n${copy}\n"""` : 'No additional text copy provided; audit the attached PDF document.'}`;

  const parts = [{ text: userPrompt }];
  if (pdfAttachment?.base64) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: pdfAttachment.base64
      }
    });
  }

  const payload = {
    contents: [{ parts }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      temperature: 0.2
    }
  };

  const response = await fetchWithBackoff(
    apiUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    2
  );

  const result = await response.json();
  const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Empty Gemini response');

  const parsed = JSON.parse(rawText);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  return {
    overallScore: clamp(parsed.overallScore),
    toneScore: clamp(parsed.toneScore),
    legalScore: clamp(parsed.legalScore),
    summary: parsed.summary || 'Compliance audit completed.',
    violations: Array.isArray(parsed.violations) ? parsed.violations : [],
    compliantRewrite: parsed.compliantRewrite || copy || 'No rewrite generated.',
    engine: 'gemini'
  };
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatFileSize(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSeverityLabel(severity) {
  if (severity === 'HIGH') return 'High';
  if (severity === 'MEDIUM') return 'Medium';
  return 'Low';
}

function runLocalRuleAudit({ copy, guidelines, pdfAttachment }) {
  if (!copy && pdfAttachment) {
    return {
      overallScore: 0,
      toneScore: 0,
      legalScore: 0,
      summary: `Attached PDF "${pdfAttachment.name}" requires the live Gemini Flash API for native PDF parsing. Add VITE_GEMINI_API_KEY in .env or paste text into the editor to run the local rule engine.`,
      violations: [
        {
          phrase: `[PDF: ${pdfAttachment.name}]`,
          severity: 'MEDIUM',
          category: 'Live API Required',
          reason:
            'Local Rule Engine cannot parse binary PDF documents natively. Connect a valid Gemini API key to audit PDFs directly.'
        }
      ],
      compliantRewrite:
        'Connect your Gemini API key (VITE_GEMINI_API_KEY) to generate a compliant rewrite directly from the uploaded PDF.',
      engine: 'local'
    };
  }

  const violations = [];
  let legalPenalty = 0;
  let tonePenalty = 0;
  let rewritten = copy;

  guidelines.bannedPhrases.forEach((banned) => {
    const clean = banned.trim();
    if (!clean) return;
    const regex = new RegExp(`\\b${escapeRegExp(clean)}\\b`, 'gi');
    const matches = copy.match(regex);
    if (matches?.length) {
      const verbatim = matches[0];
      const replacement = SAFE_REPLACEMENTS[clean.toLowerCase()] || 'compliant alternative';
      violations.push({
        phrase: verbatim,
        severity: 'HIGH',
        category: 'Banned Terminology',
        reason: `"${verbatim}" is prohibited under ${guidelines.presetLabel} policy. Replace with "${replacement}".`
      });
      legalPenalty += 18;
      tonePenalty += 8;
      rewritten = rewritten.replace(regex, replacement);
    }
  });

  const claimRules = [
    {
      regex: /\b(double overnight|triple overnight|never loses|zero side effects|ditch your prescriptions)\b/gi,
      severity: 'HIGH',
      category: 'Hyperbolic Claim',
      reason: 'Absolute outcome or unsubstantiated guarantee creates regulatory exposure.',
      replacement: 'deliver disciplined, measurable support'
    },
    {
      regex: /\b(100% transformed|cuts cloud bills by 90%|crush your competitors|18% APY)\b/gi,
      severity: 'MEDIUM',
      category: 'Substantiation Risk',
      reason: 'Specific performance figures or aggressive claims require documented evidence.',
      replacement: 'meaningful operational improvements'
    }
  ];

  claimRules.forEach((rule) => {
    const matches = copy.match(rule.regex);
    if (matches?.length) {
      const verbatim = matches[0];
      if (!violations.some((v) => v.phrase.toLowerCase() === verbatim.toLowerCase())) {
        violations.push({
          phrase: verbatim,
          severity: rule.severity,
          category: rule.category,
          reason: rule.reason
        });
        legalPenalty += rule.severity === 'HIGH' ? 16 : 10;
        tonePenalty += 6;
        rewritten = rewritten.replace(rule.regex, rule.replacement);
      }
    }
  });

  const capsMatches = copy.match(/\b[A-Z]{4,}\b/g) || [];
  const shouting = [...new Set(capsMatches)].filter((w) => !ALLOWED_ACRONYMS.has(w));
  if (shouting.length > 0) {
    violations.push({
      phrase: shouting[0],
      severity: 'MEDIUM',
      category: 'Tone Mismatch',
      reason: `ALL-CAPS emphasis ("${shouting.slice(0, 3).join('", "')}") conflicts with the "${guidelines.voice}" brand voice.`
    });
    tonePenalty += Math.min(22, shouting.length * 6);
    shouting.forEach((word) => {
      const wordRegex = new RegExp(`\\b${escapeRegExp(word)}\\b`, 'g');
      rewritten = rewritten.replace(wordRegex, word.charAt(0) + word.slice(1).toLowerCase());
    });
  }

  const multiBang = copy.match(/!{2,}/);
  const totalBangs = (copy.match(/!/g) || []).length;
  if (multiBang || totalBangs > 2) {
    violations.push({
      phrase: multiBang ? multiBang[0] : '!',
      severity: 'LOW',
      category: 'Tone & Punctuation',
      reason: `Excessive exclamation marks (${totalBangs}) undermine editorial credibility.`
    });
    tonePenalty += 10;
    rewritten = rewritten.replace(/!{2,}/g, '.').replace(/!/g, '.');
  }

  const missingDisclaimers = [];
  const normalizedCopy = copy.toLowerCase().replace(/\s+/g, ' ');
  guidelines.requiredDisclaimers.forEach((disc, idx) => {
    const cleanDisc = disc.trim();
    if (!cleanDisc) return;
    const snippet = cleanDisc.toLowerCase().replace(/\s+/g, ' ').slice(0, Math.min(40, cleanDisc.length));
    if (!normalizedCopy.includes(snippet)) {
      missingDisclaimers.push(cleanDisc);
      violations.push({
        phrase: `[Missing Disclaimer #${idx + 1}]`,
        severity: 'HIGH',
        category: 'Mandatory Disclosure',
        reason: `Required disclosure is missing: "${cleanDisc}"`
      });
      legalPenalty += 18;
    }
  });

  rewritten = rewritten.replace(/\.\./g, '.').replace(/\s{2,}/g, ' ').trim();
  if (missingDisclaimers.length > 0) {
    rewritten = `${rewritten}\n\n${missingDisclaimers.join('\n')}`;
  }

  const legalScore = Math.max(12, Math.min(100, 100 - legalPenalty));
  const toneScore = Math.max(18, Math.min(100, 100 - tonePenalty));
  const overallScore = Math.round(legalScore * 0.65 + toneScore * 0.35);
  const highCount = violations.filter((v) => v.severity === 'HIGH').length;

  const summary =
    violations.length === 0
      ? `Draft meets all ${guidelines.presetLabel} compliance policies and aligns with the "${guidelines.voice}" voice.`
      : `Identified ${violations.length} compliance ${violations.length === 1 ? 'issue' : 'issues'} (${highCount} high-risk) affecting ${guidelines.presetLabel} policy adherence.`;

  const finalSummary = pdfAttachment
    ? `${summary} (Attached PDF "${pdfAttachment.name}" was skipped in local fallback mode; connect Gemini API for native PDF parsing.)`
    : summary;

  return {
    overallScore,
    toneScore,
    legalScore,
    summary: finalSummary,
    violations,
    compliantRewrite: rewritten,
    engine: 'local'
  };
}

function buildHighlightedSegments(text, violations) {
  if (!text || !violations?.length) {
    return [{ text, violationIndex: null, severity: null }];
  }

  const matches = [];
  violations.forEach((v, idx) => {
    if (!v.phrase || v.phrase.startsWith('[')) return;
    const regex = new RegExp(escapeRegExp(v.phrase), 'gi');
    let m;
    while ((m = regex.exec(text)) !== null) {
      matches.push({
        start: m.index,
        end: m.index + m[0].length,
        violationIndex: idx,
        severity: v.severity
      });
      if (m[0].length === 0) break;
    }
  });

  if (!matches.length) return [{ text, violationIndex: null, severity: null }];
  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const segments = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start < cursor) continue;
    if (m.start > cursor) {
      segments.push({ text: text.slice(cursor, m.start), violationIndex: null, severity: null });
    }
    segments.push({ text: text.slice(m.start, m.end), violationIndex: m.violationIndex, severity: m.severity });
    cursor = m.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), violationIndex: null, severity: null });
  }
  return segments;
}

function getScoreStatus(score, violations = []) {
  const highCount = violations.filter((v) => v.severity === 'HIGH').length;
  if (score >= 82 && highCount === 0) {
    return {
      label: 'Compliant',
      darkBadge: 'bg-[#F3EBD0]/15 text-[#F3EBD0] border-[#F3EBD0]/30',
      lightBadge: 'bg-[#E6EFE9] text-[#2F4A3A] border-[#2F4A3A]/20',
      darkBar: 'bg-[#F3EBD0]'
    };
  }
  if (score >= 55 && highCount <= 1) {
    return {
      label: 'Review needed',
      darkBadge: 'bg-[#E8C170]/15 text-[#F5D793] border-[#E8C170]/35',
      lightBadge: 'bg-[#FBF2DF] text-[#9A5B13] border-[#9A5B13]/25',
      darkBar: 'bg-[#E8C170]'
    };
  }
  return {
    label: 'High risk',
    darkBadge: 'bg-[#E38B7B]/18 text-[#FFD6CE] border-[#E38B7B]/40',
    lightBadge: 'bg-[#F9EAE6] text-[#A63A2B] border-[#A63A2B]/25',
    darkBar: 'bg-[#E38B7B]'
  };
}

export default function App() {
  const [activePresetId, setActivePresetId] = useState('fintech');
  const [brandVoice, setBrandVoice] = useState(BRAND_PRESETS.fintech.voice);
  const [bannedPhrases, setBannedPhrases] = useState(BRAND_PRESETS.fintech.bannedPhrases);
  const [newBannedInput, setNewBannedInput] = useState('');
  const [requiredDisclaimers, setRequiredDisclaimers] = useState(
    BRAND_PRESETS.fintech.requiredDisclaimers
  );
  const [newDisclaimerInput, setNewDisclaimerInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [draftCopy, setDraftCopy] = useState(BRAND_PRESETS.fintech.highRiskDraft);
  const [focusHighlight, setFocusHighlight] = useState(false);
  const [pdfAttachment, setPdfAttachment] = useState(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);

  const [isAuditing, setIsAuditing] = useState(false);
  const [engineMode, setEngineMode] = useState('local');
  const [currentAudit, setCurrentAudit] = useState(null);
  const [selectedViolationIdx, setSelectedViolationIdx] = useState(null);
  const [auditHistory, setAuditHistory] = useState([]);

  const [copiedRewrite, setCopiedRewrite] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const violationRefs = useRef([]);
  const fileInputRef = useRef(null);

  const activePreset = BRAND_PRESETS[activePresetId];

  const { wordCount, charCount } = useMemo(() => {
    const trimmed = draftCopy.trim();
    return {
      wordCount: trimmed ? trimmed.split(/\s+/).length : 0,
      charCount: draftCopy.length
    };
  }, [draftCopy]);

  const triggerToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleSelectPreset = (presetId) => {
    const preset = BRAND_PRESETS[presetId];
    if (!preset) return;
    setActivePresetId(presetId);
    setBrandVoice(preset.voice);
    setBannedPhrases([...preset.bannedPhrases]);
    setRequiredDisclaimers([...preset.requiredDisclaimers]);
    setDraftCopy(preset.highRiskDraft);
    setSelectedViolationIdx(null);
    triggerToast(`Switched to ${preset.label} guidelines`);
  };

  const handleAddBanned = (e) => {
    e.preventDefault();
    const cleaned = newBannedInput.trim();
    if (!cleaned) return;
    if (!bannedPhrases.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
      setBannedPhrases((prev) => [...prev, cleaned]);
    }
    setNewBannedInput('');
  };

  const handleAddDisclaimer = (e) => {
    e.preventDefault();
    const cleaned = newDisclaimerInput.trim();
    if (!cleaned) return;
    if (!requiredDisclaimers.includes(cleaned)) {
      setRequiredDisclaimers((prev) => [...prev, cleaned]);
    }
    setNewDisclaimerInput('');
  };

  const handlePdfFile = useCallback(
    (file) => {
      if (!file) return;
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        triggerToast('Only .pdf files are supported for document auditing.');
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        triggerToast('PDF exceeds the 20 MB size limit.');
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const resultStr = String(reader.result || '');
        const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
        setPdfAttachment({
          name: file.name,
          size: file.size,
          base64
        });
        triggerToast(`Attached ${file.name}`);
      };
      reader.onerror = () => {
        triggerToast('Could not read the selected PDF file.');
      };
      reader.readAsDataURL(file);
    },
    [triggerToast]
  );

  const handleRemovePdf = () => {
    setPdfAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    triggerToast('Removed PDF attachment');
  };

  const handleRunAudit = useCallback(async () => {
    const trimmed = draftCopy.trim();
    if (!trimmed && !pdfAttachment) {
      triggerToast('Enter marketing copy or attach a PDF before running an audit.');
      return;
    }

    setIsAuditing(true);
    setSelectedViolationIdx(null);

    const guidelines = {
      presetId: activePresetId,
      presetLabel: activePreset.label,
      voice: brandVoice.trim() || activePreset.voice,
      bannedPhrases,
      requiredDisclaimers
    };

    let output;
    try {
      output = await runGeminiAudit({ copy: trimmed, guidelines, pdfAttachment });
      setEngineMode('gemini');
    } catch {
      output = runLocalRuleAudit({ copy: trimmed, guidelines, pdfAttachment });
      setEngineMode('local');
    }

    const record = {
      id: `audit-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      fullDate: new Date().toLocaleString(),
      presetLabel: activePreset.shortLabel,
      pdfName: pdfAttachment?.name || null,
      originalCopy: trimmed,
      guidelinesSnapshot: guidelines,
      ...output
    };

    setCurrentAudit(record);
    setAuditHistory((prev) => [record, ...prev].slice(0, 8));
    setIsAuditing(false);
  }, [
    draftCopy,
    pdfAttachment,
    activePresetId,
    activePreset,
    brandVoice,
    bannedPhrases,
    requiredDisclaimers,
    triggerToast
  ]);

  useEffect(() => {
    handleRunAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleHighlightClick = (idx) => {
    setSelectedViolationIdx(idx);
    violationRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleCopyRewrite = async () => {
    if (!currentAudit?.compliantRewrite) return;
    try {
      await navigator.clipboard.writeText(currentAudit.compliantRewrite);
    } catch {
      const el = document.createElement('textarea');
      el.value = currentAudit.compliantRewrite;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedRewrite(true);
    triggerToast('Compliant rewrite copied');
    setTimeout(() => setCopiedRewrite(false), 1800);
  };

  const handleApplyRewrite = () => {
    if (!currentAudit?.compliantRewrite) return;
    setDraftCopy(currentAudit.compliantRewrite);
    setFocusHighlight(false);
    triggerToast('Applied rewrite to editor — run audit to verify');
  };

  const handleExportMarkdown = () => {
    if (!currentAudit) return;
    const violationsMd =
      currentAudit.violations.length === 0
        ? '_No compliance violations detected._'
        : currentAudit.violations
            .map(
              (v, i) =>
                `### ${i + 1}. \`${v.phrase}\` (${v.severity} — ${v.category})\n${v.reason}`
            )
            .join('\n\n');

    const md = `# BrandGuard AI — Compliance Audit Report

- **Date:** ${new Date().toLocaleString()}
- **Industry Profile:** ${currentAudit.guidelinesSnapshot.presetLabel}
- **Engine:** ${currentAudit.engine === 'gemini' ? 'Gemini Flash Live' : 'Local Rule Engine'}

## Scorecard
| Metric | Score |
| :--- | :--- |
| Overall Compliance | ${currentAudit.overallScore} / 100 |
| Tone Alignment | ${currentAudit.toneScore}% |
| Legal & Policy Safety | ${currentAudit.legalScore}% |

> ${currentAudit.summary}

## Original Copy
\`\`\`text
${currentAudit.originalCopy}
\`\`\`

## Flagged Violations (${currentAudit.violations.length})
${violationsMd}

## Compliant Rewrite
\`\`\`text
${currentAudit.compliantRewrite}
\`\`\`
`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `brandguard-report-${currentAudit.presetLabel.toLowerCase().replace(/\s+/g, '-')}-${currentAudit.overallScore}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    triggerToast('Downloaded report (.md)');
  };

  const handleExportPdf = () => {
    if (!currentAudit) return;
    const status = getScoreStatus(currentAudit.overallScore, currentAudit.violations);
    const sourceLabel = currentAudit.pdfName
      ? `PDF: ${currentAudit.pdfName}${currentAudit.originalCopy ? ' + Editor Copy' : ''}`
      : 'Editor Draft Copy';

    const violationsRows =
      currentAudit.violations.length === 0
        ? `<tr><td colspan="4" style="padding:16px;text-align:center;color:#2F4A3A;background:#E6EFE9;">No compliance violations detected. Copy is ready for publication.</td></tr>`
        : currentAudit.violations
            .map((v, i) => {
              const sevColor =
                v.severity === 'HIGH'
                  ? 'background:#F9EAE6;color:#A63A2B;border:1px solid rgba(166,58,43,0.25);'
                  : v.severity === 'MEDIUM'
                  ? 'background:#FBF2DF;color:#9A5B13;border:1px solid rgba(154,91,19,0.25);'
                  : 'background:#EDE3C3;color:#526358;border:1px solid rgba(47,74,58,0.16);';
              return `
                <tr>
                  <td style="padding:12px;border-bottom:1px solid rgba(47,74,58,0.12);font-family:monospace;font-size:12px;">${i + 1}</td>
                  <td style="padding:12px;border-bottom:1px solid rgba(47,74,58,0.12);"><span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:500;${sevColor}">${escapeHtml(formatSeverityLabel(v.severity))}</span></td>
                  <td style="padding:12px;border-bottom:1px solid rgba(47,74,58,0.12);font-family:monospace;font-size:12px;font-weight:500;">${escapeHtml(v.phrase)}<div style="font-family:sans-serif;font-weight:400;font-size:11px;color:#526358;margin-top:4px;">${escapeHtml(v.category)}</div></td>
                  <td style="padding:12px;border-bottom:1px solid rgba(47,74,58,0.12);font-size:12px;color:#1A2820;line-height:1.5;">${escapeHtml(v.reason)}</td>
                </tr>`;
            })
            .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>BrandGuard AI — Compliance Audit Report</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: "Instrument Sans", -apple-system, BlinkMacSystemFont, sans-serif; color: #1A2820; background: #FAF6EA; margin: 0; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2F4A3A; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-family: "Newsreader", Georgia, serif; font-size: 24px; font-weight: 500; color: #2F4A3A; }
    .meta { font-size: 12px; color: #526358; text-align: right; line-height: 1.6; }
    .scores { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
    .score-box { border: 1px solid rgba(47,74,58,0.16); border-radius: 12px; padding: 16px; background: #2F4A3A; color: #F3EBD0; }
    .score-label { font-size: 12px; opacity: 0.78; }
    .score-val { font-size: 28px; font-weight: 400; font-family: "Newsreader", Georgia, serif; margin-top: 4px; }
    .summary { background: #F3EBD0; border-left: 3px solid #2F4A3A; padding: 12px 16px; font-size: 13px; color: #1A2820; line-height: 1.6; margin-bottom: 24px; }
    h2 { font-family: "Newsreader", Georgia, serif; font-size: 18px; font-weight: 500; color: #2F4A3A; margin: 24px 0 12px; }
    table { width: 100%; border-collapse: collapse; border: 1px solid rgba(47,74,58,0.16); border-radius: 8px; overflow: hidden; background: #FFFFFF; }
    th { text-align: left; background: #F3EBD0; padding: 12px; font-size: 12px; font-weight: 500; color: #2F4A3A; border-bottom: 1px solid rgba(47,74,58,0.16); }
    .rewrite { background: #F3EBD0; border: 1px solid rgba(47,74,58,0.16); border-radius: 8px; padding: 16px; font-size: 13px; line-height: 1.65; white-space: pre-wrap; color: #1A2820; }
    @media print { body { padding: 16px; } .score-box, .summary, .rewrite, th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">BrandGuard AI</div>
      <div style="font-size:12px;color:#526358;margin-top:4px;">Compliance Audit Report &middot; <strong>${escapeHtml(status.label)}</strong></div>
    </div>
    <div class="meta">
      <div><strong>Profile:</strong> ${escapeHtml(currentAudit.guidelinesSnapshot.presetLabel)}</div>
      <div><strong>Source:</strong> ${escapeHtml(sourceLabel)}</div>
      <div><strong>Audited:</strong> ${escapeHtml(currentAudit.fullDate || currentAudit.timestamp)}</div>
      <div><strong>Engine:</strong> ${currentAudit.engine === 'gemini' ? 'Gemini Flash Live' : 'Local Rule Engine'}</div>
    </div>
  </div>

  <div class="scores">
    <div class="score-box"><div class="score-label">Overall compliance</div><div class="score-val">${currentAudit.overallScore} / 100</div></div>
    <div class="score-box"><div class="score-label">Tone alignment</div><div class="score-val">${currentAudit.toneScore}%</div></div>
    <div class="score-box"><div class="score-label">Legal safety</div><div class="score-val">${currentAudit.legalScore}%</div></div>
  </div>

  <div class="summary">${escapeHtml(currentAudit.summary)}</div>

  <h2>Flagged violations (${currentAudit.violations.length})</h2>
  <table>
    <thead>
      <tr>
        <th style="width:40px;">#</th>
        <th style="width:96px;">Severity</th>
        <th style="width:220px;">Phrase &amp; category</th>
        <th>Compliance guidance</th>
      </tr>
    </thead>
    <tbody>${violationsRows}</tbody>
  </table>

  <h2>Compliant rewrite</h2>
  <div class="rewrite">${escapeHtml(currentAudit.compliantRewrite)}</div>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=920,height=800');
    if (!printWindow) {
      triggerToast('Pop-up blocked. Allow pop-ups to print or save as PDF.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const highlightedSegments = useMemo(() => {
    if (!currentAudit) return [];
    return buildHighlightedSegments(currentAudit.originalCopy, currentAudit.violations);
  }, [currentAudit]);

  const scoreStatus = currentAudit
    ? getScoreStatus(currentAudit.overallScore, currentAudit.violations)
    : null;

  const getSeverityBadge = (severity) => {
    if (severity === 'HIGH') return 'bg-[#F9EAE6] text-[#A63A2B] border-[#A63A2B]/25';
    if (severity === 'MEDIUM') return 'bg-[#FBF2DF] text-[#9A5B13] border-[#9A5B13]/25';
    return 'bg-[#EDE3C3] text-[#526358] border-[rgba(47,74,58,0.16)]';
  };

  return (
    <div className="min-h-screen bg-[#F3EBD0] text-[#1A2820] font-sans flex flex-col">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-lg bg-[#2F4A3A] text-[#F3EBD0] text-xs font-medium border border-[#F3EBD0]/15">
          <CheckCircle2 className="w-4 h-4 text-[#F3EBD0] shrink-0" strokeWidth={1.75} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#FAF6EA]/95 backdrop-blur-xs border-b border-[rgba(47,74,58,0.14)]">
        <div className="max-w-[1520px] mx-auto px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-4">
          {/* Left: Sidebar Toggle & Editorial Wordmark */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className="p-2 rounded-lg border border-[rgba(47,74,58,0.16)] text-[#2F4A3A] hover:bg-[#F3EBD0] ui-transition cursor-pointer"
              title="Toggle Policy Inspector"
              aria-label="Toggle Policy Inspector"
            >
              <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-[#2F4A3A] flex items-center justify-center text-[#F3EBD0]">
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <span className="font-serif font-medium tracking-tight text-[#1A2820] text-xl leading-none">
                BrandGuard <span className="italic text-[#2F4A3A]">AI</span>
              </span>
            </div>
          </div>

          {/* Center: Industry Preset Switcher */}
          <nav
            aria-label="Industry compliance presets"
            className="flex items-center bg-[#F3EBD0] p-1 rounded-lg border border-[rgba(47,74,58,0.14)] gap-1"
          >
            {Object.values(BRAND_PRESETS).map((preset) => {
              const isActive = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`px-3 py-1.5 rounded text-xs font-medium ui-transition cursor-pointer ${
                    isActive
                      ? 'bg-[#2F4A3A] text-[#F3EBD0]'
                      : 'text-[#526358] hover:text-[#1A2820]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Engine Status & Export */}
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium border ${
                engineMode === 'gemini'
                  ? 'bg-[#E6EFE9] text-[#2F4A3A] border-[#2F4A3A]/25'
                  : 'bg-[#F3EBD0] text-[#526358] border-[rgba(47,74,58,0.16)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-xs ${
                  engineMode === 'gemini' ? 'bg-[#2F4A3A]' : 'bg-[#7A8A7F]'
                }`}
              />
              {engineMode === 'gemini' ? 'Gemini Flash Live' : 'Local Rule Engine'}
            </span>

            <button
              onClick={handleExportMarkdown}
              disabled={!currentAudit}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#FAF6EA] hover:bg-[#F3EBD0] disabled:opacity-40 border border-[rgba(47,74,58,0.2)] text-[#1A2820] ui-transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#2F4A3A]" strokeWidth={1.75} />
              <span>Export .md</span>
            </button>
          </div>
        </div>
      </header>

      {/* 3-Pane Editorial Workbench */}
      <main className="flex-1 max-w-[1520px] w-full mx-auto px-4 sm:px-6 py-6">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Rail: Quiet Policy Inspector */}
          {isSidebarOpen && (
            <aside className="w-full lg:w-[272px] shrink-0 bg-[#FAF6EA]/85 border border-[rgba(47,74,58,0.14)] rounded-xl p-4 space-y-6">
              <div className="pb-3 border-b border-[rgba(47,74,58,0.12)]">
                <h2 className="font-serif text-lg font-medium text-[#1A2820]">
                  Policy inspector
                </h2>
                <p className="text-xs text-[#526358] mt-1">{activePreset.framework}</p>
              </div>

              {/* Target Brand Voice */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#2F4A3A]">
                  Target brand voice
                </label>
                <select
                  value={VOICE_OPTIONS.includes(brandVoice) ? brandVoice : '__custom'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom') setBrandVoice(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#F3EBD0]/70 border border-[rgba(47,74,58,0.16)] text-xs text-[#1A2820] focus:outline-none focus:border-[#2F4A3A] ui-transition"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                  {!VOICE_OPTIONS.includes(brandVoice) && (
                    <option value="__custom">Custom Voice</option>
                  )}
                </select>
                <input
                  type="text"
                  value={brandVoice}
                  onChange={(e) => setBrandVoice(e.target.value)}
                  placeholder="Custom brand voice..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF6EA] border border-[rgba(47,74,58,0.16)] text-xs text-[#1A2820] placeholder:text-[#7A8A7F] focus:outline-none focus:border-[#2F4A3A] ui-transition"
                />
              </div>

              {/* Banned Phrases */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#2F4A3A]">Banned phrases</label>
                  <span className="text-xs font-mono tabular-nums text-[#526358]">
                    {bannedPhrases.length}
                  </span>
                </div>
                <form onSubmit={handleAddBanned} className="flex gap-2">
                  <input
                    type="text"
                    value={newBannedInput}
                    onChange={(e) => setNewBannedInput(e.target.value)}
                    placeholder="Add phrase + Enter"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#FAF6EA] border border-[rgba(47,74,58,0.16)] text-xs text-[#1A2820] placeholder:text-[#7A8A7F] focus:outline-none focus:border-[#2F4A3A] ui-transition"
                  />
                  <button
                    type="submit"
                    className="px-2 py-2 rounded-lg bg-[#F3EBD0] hover:bg-[#E7DCBA] border border-[rgba(47,74,58,0.16)] text-[#2F4A3A] ui-transition cursor-pointer"
                    title="Add banned phrase"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </form>
                <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pt-1">
                  {bannedPhrases.map((phrase) => (
                    <span
                      key={phrase}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F9EAE6] border border-[#A63A2B]/25 text-[#A63A2B] text-xs"
                    >
                      <span>{phrase}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setBannedPhrases((prev) => prev.filter((p) => p !== phrase))
                        }
                        className="hover:opacity-70 cursor-pointer"
                        title={`Remove "${phrase}"`}
                      >
                        <X className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    </span>
                  ))}
                  {bannedPhrases.length === 0 && (
                    <span className="text-xs text-[#526358]">No banned phrases.</span>
                  )}
                </div>
              </div>

              {/* Required Disclaimers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#2F4A3A]">
                    Required disclaimers
                  </label>
                  <span className="text-xs font-mono tabular-nums text-[#526358]">
                    {requiredDisclaimers.length}
                  </span>
                </div>
                <form onSubmit={handleAddDisclaimer} className="flex gap-2">
                  <input
                    type="text"
                    value={newDisclaimerInput}
                    onChange={(e) => setNewDisclaimerInput(e.target.value)}
                    placeholder="Add disclosure..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#FAF6EA] border border-[rgba(47,74,58,0.16)] text-xs text-[#1A2820] placeholder:text-[#7A8A7F] focus:outline-none focus:border-[#2F4A3A] ui-transition"
                  />
                  <button
                    type="submit"
                    className="px-2 py-2 rounded-lg bg-[#F3EBD0] hover:bg-[#E7DCBA] border border-[rgba(47,74,58,0.16)] text-[#2F4A3A] ui-transition cursor-pointer"
                    title="Add disclaimer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </form>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {requiredDisclaimers.map((disc, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-[#F3EBD0]/70 border border-[rgba(47,74,58,0.12)] text-xs text-[#3C4F43] leading-relaxed"
                    >
                      <span>{disc}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRequiredDisclaimers((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#7A8A7F] hover:text-[#A63A2B] shrink-0 mt-0.5 cursor-pointer"
                        title="Remove disclaimer"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                  {requiredDisclaimers.length === 0 && (
                    <span className="text-xs text-[#526358]">No mandatory disclaimers.</span>
                  )}
                </div>
              </div>
            </aside>
          )}

          {/* Center Studio + Right Audit Report */}
          <div className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">
            {/* Center: Document Studio & Editorial Redline */}
            <section className="lg:col-span-7 flex flex-col gap-6">
              {!focusHighlight && (
                <div className="bg-[#FAF6EA] border border-[rgba(47,74,58,0.14)] rounded-xl overflow-hidden">
                  {/* Studio Header */}
                  <div className="px-6 py-4 border-b border-[rgba(47,74,58,0.12)] flex flex-wrap items-center justify-between gap-3">
                    <h1 className="font-serif text-xl font-medium text-[#1A2820]">
                      Document studio
                    </h1>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          setDraftCopy(activePreset.highRiskDraft);
                          triggerToast(`Loaded high-risk ${activePreset.shortLabel} draft`);
                        }}
                        className="px-3 py-1 rounded-lg text-xs font-medium text-[#526358] hover:text-[#A63A2B] hover:bg-[#F9EAE6] border border-[rgba(47,74,58,0.14)] ui-transition cursor-pointer"
                      >
                        High-risk sample
                      </button>
                      <button
                        onClick={() => {
                          setDraftCopy(activePreset.cleanDraft);
                          triggerToast(`Loaded compliant ${activePreset.shortLabel} draft`);
                        }}
                        className="px-3 py-1 rounded-lg text-xs font-medium text-[#526358] hover:text-[#2F4A3A] hover:bg-[#E6EFE9] border border-[rgba(47,74,58,0.14)] ui-transition cursor-pointer"
                      >
                        Compliant sample
                      </button>
                      <button
                        onClick={() => setDraftCopy('')}
                        className="px-3 py-1 rounded-lg text-xs font-medium text-[#526358] hover:text-[#1A2820] hover:bg-[#F3EBD0] ui-transition cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Editor Body */}
                  <div className="p-6 space-y-4">
                    <textarea
                      value={draftCopy}
                      onChange={(e) => setDraftCopy(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          handleRunAudit();
                        }
                      }}
                      rows={8}
                      placeholder="Paste or draft marketing copy to audit against active brand guidelines..."
                      className="w-full p-4 rounded-lg bg-[#F3EBD0]/65 border border-[rgba(47,74,58,0.16)] focus:bg-[#FFFDF7] focus:border-[#2F4A3A] focus:outline-none text-[15px] leading-relaxed text-[#1A2820] placeholder:text-[#7A8A7F] resize-y ui-transition"
                    />

                    {/* PDF Upload / Attached File */}
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={(e) => handlePdfFile(e.target.files?.[0])}
                        className="hidden"
                      />

                      {pdfAttachment ? (
                        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#E6EFE9] border border-[#2F4A3A]/25">
                          <div className="flex items-center gap-3 min-w-0">
                            <Paperclip className="w-4 h-4 text-[#2F4A3A] shrink-0" strokeWidth={1.75} />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#1A2820] truncate">
                                {pdfAttachment.name}
                              </p>
                              <p className="text-xs font-mono text-[#526358]">
                                PDF &middot; {formatFileSize(pdfAttachment.size)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleRemovePdf}
                            className="p-2 rounded-lg text-[#526358] hover:text-[#A63A2B] hover:bg-[#FAF6EA] ui-transition cursor-pointer shrink-0"
                            title="Remove attached PDF"
                          >
                            <X className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      ) : (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingPdf(true);
                          }}
                          onDragLeave={() => setIsDraggingPdf(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingPdf(false);
                            handlePdfFile(e.dataTransfer.files?.[0]);
                          }}
                          onClick={() => fileInputRef.current?.click()}
                          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border border-dashed cursor-pointer ui-transition ${
                            isDraggingPdf
                              ? 'bg-[#E6EFE9] border-[#2F4A3A]'
                              : 'bg-[#F3EBD0]/45 border-[rgba(47,74,58,0.24)] hover:border-[#2F4A3A]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Upload className="w-4 h-4 text-[#2F4A3A] shrink-0" strokeWidth={1.75} />
                            <div>
                              <p className="text-xs font-medium text-[#1A2820]">
                                Attach a PDF to audit
                              </p>
                              <p className="text-xs text-[#526358]">
                                Drag and drop or browse (.pdf up to 20 MB)
                              </p>
                            </div>
                          </div>
                          <span className="px-3 py-1 rounded-lg text-xs font-medium bg-[#FAF6EA] border border-[rgba(47,74,58,0.2)] text-[#1A2820]">
                            Browse PDF
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Footer: Word Count & Single Primary Forest CTA (44px tall) */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#526358]">
                        <span>{wordCount} words</span>
                        <span className="text-[rgba(47,74,58,0.3)]">/</span>
                        <span>{charCount} chars</span>
                      </div>

                      <button
                        onClick={handleRunAudit}
                        disabled={isAuditing || (!draftCopy.trim() && !pdfAttachment)}
                        className="h-11 inline-flex items-center gap-2 px-6 rounded-lg text-sm font-medium bg-[#2F4A3A] hover:bg-[#243A2D] disabled:opacity-45 text-[#F3EBD0] ui-transition cursor-pointer"
                      >
                        {isAuditing ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                            <span>Auditing copy...</span>
                          </>
                        ) : (
                          <span>Run compliance audit</span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Editorial Redline Proof */}
              {currentAudit && (
                <div className="bg-[#FAF6EA] border border-[rgba(47,74,58,0.16)] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[rgba(47,74,58,0.12)] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-lg font-medium text-[#1A2820]">
                        Redline proof
                      </h2>
                      <p className="text-xs text-[#526358]">
                        Select any underlined phrase to inspect its rule
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs text-[#526358]">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2 h-2 rounded-xs bg-[#A63A2B]" />
                        High risk
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2 h-2 rounded-xs bg-[#9A5B13]" />
                        Warning
                      </span>
                      <button
                        onClick={() => setFocusHighlight((prev) => !prev)}
                        className="text-xs font-medium text-[#2F4A3A] hover:underline cursor-pointer"
                      >
                        {focusHighlight ? 'Show editor' : 'Focus view'}
                      </button>
                    </div>
                  </div>

                  <div className="p-6 text-[16px] leading-8 text-[#1A2820] whitespace-pre-wrap break-words bg-[#FFFDF7]">
                    {highlightedSegments.map((seg, idx) => {
                      if (seg.violationIndex === null) {
                        return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                      }
                      const isSelected = selectedViolationIdx === seg.violationIndex;
                      const styleClass =
                        seg.severity === 'HIGH'
                          ? 'bg-[#F9EAE6] text-[#A63A2B] border-b-2 border-[#A63A2B] hover:bg-[#F3D9D2]'
                          : 'bg-[#FBF2DF] text-[#9A5B13] border-b-2 border-[#9A5B13] hover:bg-[#F5E4BE]';

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleHighlightClick(seg.violationIndex)}
                          className={`inline px-1 py-0.5 rounded-xs font-medium cursor-pointer ui-transition ${styleClass} ${
                            isSelected ? 'ring-2 ring-[#2F4A3A] ring-offset-1 ring-offset-[#FFFDF7]' : ''
                          }`}
                          title="Click to inspect violation"
                        >
                          {seg.text}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Right: Forest Monolith Scorecard & Remediation */}
            <section className="lg:col-span-5 flex flex-col gap-6">
              {/* Focal Moment: Deep Forest Scorecard */}
              <div className="bg-[#2F4A3A] text-[#F3EBD0] rounded-xl p-6 space-y-6 border border-[#243A2D]">
                {!currentAudit ? (
                  <p className="text-sm text-[#F3EBD0]/75 py-6">
                    Run a compliance audit to view scoring and remediation.
                  </p>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <span className="text-xs text-[#F3EBD0]/70">
                          Compliance score
                        </span>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="font-serif text-6xl font-normal tracking-tight text-[#F3EBD0] tabular-nums leading-none">
                            {currentAudit.overallScore}
                          </span>
                          <span className="text-sm text-[#F3EBD0]/60 font-mono">/ 100</span>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded text-xs font-medium border ${scoreStatus.darkBadge}`}
                      >
                        {scoreStatus.label === 'Compliant' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                        )}
                        {scoreStatus.label}
                      </span>
                    </div>

                    <p className="text-sm text-[#F3EBD0]/85 leading-relaxed">
                      {currentAudit.summary}
                    </p>

                    {/* Cream-on-Forest Score Bars */}
                    <div className="space-y-3 pt-4 border-t border-[#F3EBD0]/15">
                      {[
                        {
                          label: 'Overall score',
                          value: currentAudit.overallScore,
                          barClass: scoreStatus.darkBar
                        },
                        {
                          label: 'Tone alignment',
                          value: currentAudit.toneScore,
                          barClass: 'bg-[#F3EBD0]/90'
                        },
                        {
                          label: 'Legal safety',
                          value: currentAudit.legalScore,
                          barClass:
                            currentAudit.legalScore >= 80
                              ? 'bg-[#F3EBD0]'
                              : currentAudit.legalScore >= 55
                              ? 'bg-[#E8C170]'
                              : 'bg-[#E38B7B]'
                        }
                      ].map((metric) => (
                        <div key={metric.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#F3EBD0]/85">{metric.label}</span>
                            <span className="font-mono tabular-nums text-[#F3EBD0]/70">
                              {metric.value}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-xs bg-[#F3EBD0]/15 overflow-hidden">
                            <div
                              className={`h-full rounded-xs ui-enter ${metric.barClass}`}
                              style={{ width: `${metric.value}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Export Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[#F3EBD0]/15">
                      <button
                        onClick={handleExportPdf}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#F3EBD0] hover:bg-[#FAF6EA] text-[#1A2820] ui-transition cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#2F4A3A]" strokeWidth={1.75} />
                        <span>Print / PDF report</span>
                      </button>
                      <button
                        onClick={handleExportMarkdown}
                        className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-transparent hover:bg-[#F3EBD0]/10 border border-[#F3EBD0]/25 text-[#F3EBD0] ui-transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>.md</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Violations List */}
              {currentAudit && (
                <div className="bg-[#FAF6EA] border border-[rgba(47,74,58,0.14)] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-medium text-[#1A2820]">
                      Violations &amp; guidance
                    </h2>
                    <span className="text-xs font-mono tabular-nums text-[#526358]">
                      {currentAudit.violations.length} found
                    </span>
                  </div>

                  {currentAudit.violations.length === 0 ? (
                    <div className="p-4 rounded-lg bg-[#E6EFE9] border border-[#2F4A3A]/20 text-[#2F4A3A] text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>No violations detected. Copy is ready for publication.</span>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {currentAudit.violations.map((v, idx) => {
                        const isSelected = selectedViolationIdx === idx;
                        return (
                          <div
                            key={`${v.phrase}-${idx}`}
                            ref={(el) => (violationRefs.current[idx] = el)}
                            onClick={() => setSelectedViolationIdx(idx)}
                            className={`p-3 rounded-lg border ui-transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#F3EBD0] border-[#2F4A3A]'
                                : 'bg-[#FFFDF7] border-[rgba(47,74,58,0.12)] hover:border-[rgba(47,74,58,0.3)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`px-2 py-0.5 rounded text-xs font-medium border ${getSeverityBadge(
                                    v.severity
                                  )}`}
                                >
                                  {formatSeverityLabel(v.severity)}
                                </span>
                                <code className="text-xs font-mono font-medium text-[#1A2820] truncate">
                                  {v.phrase}
                                </code>
                              </div>
                              <span className="text-xs text-[#526358] shrink-0">
                                {v.category}
                              </span>
                            </div>
                            <p className="text-xs text-[#3C4F43] leading-relaxed">{v.reason}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Compliant Rewrite */}
              {currentAudit && (
                <div className="bg-[#FAF6EA] border border-[rgba(47,74,58,0.14)] rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-serif text-lg font-medium text-[#1A2820]">
                      Compliant rewrite
                    </h2>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopyRewrite}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-[#FFFDF7] hover:bg-[#F3EBD0] border border-[rgba(47,74,58,0.16)] text-[#1A2820] ui-transition cursor-pointer"
                      >
                        {copiedRewrite ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#2F4A3A]" strokeWidth={1.75} />
                            <span className="text-[#2F4A3A]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#526358]" strokeWidth={1.75} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={handleApplyRewrite}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-[#2F4A3A] hover:bg-[#243A2D] text-[#F3EBD0] ui-transition cursor-pointer"
                      >
                        <span>Apply to editor</span>
                        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-[#F3EBD0]/65 border border-[rgba(47,74,58,0.12)] text-xs leading-relaxed text-[#1A2820] whitespace-pre-wrap">
                    {currentAudit.compliantRewrite}
                  </div>
                </div>
              )}

              {/* Audit History */}
              {auditHistory.length > 0 && (
                <div className="bg-[#FAF6EA] border border-[rgba(47,74,58,0.14)] rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between px-2">
                    <h2 className="font-serif text-base font-medium text-[#1A2820]">
                      Audit history
                    </h2>
                    <span className="text-xs text-[#526358]">Click to compare</span>
                  </div>

                  <div className="divide-y divide-[rgba(47,74,58,0.1)] max-h-44 overflow-y-auto">
                    {auditHistory.map((run) => {
                      const isCurrent = currentAudit?.id === run.id;
                      const st = getScoreStatus(run.overallScore, run.violations);
                      return (
                        <button
                          key={run.id}
                          onClick={() => {
                            setCurrentAudit(run);
                            setSelectedViolationIdx(null);
                          }}
                          className={`w-full py-2 px-2 flex items-center justify-between gap-2 text-left rounded-lg ui-transition cursor-pointer ${
                            isCurrent ? 'bg-[#F3EBD0]' : 'hover:bg-[#F3EBD0]/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-mono tabular-nums font-medium border ${st.lightBadge}`}
                            >
                              {run.overallScore}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#1A2820] truncate">
                                {run.presetLabel}
                              </div>
                              <div className="text-xs text-[#526358] font-mono">
                                {run.timestamp} &middot; {run.violations.length} flags
                              </div>
                            </div>
                          </div>
                          {isCurrent && (
                            <span className="text-xs font-medium text-[#2F4A3A]">Active</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}