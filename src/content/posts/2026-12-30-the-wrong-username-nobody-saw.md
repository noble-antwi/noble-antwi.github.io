---
title: "The Wrong Username Nobody Saw"
date: 2026-12-30
category: lab-notes
tags: [vault, wazuh, detection-engineering, siem, dashboards, audit-logging]
description: "I typed a wrong username into Vault on purpose, and my SIEM counted zero failures. I followed that one event from Vault's audit log to the rule, found the message the rule needed had been fingerprinted, fixed it with one setting and one rewritten rule, then proved the alert that matters most and put it all on a dashboard."
read_time: 7
---

HashiCorp Vault holds the lab's secrets, so a sign-in to it is one of the events I most want to see. I have had rules for it in my Wazuh SIEM since November, written up in [What Wazuh Hears When Vault Says No](/lab-notes/2026/11/09/what-wazuh-hears-when-vault-says-no.html). While building a dashboard for them, I signed in with a mistyped username on purpose, expecting the "Failed sign-ins" tile to show it.

It showed zero.

This note follows that one event from Vault to the SIEM, shows why the rule could not see it, and how one setting and one rewritten rule fixed it. Then I prove the rule an analyst must never miss, and put all of it on a dashboard you can read at a glance.

## What lives where

![How a Vault sign-in becomes an alert. On VAULT01, Vault writes one audit line for every request and every response, with secrets replaced by fingerprints. The Wazuh agent ships every line to SIEM01, where a silent base rule claims it. A failed sign-in rule and a successful sign-in rule build on the base. Counting rules on top raise password guessing and a sign-in after repeated failures. The results feed the Vault identity activity dashboard.](/assets/posts/the-wrong-username-nobody-saw/architecture.svg)

| Where | What it does | How I configured it |
|---|---|---|
| Vault on VAULT01 | Writes an audit line for every request and every answer | File audit device, secrets fingerprinted by default |
| Wazuh agent on VAULT01 | Ships every audit line to the SIEM | The `vault` agent group reads the audit log |
| Wazuh rules on SIEM01 | Decide what each line means | A family of nine rules, 100500 to 100508 |
| Wazuh dashboard | Shows an analyst what happened | "Vault - Identity activity": four tiles and a table |

Three things about Vault's audit log shape every rule I write for it:

1. **Two lines per action.** A request and a response. Only the response says how it ended, so every rule about an outcome checks for the response.
2. **Secrets become fingerprints.** Passwords and tokens are replaced by an HMAC value, so a rule can see that a password was sent, never what it was.
3. **Same text, same fingerprint.** Two hidden values can still be compared. That turned out to matter.

The rules are a family. One silent rule, 100500, claims every line from the file, and every other rule starts with "only if 100500 matched". The rules that count, like password guessing, are built on top of the rule they count. These are the ones that raise alerts:

| Rule | Level | Fires when |
|---|---|---|
| 100501 | 5 | A sign-in failed |
| 100502 | 10 | 5 failures in 2 minutes from one address |
| 100503 | 5 | An invalid or expired token was used |
| 100505 | 10 | 10 bad tokens in 2 minutes from one address |
| 100506 | 3 | A sign-in succeeded |
| 100507 | 12 | A sign-in succeeded after 3 failures in 5 minutes from the same address |
| 100508 | 8 | A sign-in was refused because the account is locked |

## The zero that should have been a one

![A metric visualization counting rule 100501 over the last 60 hours, showing 0.](/assets/posts/the-wrong-username-nobody-saw/vault-12-failed-tile-zero-after-wrong-username.png)

*Figure 1: The "Failed sign-ins" tile, counting rule 100501: zero, a minute after a wrong username.*

An event can be lost in four places: Vault might not write it, the agent might not send it, no rule might match it, or the alert might not be stored. I checked them in that order, starting at the source, instead of guessing at the rule.

Vault had written it. Filtering the audit log for sign-ins showed my attempt as `noble-admi` (Figure 2). But the top-level `error` field was empty, and the only error was inside the response data, as a fingerprint.

