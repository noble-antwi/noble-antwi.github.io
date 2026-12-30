---
title: "My SIEM Keeps No Users of Its Own"
date: 2026-12-29
category: lab-notes
tags: [wazuh, okta, saml, sso, least-privilege, siem, separation-of-duties]
description: "A SIEM sees every alert, log and machine, so it should not keep its own list of users. I made my Wazuh dashboard trust Okta instead, mapped roles in both of its permission layers, kept a break-glass admin, and found that the form I used to save a role was not what the server stored."
read_time: 7
---

A SIEM holds the most sensitive view of the whole estate: every alert, every log, every machine. If it keeps its own user list, someone has to remember to create, change and remove accounts there by hand. Miss one, and an analyst who has left can still read the security data.

So my Wazuh SIEM no longer keeps users of its own. People sign in through Okta, their job title in Active Directory decides their role, MFA is enforced in one place, and disabling someone in AD ends their access. [Change the Title, and Access Follows](/lab-notes/2026/12/29/change-the-title-access-follows.html) covers the Okta side. This note is the SIEM's side: how it learned to trust Okta, and what each person may do once they are in.

## What lives where

![How a sign-in reaches the SIEM. Okta checks the password with AD, asks for MFA and sends a signed assertion whose Roles attribute holds the person's APP-Wazuh groups. The Wazuh dashboard offers single sign-on and keeps a break-glass local admin. The roles are then mapped twice: in the indexer, which decides what data a person can read, and in the Wazuh server, which decides which features they can use.](/assets/posts/my-siem-keeps-no-users/architecture.svg)

| Where | What it decides | How I configured it |
|---|---|---|
| Okta | Who you are, and which `APP-Wazuh-` groups you hold | Group rules on your AD job title |
| Wazuh dashboard | How you sign in | Single sign-on for everyone, plus a local break-glass admin |
| Wazuh indexer (layer 1) | Which **data** you can read or change | A SAML sign-in method and a role mapping file |
| Wazuh server (layer 2) | Which **features** you can use: agents, rules, decoders | Role mapping rules, checked through the API |

The surprise for me was that Wazuh has two permission systems, and they know nothing about each other. Single sign-on has to be mapped in both. The only thing they share is the group name in Okta's assertion, so it has to be spelled the same everywhere.

## Two ways in, on purpose

The dashboard's login page now offers both the built-in username and password, and **Log in with single sign-on** (Figure 1). Everyone uses single sign-on day to day. The local admin account stays as a break-glass, for the day Okta or SAML fails and I still need to get into my own SIEM.

![The Wazuh login page with a username and password form above a Log in with single sign-on button.](/assets/posts/my-siem-keeps-no-users/siem-31-dashboard-login-sso-and-break-glass.png)

*Figure 1: Single sign-on for everyone, with the break-glass admin above it.*

Behind that page, I added a SAML sign-in method to the indexer. It fetches Okta's signing certificate from Okta's metadata address, so a rotated certificate is picked up automatically. It accepts assertions only from Okta's issuer for this application, only when they are addressed to this SIEM, and it reads the person's roles from one attribute, `Roles`.

## Layer 1: what data you can read

Analysts and detection engineers get read-only access to the data. Platform administrators get full access.

My first attempt to map the administrators' group to the full-access role was made in the dashboard, and it was refused with **Forbidden**. That role is reserved: its mapping cannot be changed from the interface or the API by anyone, the admin user included. Only the holder of the admin certificate can change it, from the server's command line. The most powerful role in the SIEM is protected that way on purpose, so I kept every data mapping in the file, loaded with that certificate. One source of truth.

The first analyst to sign in, Ama, saw exactly the chain I had built: her Okta group as the backend role, and the read-only roles mapped to it (Figure 2).

![The dashboard's View roles and identities window: roles own_index, kibana_user and readall, and the backend role APP-Wazuh-Analyst-T1.](/assets/posts/my-siem-keeps-no-users/siem-33-saml-user-roles-and-backend-role.png)

*Figure 2: The whole chain in one window. AD title, then Okta group, then the backend role, then read-only roles.*

One sign-in failed first, with "Invalid requestId". I had left the sign-in page open overnight, so the dashboard's request was ten hours old and its answer was rejected. That is replay protection working: an assertion is accepted only as the answer to a request this browser session just made. A fresh sign-in worked at once.

## Layer 2: what features you can use

Signed in, Ama could read alerts, but the dashboard said no agents were registered. The agents were there. The data layer had let her in, but the Wazuh server had not yet been told what she may do.

The server never stores an Okta user. At every sign-in it reads the roles from the assertion and grants only what its mapping rules allow (Figure 3):

| People | Server role |
|---|---|
| Analysts, tiers 1 to 3 | `readonly` |
| Detection engineers | `readonly`, plus a custom `detection-engineer` role |
| Platform administrators | `administrator` |

![The server's role mappings: three Okta mappings beside the two built-in ones.](/assets/posts/my-siem-keeps-no-users/siem-34-server-roles-mapping-okta-groups.png)

*Figure 3: The three Okta mappings on the Wazuh server.*

**A role made for the job.** Read-only is too little to write detection rules, and administrator is far too much: it can remove agents and change users. So the detection engineer role holds exactly seven permissions: read and change rules, decoders and lists, and test a rule against sample logs (Figure 4). Restarting the manager is deliberately left out. A new rule only goes live after a restart, so an engineer writes and tests it, and a platform administrator makes it live. That is separation of duties, used as a change-control gate.

![The detection-engineer custom role with its seven policies, beside the built-in roles.](/assets/posts/my-siem-keeps-no-users/siem-35-detection-engineer-custom-role.png)

*Figure 4: The custom `detection-engineer` role and its seven policies.*

**Proof, not a hidden button.** Ama could list every agent. When she tried to remove one, the server refused (Figure 5). The refusal came from the server itself, not from the dashboard hiding a button, so it holds even if someone calls the API directly.

![An error notice: Could not remove agent. No permissions to remove this agent. Permission denied: Resource type: agent:id.](/assets/posts/my-siem-keeps-no-users/siem-36-analyst-remove-agent-denied.png)

*Figure 5: A read-only analyst asking to remove an agent, refused by the server.*

## The form is not the record

This was the lesson I did not expect. For the mover test, I changed Abena's job title in AD to Detection Engineer. After the import and a fresh sign-in, she held the right Okta group, but the rule-editing buttons stayed greyed out.

Two API calls found the cause in minutes. The first asked the server which roles it had actually given her: only the detection engineer role, no read-only. The second asked for the analysts' mapping rule as it was saved (Figure 6). It had three rows, not four. The fourth row had been typed into the form, but was still being edited when I pressed save, so it was never stored.

![The analysts' mapping rule as the API returned it, with three FIND entries and no detection engineer entry.](/assets/posts/my-siem-keeps-no-users/siem-37-mapping-rule-saved-without-row.png)

*Figure 6: The rule as the server stored it. The form had shown four rows.*

With the row restored, everything worked (Figures 7 and 8). It also showed me that the roles stack: the custom role grants the editing, but the rules page also needs reads that only `readonly` provides. Two habits came out of it. I check every security change through the API, not through the form that made it. And I build custom roles to sit on top of a base role, not to stand alone.

![The mover's backend role, now APP-Wazuh-DetectionEngineer.](/assets/posts/my-siem-keeps-no-users/siem-38-mover-backend-role-detection-engineer.png)

*Figure 7: After the title change, the import and a fresh sign-in, the mover's backend role is the detection engineer group.*

![The Wazuh rules page with Manage rules files and Add new rules file available.](/assets/posts/my-siem-keeps-no-users/siem-39-detection-engineer-rule-files-editable.png)

*Figure 8: The same person on the rules page, now able to manage rule files.*

## Every lifecycle case, at both layers

Each test changed only the person's record in AD, never a group in Okta or a setting in Wazuh.

| Person | What changed in AD | What happened in the SIEM |
|---|---|---|
| Yaw, platform administrator | Nothing (joiner) | Full access at both layers |
| Esi, contractor | Nothing, no role group | Refused at Okta. The SIEM never received an assertion |
| Abena, the mover | Title to Detection Engineer | New role at her next sign-in, rule files editable |
| Kojo, the leaver | Account disabled | His next sign-in failed at once; Okta deactivated him at the next import |

Because Wazuh keeps no account for an Okta user, nothing has to be pushed to it when someone moves. The change applies at their next sign-in, when a new assertion arrives. A session already open keeps its old roles until then, which is one more reason to keep sessions short on a security tool.

## What I took from it

- **A SIEM should not keep its own users.** Access to the most sensitive tool should follow the person's record, not someone's memory.
- **Map both layers.** Data and features are separate permission systems in Wazuh, joined only by the group name.
- **Keep a break-glass, and only one.** Single sign-on for everyone, one local admin for the day the identity provider is down.
- **Verify through the API, not the form.** The screen showed four rows. The server stored three.
- **Build the role for the job.** Seven permissions for a detection engineer, and the restart left to an administrator.

## What I am building next

- Okta's own sign-in log flowing into Wazuh, with detections for admin changes, repeated failed sign-ins, and attempts to open an application someone is not assigned to. The contractor test already produced that last event.
- Separation of duties end to end: an engineer edits and tests a rule, an administrator makes it live.
- The Okta tile opening the dashboard's own address, so every sign-in starts with a request the SIEM can match.

## Checklist

- A SAML sign-in method on the indexer, reading roles from one attribute
- Okta's certificate fetched from its metadata, so rotation is automatic
- Data roles mapped in a file, loaded with the admin certificate
- Feature roles mapped on the server, and checked through the API
- A custom role for each job that falls between read-only and admin
- A break-glass local admin, kept for emergencies
- Joiner, mover, leaver and contractor tested from the AD record alone

Every setting and command is in [chapter 24 of the homelab](https://github.com/noble-antwi/enterprise-security-homelab/blob/main/docs/24-okta-sso-for-the-wazuh-dashboard.md).
