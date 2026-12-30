import type { ImpactLevel, ProductLifecycle, ReleaseItem } from '../types';

export const PRODUCT_LIFECYCLES: ProductLifecycle[] = [
  'Development',
  'Validation',
  'Production',
  'Post-Market',
  'Deprecated',
];

export interface RegulatoryLibraryEntry {
  id: string;
  code: string;
  title: string;
  authority: string;
  country: string;
  topic: string;
  lifecycle: ProductLifecycle;
  impact: ImpactLevel;
  effectiveRef: string;
  summary: string;
  keyRequirements: string[];
  sourceRef: string;
}

export function resolveCountry(release: ReleaseItem): string {
  if (release.country?.trim()) return release.country.trim();
  const hay = `${release.authority} ${release.sourceRef}`.toLowerCase();
  if (hay.includes('fda') || hay.includes('21 cfr') || hay.includes('hipaa')) return 'United States';
  if (hay.includes('cdsco')) return 'India';
  if (hay.includes('mhra')) return 'United Kingdom';
  if (hay.includes('ema') || hay.includes('eu') || hay.includes('gdpr')) return 'European Union';
  if (hay.includes('iso') || hay.includes('ich')) return 'Global';
  return 'Global';
}

export function resolveTopic(release: ReleaseItem): string {
  if (release.topic?.trim()) return release.topic.trim();
  if (release.channel === 'Security Bulletin') return 'Cybersecurity';
  if (release.channel === 'SOP Update') return 'Quality & SOP';
  if (release.channel === 'Android App Release') return 'Software Release';
  const hay = `${release.title} ${release.summary}`.toLowerCase();
  if (hay.includes('audit') || hay.includes('electronic record') || hay.includes('21 cfr')) {
    return 'Data Integrity & Audit';
  }
  if (hay.includes('risk')) return 'Risk Management';
  return 'Compliance & Governance';
}

export function resolveLifecycle(release: ReleaseItem): ProductLifecycle {
  if (release.lifecycle) return release.lifecycle;
  switch (release.status) {
    case 'Archived':
      return 'Deprecated';
    case 'Assessed':
      return 'Production';
    case 'In Review':
      return 'Validation';
    case 'New':
    default:
      return 'Development';
  }
}

/**
 * Bundled reference library available 100% offline with zero network calls or extra storage cost.
 */
