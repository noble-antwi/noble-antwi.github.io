---
title: "AI Agent Identity Lab: An Agent With Its Own Name"
kicker: "Identity · AI agents · Biira Bank"
summary: "AI agents treated the way a bank treats people and service accounts: each gets its own identity, the least access that does the job, and an audit trail. Project one is an agent that answers plain questions about the lab's Wazuh SIEM under a read-only role proven by 403s, looks up machines and accounts over verified LDAPS as its own Active Directory account, and sends the model nothing that has not passed a tested secret filter."
cardImage: ../../assets/work/ai-agent-identity-lab/agent-24-stage2-answer.png
heroAlt: "A terminal showing the agent's answer about one address in the lab, built from an account lookup and a SIEM search"
teaser: "AI agents given what a bank gives people: their own identity, least access proven by refusals, and an audit trail with their name on it."
category: identity
status: active
statusLabel: "1 of 11 projects complete"
order: 15
featured: true
period: "October 2026 to present"
role: "Design, build, test, document"
repo: https://github.com/noble-antwi/ai-agent-identity-lab
docs: https://github.com/noble-antwi/ai-agent-identity-lab/tree/main/01-agent-from-scratch
docsLabel: "Project 1 write-up and evidence"
stack: ["Python", "Anthropic API", "SDK Tool Runner", "Wazuh 4.14", "OpenSearch roles", "Active Directory", "LDAPS", "AD CS", "SSH tunnelling", "gitleaks"]
relatedTags: ["ai-agents", "agent-identity"]
stats:
  - { value: "1", label: "Read-only role, alerts only" }
  - { value: "403", label: "On the raw event archive" }
  - { value: "18", label: "Secret-filter tests" }
  - { value: "63%", label: "Fewer tokens after the fixes" }
gallery:
  - src: ../../assets/work/ai-agent-identity-lab/agent-06-before-mapping-403.png
    alt: "Terminal: svc-ask-siem, with its correct password, receives 403 no permissions for indices:data/read/search before its role is mapped"
    caption: "Before the role is mapped: the agent's account, correct password, gets 403. 401 means I do not know who you are; 403 means I know, and the answer is no."
  - src: ../../assets/work/ai-agent-identity-lab/agent-08-after-mapping-count.png
    alt: "Terminal: the identical request after mapping returns a count of 460,349 alerts"
    caption: "The identical command after mapping returns 460,349 alerts. Same account, same password, same question: the role is what grants the access."
  - src: ../../assets/work/ai-agent-identity-lab/agent-09-archives-denied-403.png
    alt: "Terminal: the same account asking for the wazuh-archives index is refused with 403"
    caption: "Minutes later the same account asks for the archive of every raw event and is refused. The boundary holds whoever, or whatever, holds the password."
  - src: ../../assets/work/ai-agent-identity-lab/agent-05-role-created.png
    alt: "Wazuh security role agent-read-alerts with no cluster permissions and read on wazuh-alerts-* only"
    caption: "The whole grant: role agent-read-alerts, no cluster permissions, read on wazuh-alerts-* and nothing else."
  - src: ../../assets/work/ai-agent-identity-lab/agent-10-tls-verified-401.png
    alt: "curl to the indexer without -k, the certificate checked against Wazuh's CA, returning 401"
    caption: "No verification switched off. The indexer's certificate is checked against Wazuh's own CA at the one address printed on it; getting a reply at all proves the check passed."
  - src: ../../assets/work/ai-agent-identity-lab/agent-20-ldaps-signin-as-agent.png
    alt: "ldap_check.py signing in to DC01 over LDAPS with TLS 1.3, DC01 confirming the caller as CORP\\svc-ask-siem"
    caption: "Stage 2: the agent signs in to Active Directory over LDAPS, TLS 1.3, and DC01 confirms who is calling: the agent's own account and nobody else."
  - src: ../../assets/work/ai-agent-identity-lab/agent-19-ad-account-verified.png
    alt: "PowerShell showing svc-ask-siem enabled, in the service accounts OU, with AccountNotDelegated set to True and no group memberships"
    caption: "The agent's AD account: Domain Users only, and marked sensitive, so no service can borrow its identity."
  - src: ../../assets/work/ai-agent-identity-lab/agent-11-tunnel-down-no-guessing.png
    alt: "The agent reporting that it cannot reach the SIEM and will not guess"
    caption: "It fails honestly. With the SIEM unreachable, it said it had nothing to cite and would not guess."
  - src: ../../assets/work/ai-agent-identity-lab/agent-23-stage2-lookups-and-search.png
    alt: "The agent ordering a machine lookup and an alert search in the same round; 192.168.20.3 comes back as SCAN01"
    caption: "Two tools in one round, because neither depended on the other. The address comes back as SCAN01, the lab's own scanner."
  - src: ../../assets/work/ai-agent-identity-lab/agent-24-stage2-answer.png
    alt: "The agent's answer, each section naming whether its facts came from the inventory or from Active Directory"
    caption: "Every fact carries its source: the hand-kept inventory, or Active Directory read live."
  - src: ../../assets/work/ai-agent-identity-lab/agent-30-runner-menu-checks.png
    alt: "agent_runner.py --show-menu printing the tool menu generated by the SDK and checking it against the hand-written one"
    caption: "Stage 3, the SDK's Tool Runner. The menu it generates is checked against the hand-written one before it is trusted: same blanks, same types, strict on."
  - src: ../../assets/work/ai-agent-identity-lab/agent-32-runner-answer.png
    alt: "The Tool Runner version's answer, naming Windows events 4624, 4768, 4769 and 4776 for a human to pull"
    caption: "Same facts and caveats on the SDK's loop, and a sharper hand-off: the exact Windows and domain controller events a human should pull."