![Audit log lines printed with jq. The response for the mistyped username has an empty error field and a data error that is an hmac-sha256 fingerprint.](/assets/posts/the-wrong-username-nobody-saw/vault-13-wrong-username-error-hashed.png)

*Figure 2: The wrong username in Vault's own log. The only error is a fingerprint, not readable text.*

That explained the zero. I had written rule 100501 from a real failed sign-in in November: a wrong **password**, which Vault reports in the top-level field as "invalid credentials". A wrong **username** takes a different route. Vault puts its message inside the response data, and the audit log fingerprints everything there. The rule was looking in an empty field, for words that had been hidden.

It was more than a missing tile. The guessing rules count 100501, so a burst of wrong usernames, or one password tried against many names, would have raised nothing.

## One key in clear, and a rule rewritten from the log

The error message is not a secret. It is the same sentence for every failure, worded on purpose so it does not reveal whether a username exists. Vault lets each sign-in method name response keys to log in clear, so I told the username and password method to leave `error` readable and keep fingerprinting everything else (Figure 3).

```bash
vault auth tune -audit-non-hmac-response-keys=error userpass/
```

![vault read of the userpass tune settings, listing error under audit_non_hmac_response_keys.](/assets/posts/the-wrong-username-nobody-saw/vault-14-userpass-tune-error-in-clear.png)

*Figure 3: The sign-in method now logs `error` in clear. Tokens and passwords stay fingerprinted.*

Before touching the rule, I caused one of each outcome and read what Vault actually wrote (Figure 4).

![Three audit lines: a wrong username, a wrong password and a correct sign-in, each with its error fields and whether a token was issued.](/assets/posts/the-wrong-username-nobody-saw/vault-15-three-logins-compared.png)

*Figure 4: A wrong username, a wrong password and a correct sign-in, side by side.*

| Attempt | Top-level error | Error in the response data | Token issued |
|---|---|---|---|
| Wrong username | empty | invalid username or password | no |
| Wrong password | invalid credentials | invalid username or password | no |
| Correct | empty | empty | yes |

The one field both failures share is the error in the response data, so the rule now keys on that, limited to sign-in paths:

```xml
<rule id="100501" level="5">
  <if_sid>100500</if_sid>
  <field name="type">^response$</field>
  <field name="request.path" type="pcre2">^auth/[^/]+/login(/|$)</field>
  <field name="response.data.error">^invalid username or password$</field>
  <description>Vault: failed login on $(request.path) from $(request.remote_address)</description>
</rule>
```

I tested the rules file before restarting the manager, so a broken rule can never be loaded. Figure 5 shows the result: a wrong password before the change, still fingerprinted; a wrong password after it, readable; and a wrong username, now caught.

![Discover view of rule 100501 over one hour with three hits: a fingerprinted error at 23:16, then invalid username or password at 23:30 and 23:42.](/assets/posts/the-wrong-username-nobody-saw/vault-16-rule-100501-before-and-after.png)

*Figure 5: Rule 100501 before and after the change.*

The fingerprint at 23:16 is the same value as the one in Figure 2. Same text, same fingerprint: even before the fix, I could show the two events carried the same message without being able to read either.

## Proving the rule that matters most

Rule 100507 is the one an analyst must never miss: repeated failures from one machine, then a success from the same machine. That is what a password guess that worked looks like.

It fires on a successful sign-in, but only when 100501 has matched 3 times in the last 5 minutes from the same address. It counts per address, not per account, so trying several accounts and getting into one is caught too. The threshold is 3 because Vault locks an account after 5 failures, and a locked account is its own rule.

Because it counts 100501, it inherited the fix without being edited. I tested it with wrong usernames only, which also avoids locking my real account: three guesses, then the correct sign-in, 26 seconds in all.

![Rule 100507 in Discover, one hit at 22:20:25, with the previous_output field carrying the earlier failed sign-ins.](/assets/posts/the-wrong-username-nobody-saw/vault-17-rule-100507-fired.png)