export const OFFLINE_REGULATORY_LIBRARY: RegulatoryLibraryEntry[] = [
  {
    id: 'LIB-FDA-21CFR11',
    code: '21 CFR Part 11',
    title: 'Electronic Records; Electronic Signatures',
    authority: 'FDA',
    country: 'United States',
    topic: 'Data Integrity & Audit',
    lifecycle: 'Validation',
    impact: 'Critical',
    effectiveRef: 'Active (updated guidance 2026)',
    summary:
      'Establishes criteria under which electronic records and electronic signatures are considered trustworthy, reliable, and equivalent to paper records.',
    keyRequirements: [
      'Computer-generated, time-stamped audit trails recording create/modify/delete actions',
      'Unique user identity and controlled password/MFA lifecycle management',
      'Validation of systems to ensure accuracy, reliability, and consistent intended performance',
      'Ability to generate accurate, complete human-readable and electronic copies for inspection',
    ],
    sourceRef: 'FDA 21 CFR Part 11',
  },
  {
    id: 'LIB-EU-ANNEX11',
    code: 'EU GMP Annex 11',
    title: 'Computerised Systems',
    authority: 'EMA',
    country: 'European Union',
    topic: 'Data Integrity & Audit',
    lifecycle: 'Validation',
    impact: 'Critical',
    effectiveRef: 'Active (EU GMP Vol. 4)',
    summary:
      'Applies to all forms of computerised systems used as part of GMP-regulated activities, emphasizing risk management and periodic evaluation.',
    keyRequirements: [
      'Formal risk management applied throughout the computerised system lifecycle',
      'Change and configuration management procedures with documented impact assessment',
      'Regular backup verification and restoration testing with secure off-site storage',
      'Incident management including root-cause analysis and CAPA linkage',
    ],
    sourceRef: 'EU GMP Volume 4 · Annex 11',
  },
  {
    id: 'LIB-ICH-Q10',
    code: 'ICH Q10',
    title: 'Pharmaceutical Quality System',
    authority: 'ICH / EMA',
    country: 'Global',
    topic: 'Quality & SOP',
    lifecycle: 'Post-Market',
    impact: 'Medium',
    effectiveRef: 'Active (Rev 2026 alignment)',
    summary:
      'Provides a comprehensive model for an effective pharmaceutical quality system across the entire product lifecycle, anchored by change management.',
    keyRequirements: [
      'Structured change management with proportional risk-based evaluation',
      'Process performance and product quality monitoring systems',
      'CAPA escalation tied to management review cadence',
      'Clear knowledge management linking regulatory updates to operational SOPs',
    ],
    sourceRef: 'ICH Q10 Harmonised Tripartite Guideline',
  },
  {
    id: 'LIB-ICH-Q9R1',
    code: 'ICH Q9(R1)',
    title: 'Quality Risk Management',
    authority: 'ICH',
    country: 'Global',
    topic: 'Risk Management',
    lifecycle: 'Development',
    impact: 'High',
    effectiveRef: 'Active (R1 revision)',
    summary:
      'Refines principles for objective risk scoring (severity, probability, detectability), formality proportionality, and risk review subjectivity reduction.',
    keyRequirements: [
      'Consistent scoring criteria separating severity, likelihood, and detectability',
      'Documented rationale reducing subjectivity during risk assessments',
      'Periodic risk review triggered by new regulatory or product evidence',
      'Proportional rigor matching risk level (higher formality for critical impacts)',
    ],
    sourceRef: 'ICH Q9(R1)',
  },
  {
    id: 'LIB-ISO-27001',
    code: 'ISO/IEC 27001:2022',
    title: 'Information Security Management Systems (Annex A)',
    authority: 'ISO',
    country: 'Global',
    topic: 'Cybersecurity',
    lifecycle: 'Production',
    impact: 'High',
    effectiveRef: 'Active (2022 ed. · 2024 Amd. 1)',
    summary:
      'Specifies controls for protecting confidentiality, integrity, and availability of sensitive compliance records, mobile clients, and export logs.',
    keyRequirements: [
      'Tamper-evident logging and synchronized event clocks (Annex A.8.15 / A.8.17)',
      'Cryptographic key lifecycle and TLS certificate pinning hygiene (A.8.24)',
      'Secure software development and change-control testing gates (A.8.25 / A.8.32)',
      'Access control reviews and least-privilege role enforcement (A.5.15 / A.5.18)',
    ],
    sourceRef: 'ISO/IEC 27001:2022',
  },
  {
    id: 'LIB-ISO-13485',
    code: 'ISO 13485:2016',
    title: 'Medical Devices — Quality Management Systems',
    authority: 'ISO',
    country: 'Global',
    topic: 'Compliance & Governance',
    lifecycle: 'Post-Market',
    impact: 'High',
    effectiveRef: 'Active',
    summary:
      'Defines QMS obligations across design, production, software validation, traceability, and post-market regulatory reporting.',
    keyRequirements: [
      'Software validation proportional to the risk associated with its use (§4.1.6)',
      'Controlled document approval, revision history, and obsolete archiving (§4.2.4)',
      'Design and development change impact verification before release (§7.3.9)',
      'Retention of quality records with legibility and recoverability (§4.2.5)',
    ],
    sourceRef: 'ISO 13485:2016',
  },
  {
    id: 'LIB-EU-GDPR32',
    code: 'GDPR Art. 32',
    title: 'Security of Processing',
    authority: 'EU EDPB',
    country: 'European Union',
    topic: 'Cybersecurity',
    lifecycle: 'Production',
    impact: 'High',
    effectiveRef: 'Active',
    summary:
      'Mandates appropriate technical and organizational measures to ensure ongoing confidentiality, integrity, availability, and resilience of personal data.',
    keyRequirements: [
      'Encryption and pseudonymization of sensitive data at rest and in transit',
      'Ability to restore availability and access in a timely manner after incidents',
      'Regular testing and evaluation of security measure effectiveness',
      'Safe CSV/JSON export controls preventing accidental data leakage',
    ],
    sourceRef: 'Regulation (EU) 2016/679 · Art. 32',
  },
  {
    id: 'LIB-CDSCO-MDR',
    code: 'CDSCO MDR 2017',
    title: 'Medical Devices Rules — Post-Market & Change Control',
    authority: 'CDSCO',
    country: 'India',
    topic: 'Compliance & Governance',
    lifecycle: 'Post-Market',
    impact: 'High',
    effectiveRef: 'Active (amended)',
    summary:
      'Governs licensing, quality management alignment, adverse event reporting, and material software/device change notifications in India.',
    keyRequirements: [
      'Prior notification/approval for major changes impacting safety or performance',
      'Documented QMS conformance aligned with Fifth Schedule requirements',
      'Retained traceability records covering batches, software versions, and complaints',
      'Defined timelines for corrective actions and regulatory communication',
    ],
    sourceRef: 'CDSCO Medical Devices Rules, 2017',
  },
];