---

## Why this lab exists

AI agents are becoming a new kind of user. They read data, call tools and act on systems, and most of them run with someone's full credentials and no record of what they did. That is an identity problem before it is an AI problem, so this lab treats it as one, one project at a time:

- **Who is the agent?** Its own account, never a shared or personal one.
- **What may it touch?** The smallest permission that answers the question, proven by showing what it is refused.
- **What leaves the network?** Everything an agent sees is sent to a model provider, so data is filtered before it goes.
- **Can it be fooled?** Agents read text written by others, and that text must never become instructions.
- **Can we see what it did?** Every action attributable to the agent's own name.

It runs on the [Enterprise Security Homelab](/work/enterprise-security-homelab/), against the same fictional bank.

## Project 1: Ask my SIEM

Ask the lab a plain question, such as *"Is anything unusual happening on WKS01 in the last 24 hours?"*, and an agent answers it from the SIEM's real alerts, citing the rule and time behind every claim and ending with what a human should check. The interesting part is not that it answers. It is how little the AI is trusted while it does.

An agent is three parts, and the loop was written by hand before any framework so that none of it is magic: **the model** reads, reasons and asks for tools; **the loop** runs what it asks for and hands back the result, capped at eight rounds; **the tools** are the only things it can touch, and all three are read-only.

## What is built

- **The model never touches the lab.** Claude asks for a search. Code on the laptop runs it, under a separate account, and decides what Claude gets to see.
- **A fixed query, not a written one.** The search is a template; the model only fills the blanks: the machine, the window (clamped to one week) and an optional source address that must parse as a real IP. A model that writes its own queries can read anything its account can.
- **Its own SIEM identity.** `svc-ask-siem` holds one role, read on `wazuh-alerts-*`. Proven three ways: 403 before the role was mapped, data after, and 403 again on the archive of every raw event.
- **Its own directory identity.** The same name in Active Directory, Domain Users only and marked sensitive, signing in over LDAPS with DC01's certificate checked against the lab's own root CA, [CA01](/work/enterprise-security-homelab/), by name.
- **An allow-list, because AD will not provide one.** In Active Directory, read access is the default: any signed-in account can read most of the directory. So the tool, not AD, decides which attributes are asked for, and the ones that can hold secrets are never requested at all. Account names are checked against a strict pattern and escaped, and `*` is refused, so one blank cannot match the whole domain.
- **A secret filter on the way out.** Program paths and command lines help explain an alert, but command lines are free text. They pass through `redact.py`, 18 tests strong, which strips passwords, keys, tokens and encoded payloads before anything leaves.
- **A verified channel to the SIEM.** The indexer stays bound to `127.0.0.1`; the agent reaches it through an SSH tunnel and checks its certificate. An agent that skips that check can be fed fake alerts and would report them as fact.
- **A web face built like a door.** Local only, a fresh token on every request, the Host header pinned, a strict Content Security Policy and everything from the SIEM or the model inserted as text, never as markup.
- **Two loops, one set of guardrails.** The same agent runs on a hand-written loop and on the Anthropic SDK's Tool Runner. Every guardrail lives in the tools, so all of them carried over; the generated tool menu and the error messages were checked rather than assumed.

## What the agent taught

**It only knows what its tools return.** Removing one alert from the test data made that finding vanish from the report. Whoever controls the tool controls what the agent can know, so the tool and its account are the thing to secure.

**It is only as good as its context.** The first real run could not tell that an address in the alerts was the lab's own scanner. Stage 2 gave it machine and account lookups, and it named the scanner, its account and its job, keeping "the inventory says" apart from "AD says".

**Agents can catch your bugs.** On one run it noticed its per-rule counts summed to 724 while the total was 725. The summary listed only the top twenty rules and the twenty-first had fallen off.

**The tool design is the token bill.** All fifty example slots once went to a single hourly rule. Spreading examples across rules and adding a source-address filter cut the same question from 39,295 input tokens to 14,719, and the examples went from one rule to thirty-five.

**Every human check of an agent claim is a real check.** An hourly level 12 alert it flagged traced to Windows' own compatibility service; a run of group changes traced to the lab's own Group Policy. The agent was right to say it could not tell, and right to hand them to a human.

## What is next

Ten more projects build on the same rule, one identity per agent and the least access that does the job: an Okta MCP server, agent identity with Okta and Vault, a service account hunter, AI-assisted access review, a just-in-time access broker, secretless cloud access, SPIFFE workload identity, a prompt injection red team, detections for agent behaviour in Wazuh, and a governed support assistant as the capstone.
