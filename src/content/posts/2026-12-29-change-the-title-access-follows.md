---
title: "Change the Title, and Access Follows"
date: 2026-12-29
category: lab-notes
tags: [okta, active-directory, iam, saml, joiner-mover-leaver, identity-governance]
description: "I rebuilt my identity lab so that a person's job title in Active Directory decides what they can do inside an application, and nobody assigns access by hand. Then I proved joiner, mover, leaver and contractor by changing nothing but the AD record, and found the one manual change that quietly breaks it."
read_time: 7
---

In most companies, nobody should be typing a person's access into an application by hand. Their job decides it. When the job changes, the access should change with it, and when they leave, it should end. I rebuilt the identity side of my lab to work exactly that way, then tested it by changing nothing but the person's record.

The lab is a fictional bank, Biira Bank. Its directory is the Active Directory forest `corp.biirabank.com`, and the application at the end of the chain is my Wazuh SIEM's dashboard, standing in for any security tool a team signs in to.

## What lives where

![Where everything lives. Inside the lab network, DC01 holds Active Directory and the Okta AD agent, which reads AD over LDAPS and talks to Okta over outbound HTTPS only. In the cloud, Okta imports the people, fills role groups by rule on job title, and asks AD to check every password. A signed SAML assertion gives the Wazuh dashboard on SIEM01 only the person's APP-Wazuh roles.](/assets/posts/change-the-title-access-follows/architecture.svg)

| Where | What runs there | Its part |
|---|---|---|
| DC01 | Active Directory | The lab's HR system. Title, department and employment type are set here and nowhere else. Every password stays here too |
| DC01 | Okta AD agent 3.24 | Reads AD over LDAPS, talks to Okta over outbound HTTPS only. No inbound firewall rule exists |
| Okta (cloud) | A new Okta org | Imports the people every hour, fills role groups by rule, signs people in with MFA |
| SIEM01 | Wazuh dashboard | A SAML application. It keeps no user list of its own and trusts only Okta's signed answer |

The whole design fits on one line:

```
AD title → Okta group rule → APP-Wazuh-<role> group → SAML "Roles" attribute → the dashboard's own role
```

## Eight people, one OU

I created eight personas with one PowerShell script on the domain controller, all in their own OU, `Okta Pilot`. Okta's free plan allows ten active users, and a scoped pilot is how real rollouts start anyway.

| Person | Job title | What they test |
|---|---|---|
| Ama Mensah | SOC Analyst I | Role mapping |
| Kwame Boateng | SOC Analyst II | Role mapping |
| Efua Owusu | SOC Analyst III | Role mapping |
| Kofi Asante | Detection Engineer | Role mapping |
| Yaw Darko | Security Platform Administrator | The privileged role |
| Abena Osei | SOC Analyst I | The **mover**: her title will change |
| Kojo Appiah | SOC Analyst II | The **leaver**: he will be disabled |
| Esi Quaye | Security Contractor | The **contractor** |

Okta reads only that OU. Pointing it at the wider directory would have copied my tiered admin groups into the cloud for no reason. Least privilege applies to what you sync, not only to what you grant.

## Okta reads, it never writes

The AD agent imports people into Okta, and that is the only direction. Okta never writes back to AD, so there is one source of truth for every attribute. A few import settings carry most of the safety:

- **Match on the username only.** Every username is the person's UPN, which is unique by design. Matching on first and last name is off, so two people called John Smith can never be merged.
- **Nothing activates by itself.** Each import waits for me to review it, so a mistake upstream cannot flow in unseen.
- **An import safeguard.** An import that would remove more than a fifth of the users stops.
- **Passwords stay in AD.** With delegated authentication, Okta asks AD to check the password at every sign-in. No password is copied to the cloud.

The first import found exactly the eight people in the pilot OU, and nothing outside it (Figure 1).

![Okta's import results: eight new users found in the pilot OU, each proposed as a new Okta user with the UPN as username.](/assets/posts/change-the-title-access-follows/okta-01-import-results-eight-new-users.png)

*Figure 1: The first import. Eight people, none matching an existing Okta user, nothing read from outside the OU.*

## Role groups, filled by rule

I made five groups in Okta, one per role, named for what they grant: `APP-Wazuh-Analyst-T1`, `-T2`, `-T3`, `APP-Wazuh-DetectionEngineer` and `APP-Wazuh-PlatformAdmin`. Each one is filled by a group rule on the person's title. Nobody is added by hand (Figures 2 and 3).

**Equals, not contains.** The rule says the title must *equal* "SOC Analyst I". If it said *contains*, "SOC Analyst II" and "SOC Analyst III" would match too, and every analyst would quietly get Tier 1 access. Equals also fails safe: a typo in a title matches nothing, so the person gets no access rather than the wrong access.

![The members of APP-Wazuh-Analyst-T1: the two people whose title is SOC Analyst I, each shown as managed by the rule.](/assets/posts/change-the-title-access-follows/okta-02-group-members-managed-by-rule.png)

*Figure 2: The Tier 1 group holds the two people titled SOC Analyst I, each "managed by" the rule. A member added by a rule is removed by the rule. A member added by hand stays, which is how access creeps.*

![All five role groups with their member counts, beside Everyone and the AD-sourced pilot group.](/assets/posts/change-the-title-access-follows/okta-03-app-role-groups-filled-by-rules.png)

*Figure 3: Five role groups, filled by their rules: 2, 2, 1, 1 and 1 members.*

The contractor's title matches no rule, so she gets no role group at all. That is on purpose. Contractor access should be requested, approved and end with the contract.

## One attribute to the application

The Wazuh dashboard is a SAML application in Okta. When someone signs in, Okta sends it a signed assertion with one attribute, `Roles`, filtered to groups that start with `APP-Wazuh-` (Figure 4). The application never learns about anyone's other groups. It maps each role to one of its own: read-only for analysts, rule editing for the detection engineer, full control for the platform administrator.

![The group attribute statement: attribute Roles, filter starts with APP-Wazuh-.](/assets/posts/change-the-title-access-follows/okta-04-group-attribute-statement-roles.png)

*Figure 4: The bridge between the role groups and the application: one attribute, `Roles`, carrying only the application's own groups.*

The application is assigned to the five role groups, never to individual people (Figure 5).

![The Wazuh Dashboard application assigned to the five role groups in priority order, PlatformAdmin first.](/assets/posts/change-the-title-access-follows/okta-05-app-assigned-to-role-groups.png)

*Figure 5: The application's assignments: five groups, no individuals.*

The first real sign-in went the whole way: Ama chose "Log in with single sign-on", Okta checked her password against AD, asked for MFA with Okta Verify, and the dashboard showed her signed in with the Tier 1 read-only role.

## The lifecycle, proven from the AD record alone

This is the part I enjoyed most. Each test below changed only the person's record in AD, or nothing at all. I never touched an Okta group.

**The contractor.** Esi opened the application and was stopped on Okta's own page before any assertion was built (Figure 6). The application never even learned she tried. Okta's System Log recorded the attempt, which gives me a ready-made signal for a detection later.

![Okta's error page: User is not assigned to this application.](/assets/posts/change-the-title-access-follows/okta-06-contractor-not-assigned.png)

*Figure 6: "User is not assigned to this application." The contractor is refused by Okta, not by the application.*

**The mover.** I changed Abena's title in AD with one command:

```powershell
Set-ADUser abena.osei -Title "Detection Engineer"
```

Okta saw it at the next import. The rules re-evaluated her at once: out of the Tier 1 group, into the detection engineer group (Figure 7). Her next sign-in carried the new role. A session she already had open kept the old role until she signed in again, which is a good reason to keep sessions short for privileged tools.

![Abena Osei's groups in Okta after the import: APP-Wazuh-DetectionEngineer, managed by the rule, and no Tier 1 group.](/assets/posts/change-the-title-access-follows/okta-07-mover-groups-swapped-by-rule.png)

*Figure 7: After the import, the mover holds the detection engineer group, managed by its rule, and no longer holds Tier 1.*

**The leaver.** I disabled Kojo in AD. His next sign-in failed straight away, because Okta asks AD to check the password every time. Okta's own record caught up at the next import, which removed him and deactivated his Okta account (Figures 8 and 9).

![The import after the leaver was disabled: one user removed, one group membership updated.](/assets/posts/change-the-title-access-follows/okta-08-leaver-import-user-removed.png)

*Figure 8: The import after the leaver was disabled: one user removed.*

![Kojo Appiah's Okta record: Deactivated, with the plan's count down to 8 of 10 active users.](/assets/posts/change-the-title-access-follows/okta-09-leaver-deactivated.png)

*Figure 9: The leaver, deactivated. Sign-in stopped the same second; the record followed at the next import.*

| Test | What I changed in AD | What Okta did | What the application saw |
|---|---|---|---|
| Contractor | Nothing | Refused: not assigned | Nothing at all |
| Mover | Her title | Swapped her role group by rule | A new role at her next sign-in |
| Leaver | Disabled him | Refused at once, deactivated at import | He cannot sign in |

## The one manual change that breaks it

Before the mover test, I removed Abena from the Tier 1 group by hand, to see whether the rule would put her back. It did not, even after I switched the rule off and on again.

The reason was on the rule itself (Figure 10). Okta had quietly added her to the rule's exception list, with a note that the rule will not add people back to a group they were removed from by hand.

![The Tier 1 group rule showing Abena on its EXCEPT list, with the note that the rule will not add users to a group they were manually removed from.](/assets/posts/change-the-title-access-follows/okta-10-manual-removal-becomes-exception.png)

*Figure 10: One manual removal became a standing exception on the rule.*

Her AD title still said SOC Analyst I. She had lost the access that title gives, and nothing outside the rule showed why. I fixed it by taking her off the exception list, and the rule added her back. Two habits came out of it: change access at the source, never in the group, and read every rule's exception list during an access review, because that is where undocumented exceptions hide.

## What I took from it

- **The application should never be where a job is decided.** It should receive a role from upstream and act on it.
- **Equals, not contains.** A loose rule fails open. A strict one fails safe.
- **Disabling in AD is the fastest off switch.** With passwords checked in AD, a leaver is refused the same second.
- **Never fix access by hand.** A manual change in a rule-managed group becomes an exception that nothing else will show you.
- **Send each application only its own roles.** A filtered attribute means the tool never learns more about a person than it needs.

## What I am building next

- Contractor access that is requested, approved and ends with the contract, run by an identity governance platform.
- A cloud-only break-glass administrator for the Okta org.
- Okta's System Log flowing into Wazuh, with detections for admin changes, failed sign-ins and attempts on unassigned applications.
- The whole Okta org rebuilt as Terraform, so it can be recreated from code.

## Checklist

- One OU, one scoped import, one direction: AD to Okta
- Match on a unique username; no matching on names
- Imports wait for review; a safeguard stops a mass removal
- Passwords stay in AD through delegated authentication
- Role groups filled by rule, on an exact title
- The application assigned to groups, never to people
- One filtered attribute carrying only the application's roles
- Joiner, mover, leaver and contractor tested by changing only the AD record
- Rule exception lists checked in every access review

The full chapter, with every setting and the troubleshooting along the way, is [chapter 04 of the identity lab](https://github.com/noble-antwi/enterprise-iam-lab/blob/main/docs/04-okta-ad-sourced-roles-and-saml.md). How the dashboard trusts Okta from its side is [chapter 24 of the homelab](https://github.com/noble-antwi/enterprise-security-homelab/blob/main/docs/24-okta-sso-for-the-wazuh-dashboard.md).