*Figure 6: Rule 100507 at level 12. The earlier failures travel inside the alert, so the analyst sees the whole story in one place.*

One detail changed how I count. That successful sign-in appears in the SIEM only as 100507, not also as 100506. Wazuh gives each event one alert, from the most specific rule that matches. So a tile that counts only 100506 would under-count successful sign-ins by exactly the ones that matter most. My "Successful sign-ins" tile counts both.

## A dashboard for the start of a shift

"Vault - Identity activity" is built for an analyst starting a shift: numbers on top that answer "is anything wrong?", and the events underneath that answer "what exactly?".

| Tile | What it counts | Colour |
|---|---|---|
| Successful sign-ins | 100506 and 100507 | Neutral |
| Failed sign-ins | 100501 | Neutral |
| Sign-in after repeated failures | 100507 | Green at 0, red at 1 or more |
| Locked account sign-in attempts | 100508 | Green at 0, red at 1 or more |
| Recent events (table) | Every alert in the `vault` rule group | Time, level, description, address, rule |

Each choice has a reason:

1. **Every tile has a query.** The same tile with no query counted 10,695 alerts in a day: every rule in the SIEM. A number only means something when it answers one question.
2. **Names describe what was seen, not a conclusion.** "Sign-in after repeated failures", not "Brute force succeeded". The analyst decides what it means.
3. **Colour only where action is needed.** Normal traffic stays neutral. The two tiles that should be zero turn red when they are not (Figure 7).
4. **The table uses the rule group, not rule numbers,** so a Vault rule I add later shows up without editing the dashboard.
5. **The time range is saved with it** as the last 24 hours, the length of a shift review.

![The metric options panel with two colour ranges, 0 to 1 and 1 and above, applied to the background, and a red tile showing 1.](/assets/posts/the-wrong-username-nobody-saw/vault-18-metric-colour-ranges.png)

*Figure 7: The colour ranges behind a red tile.*

![The Vault identity activity dashboard: tiles showing 3 successful, 6 failed, 1 sign-in after repeated failures in red, 0 locked account attempts in green, and a table of ten recent Vault events.](/assets/posts/the-wrong-username-nobody-saw/vault-19-identity-activity-dashboard.png)

*Figure 8: The finished dashboard. Read the table from the bottom up and it tells the test in order: three guessed usernames, then the level 12 sign-in, in red above.*

The address column also shows at a glance which sign-ins came from the Vault server itself and which came from my laptop over Tailscale.

## What I took from it

- **Test with the failure you did not write the rule from.** My first rule was correct for the event I built it from, and blind to its sibling.
- **Follow the event from the source.** A silent rule is a question about four places, not one. Starting at the log found the cause in minutes.
- **Know what the log hides.** Fingerprinting protects secrets and can also hide the message a rule needs. Unhiding one harmless key kept the protection and restored the signal.
- **Fix the parent, and the children follow.** The guessing rules improved without an edit because they count 100501.
- **One event, one alert.** Count parents and children together when the question is "how many".

## What I am building next

- Okta's sign-in log into Wazuh, the same way: cause each outcome, read the lines, then write the rules.
- Level 10 and above sent to my phone, so a red tile is also a notification.
- A wider SOC dashboard built from these `Vault - ` tiles and their Okta and Windows equivalents.
- Keycloak sign-in with MFA for Vault, with its sign-in method tuned the same way before I write its rule.

## Checklist

- Every outcome caused once and read in the log before the rule is written
- Only harmless response keys logged in clear, secrets still fingerprinted
- Rules tested before the manager restarts
- Counting rules built on the rule they count
- Tiles that count a parent also count its more specific children
- Every tile has a query, and only the "should be zero" tiles carry colour

Every rule, command and screenshot is in [chapter 25 of the homelab](https://github.com/noble-antwi/enterprise-security-homelab/blob/main/docs/25-vault-detections-and-identity-dashboard.md), and each rule carries a plain-language note in the [rules file](https://github.com/noble-antwi/enterprise-security-homelab/blob/main/detections/wazuh/vault_rules.xml).
