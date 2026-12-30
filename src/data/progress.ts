/* Where each long-running project stands, step by step. One source for the
   progress strip on each case study, the "Building now" panel on the home
   page and the summary at the top of /work/.
   When a step is finished, change its state here and every page follows.
   Steps are things built and proved, never gaps: a public page never names
   an open weakness. The Azure track is read from src/data/azure-labs.ts. */
import { AZURE_LABS, labNo } from './azure-labs';

export type StepState = 'built' | 'running' | 'planned';
export interface Step { title: string; state: StepState; href?: string }
export interface Track {
  /** the work collection id */
  work: string;
  /** a short name for tight spaces */
  short: string;
  /** what one step is called, singular and plural */
  unit: [string, string];
  /** what "built" means for this project, for the key */
  builtLabel: string;
  /** the word for a finished step in labels, default "built" */
  doneWord?: string;
  steps: Step[];
}

const HL = '/work/enterprise-security-homelab';
const GH = 'https://github.com/noble-antwi';

export const TRACKS: Track[] = [
  {
    work: 'azure-labs',
    short: 'Azure Labs',
    unit: ['lab', 'labs'],
    builtLabel: 'Built twice',
    steps: AZURE_LABS.map((l) => ({ title: `Lab ${labNo(l.n)}: ${l.title}`, state: l.state, href: l.state === 'built' ? `/work/azure-labs/${l.folder}/` : undefined })),
  },
  {
    work: 'enterprise-security-homelab',
    short: 'Security Homelab',
    unit: ['milestone', 'milestones'],
    builtLabel: 'Built and tested',
    steps: [
      { title: 'Six VLANs behind one default-deny firewall', state: 'built', href: `${HL}/default-deny-segmentation/` },
      { title: 'Remote access over Tailscale, no open ports', state: 'built', href: `${HL}/remote-access/` },
      { title: 'Proxmox hypervisor and nightly backups', state: 'built', href: `${HL}/backups/` },
      { title: 'The forest rebuilt as corp.biirabank.com', state: 'built', href: `${HL}/forest-rebuild/` },
      { title: 'SIEM01: Wazuh on its own hardware', state: 'built', href: `${HL}/siem01/` },
      { title: 'KALI01: an attack host, walled in', state: 'built', href: `${HL}/kali01-attack-host/` },
      { title: 'SCAN01: credentialed scanning with a least-privilege identity', state: 'built', href: `${HL}/scan01-scanner/` },
      { title: 'A finding found, fixed and proved closed', state: 'built', href: `${HL}/find-fix-prove/` },
      { title: 'biirabank.com: the public tier, F to A+', state: 'built', href: `${HL}/public-tier/` },
      { title: 'CA01: the bank\'s own certificate authority, and LDAPS', state: 'built', href: `${HL}/ca01-certificate-authority/` },
      { title: 'IDP01: Keycloak signing staff and the AI agent in', state: 'built', href: `${HL}/idp01-identity-provider/` },
      { title: 'VAULT01: secrets behind three of five key shares', state: 'built', href: `${HL}/vault01-secrets/` },
      { title: 'Okta single sign-on for the SIEM, roles from Active Directory', state: 'built', href: `${GH}/enterprise-security-homelab/blob/main/docs/24-okta-sso-for-the-wazuh-dashboard.md` },
      { title: 'Vault sign-in detections proven, on an analyst dashboard', state: 'built', href: `${GH}/enterprise-security-homelab/blob/main/docs/25-vault-detections-and-identity-dashboard.md` },
      { title: 'Default-deny rulesets for the last three networks', state: 'running' },
      { title: 'Keycloak sign-in with MFA for Vault', state: 'planned' },
      { title: 'Short-lived credentials for the AI agent', state: 'planned' },
      { title: 'MON01: monitoring, rebuilt as a guest', state: 'planned' },
      { title: 'ANS01: every host configured from code', state: 'planned' },
    ],
  },
  {
    work: 'enterprise-iam-lab',
    short: 'Enterprise IAM Lab',
    unit: ['step', 'steps'],
    builtLabel: 'Built and proved',
    steps: [
      { title: 'A new forest, corp.biirabank.com, from a decision record', state: 'built', href: `${HL}/forest-rebuild/` },
      { title: 'A new Okta org fed from Active Directory', state: 'built', href: `${GH}/enterprise-iam-lab/blob/main/docs/04-okta-ad-sourced-roles-and-saml.md` },
      { title: 'Role groups filled by rule, sent to the SIEM over SAML', state: 'built', href: `${GH}/enterprise-iam-lab/blob/main/docs/04-okta-ad-sourced-roles-and-saml.md` },
      { title: 'Joiner, mover and leaver proven from the AD record alone', state: 'built', href: `${GH}/enterprise-iam-lab/blob/main/docs/04-okta-ad-sourced-roles-and-saml.md` },
      { title: 'Keycloak sign-in with MFA for Vault', state: 'planned' },
      { title: 'A machine identity for the AI agent in Vault', state: 'planned' },
      { title: 'Identity governance: access driven by an HR source', state: 'planned' },
      { title: 'Privileged access with approvals and recorded sessions', state: 'planned' },
      { title: 'Entra ID: hybrid identity and Microsoft 365', state: 'planned' },
      { title: 'The Okta org kept as code', state: 'planned' },
    ],
  },
  {
    work: 'ai-agent-identity-lab',
    short: 'AI Agent Identity Lab',
    unit: ['project', 'projects'],
    builtLabel: 'Complete',
    doneWord: 'complete',
    steps: [
      { title: 'Ask my SIEM: an AI agent with its own identity', state: 'built', href: `${GH}/ai-agent-identity-lab/tree/main/01-agent-from-scratch` },
      { title: 'An Okta MCP server', state: 'planned' },
      { title: 'Agent identity with Okta and Vault', state: 'planned' },
      { title: 'A service account hunter', state: 'planned' },
      { title: 'AI-assisted access review', state: 'planned' },
      { title: 'A just-in-time access broker', state: 'planned' },
      { title: 'Secretless cloud access', state: 'planned' },
      { title: 'Workload identity with SPIFFE and SPIRE', state: 'planned' },
      { title: 'Prompt injection, red-teamed', state: 'planned' },
      { title: 'Detecting the agent in Wazuh', state: 'planned' },
      { title: 'A governed support assistant', state: 'planned' },
    ],
  },
];

export function trackFor(work: string): Track | undefined {
  return TRACKS.find((t) => t.work === work);
}

export function tally(t: Track) {
  const built = t.steps.filter((s) => s.state === 'built').length;
  const running = t.steps.filter((s) => s.state === 'running').length;
  return { built, running, planned: t.steps.length - built - running, total: t.steps.length };
}

/** "13 of 18 milestones built" */
export function progressLabel(t: Track): string {
  const { built, total } = tally(t);
  return `${built} of ${total} ${t.unit[1]} ${t.doneWord ?? 'built'}`;
}

/** The first step still to finish: running first, then planned. */
export function nextStep(t: Track): Step | undefined {
  return t.steps.find((s) => s.state === 'running') ?? t.steps.find((s) => s.state === 'planned');
}
