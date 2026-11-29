---
title: "Ghana Has the Laws. Does It Have the Muscle?"
tabTitle: "Ghana Has the Laws. Does It Have the Muscle?"
date: 2026-11-28
category: perspective
tags: [ghana, critical-infrastructure, cyber-resilience, financial-sector, ai-agents]
description: "For four days some Ghanaian banks could not send money to mobile money wallets, and a rumour of a national payment breach filled the silence. Nothing has confirmed an attack. But the week asked a question I have carried for a long time: Ghana has written strong cyber laws. Could it actually withstand an attack on its critical infrastructure, and would we know if one was happening?"
read_time: 11
---

On Wednesday, 25 November, customers of some Ghanaian banks found they could no longer send money to mobile money wallets. Fidelity Bank paused instant transfers, GhQR payments and account-to-wallet transfers, citing a technical issue and giving no time for a fix. Stanbic's app went down for "system maintenance", with no timeline. By Saturday a claim was circulating that the Ghana Interbank Payment and Settlement Systems, GhIPSS, the switch that sits between our banks and wallets, had been breached and was being exploited.

As I write, no bank, no regulator and not GhIPSS has confirmed a cyberattack. GhIPSS has said the transfer failures are not its issue. It may well turn out to be an ordinary technical fault, and I am not claiming otherwise.

But notice what happened in those four days. Ordinary people could not move their money. Nobody with authority explained why in terms they could act on. Into that silence came a viral breach rumour, and behind the rumour came the scammers, sending "support" messages that ask for PINs. Whatever the cause turns out to be, that sequence is the real story. It is exactly what a genuine attack on our financial infrastructure would look like from the outside, and it is a fair test of how ready we are.

I have been thinking about Ghana's cyber posture for a long time. I work in cybersecurity on critical infrastructure in the United States, and every week I see how hard this is even for a country with the deepest bench in the world. So this is not a lecture from outside. It is a question from someone who cares how the answer comes out.

## Even the strongest stumble

The United States has the Cybersecurity and Infrastructure Security Agency, the NSA, the FBI, Cyber Command, and a private security industry larger than many economies. It is still being hit, and sometimes it cannot tell what is happening while it happens.

- **Hidden in the grid.** US agencies have confirmed that a Chinese state group they call Volt Typhoon got into the IT networks of critical infrastructure organisations in energy, water, transport and communications, and stayed there for years. Their assessment is that the aim was not to steal secrets but to be in position to disrupt those services in a crisis.
- **Inside the phone network.** A related campaign, Salt Typhoon, compromised major US telecom carriers. A US senator called it the worst telecom hack in the nation's history.
- **A country grounded.** On 13 November, the US aviation regulator halted departures nationwide for about four hours, and thousands of flights were cancelled. Officials now say there is no evidence of a cyberattack; the cause appears to be a router that flooded ageing air traffic equipment with data. But for hours, nobody in authority could rule an attack out, and a single fault in old equipment stopped a nation's air travel.
- **The military's own cloud.** Just yesterday, a US official told reporters that hackers had penetrated the Air Force's Cloud One computing platform. The Pentagon says its systems are secure and will not discuss its networks.

I raise these not to frighten anyone, but to set the bar honestly. If the best-resourced defenders on earth can be quietly inside their own power and phone networks for years, then "we have not been attacked" is not evidence of safety. It may only be evidence that we have not looked, or have not said.

## Credit where it is due

Ghana is not starting from zero, and I want to be fair about that.

The Cybersecurity Act, 2020 (Act 1038) created the Cyber Security Authority and gave it real powers. Since October 2021, a directive has required designated owners of critical information infrastructure to report incidents within 24 hours and disclose vulnerabilities within 72. Regulators are mapping critical infrastructure across 13 sectors. In 2024 the International Telecommunication Union placed Ghana in Tier 1 of its Global Cybersecurity Index, the "role-modelling" group, one of only 46 countries in the world.

The Bank of Ghana has gone further this year. Its revised Cyber and Information Security Directive, launched in March, extends to fintechs and microfinance institutions, puts cyber expertise on bank boards, limits the hosting of sensitive financial data outside Ghana, and makes the Bank's own security operations centre the sector's response team.

And the law has teeth. In August, the Cyber Security Authority fined the Office of the Registrar of Companies GH¢240,000 for engaging an unlicensed cybersecurity provider, and fined the provider as well. The Registrar is contesting it, but the signal is clear: these directives are not decoration.

So the laws exist. The question is whether the muscle does.

## The gap between paper and practice

An index score measures what a country has written down. An outage measures what it can actually do. Here are the questions I cannot stop asking.

**Who tells the public, and how fast?** The 24-hour reporting rule runs from the operator to the regulator. Nothing I can find obliges anyone to tell citizens, in plain language, within hours, what is affected and what to do. This week showed the cost: four days of rumour, and fraudsters filling the gap. A good public notice does not need the root cause. It needs three sentences: here is what is down, here is what is not, here is what to do and what we will never ask you for. "We don't know yet" is an acceptable answer. Silence is not.

**Where are our single points of failure?** A large share of the country's daily payments now flows through a small number of interconnected systems: one national switch, a few large banks, a few mobile money platforms, two or three telecom networks, all running on one national grid. They depend on each other in ways no single regulator sees whole. The Electricity Company of Ghana's managing director has said a ransomware attack cost the company about GH¢500 million. When power fails, so do the networks, and so does mobile money. Has anyone mapped those dependencies across sectors, and tested what happens when two fail at once?

**What happens in the control rooms?** Much of our regulation, sensibly, starts with information systems. But the systems that keep water clean and the grid stable are operational technology: controllers and field devices that were never designed to face the internet. Volt Typhoon's goal, in the US assessment, was to move from office networks into exactly those systems. How many of our utilities could say today which of their control devices can be reached from outside?

**Who checks the vendors?** Much of our critical infrastructure runs on software and services from outside providers: core banking platforms, switch software, managed security, cloud. The Registrar case was about an unlicensed provider at one agency. The harder question is the software supply chain behind our banks and our switch. A careless update can do what an attacker does. The FAA's outage is a reminder that a fault at the heart of a system can stop a nation without any attacker at all.

**Have we rehearsed?** Payday Friday, the national switch fails, and a fake "GhIPSS breach" message is trending. Who leads? Who speaks? Can agents still pay out cash? Can a hospital still pay its suppliers? If we have run that exercise, we should publish what we learned. If we have not, we should run it before reality runs it for us.

**Do we have the people?** The Cyber Security Authority's own commentary on the 2024 index noted that capacity development needs more funding. Skilled defenders are scarce everywhere, and Ghana competes with every rich economy for the same people. Many of us who could help are abroad. That is a loss, but it could also be a resource, if there were a channel for the diaspora to contribute: to mentor, review, teach and respond.

## The new threat that does not get tired

There is one more shift that keeps me up at night, and it is moving faster than any regulation.

In October, a security firm reported that a criminal group had used AI agents built on commercial AI models to attack more than 400 banks, payment companies and other financial firms across Latin America, harvesting passwords and personal data and getting into customer accounts largely on their own. The original research has not been published in full, and no affected institution has commented, so I treat the details with care. But the direction is unmistakable.

At the same time, the largest US banks, including JPMorgan Chase, Bank of America, Wells Fargo and Morgan Stanley, have been finding a growing number of third-party AI agents inside their customers' accounts, logging in on someone's behalf. The banks say no customer funds have been lost. But some have started blocking those agents, and others are restricting them to read-only access, because a bank cannot easily tell an agent its customer sent from one an attacker sent.

Now picture this in Ghana. Our mobile money system was built for people typing PINs into USSD menus. An AI agent can try a thousand stolen PINs without getting tired, write a convincing scam message in Twi, Ewe or Ga, and call a customer in a cloned voice. Who in Ghana has decided whether an AI agent may log in to a mobile money wallet, and how a provider should tell the difference? I have not seen that conversation, and it needs to happen before the attacks, not after.

## What I would like to see

None of this needs a new law. Most of it needs will, money and practice.

1. **A public incident communication standard.** For any outage affecting critical services, a plain-language public notice within hours, from a named authority: what is affected, what is not, what to do, and what we will never ask you for.
2. **National resilience exercises across sectors.** Power, telecoms and payments together, with the regulators in the room, and a published summary of lessons afterwards.
3. **A cross-sector dependency map** of critical infrastructure, so that we know which failures cascade into which.
4. **Tested fallbacks.** Cash, agents and manual processes that still work when the digital rails do not, and that have been tried under pressure.
5. **Published post-incident reviews.** Not to blame, but to learn. Aviation safety improved because every accident was investigated and the findings were shared.
6. **A position on AI agents** in financial accounts: when they are allowed, how they identify themselves, and what they may do.
7. **Investment in people,** including a real channel for Ghanaians abroad to contribute their skills at home.

## The question I am left with

Ghana deserves credit for building one of the strongest cyber legal frameworks on the continent. But laws do not keep the lights on, and an index does not answer the phone when the switch goes down. Practice does, and practice is only proven under pressure.

This week may turn out to be a technical fault and nothing more. I hope it does. But it gave us a free rehearsal, and the rehearsal showed a gap: between what we have written down and what ordinary people experienced when their money stopped moving.

So here is my question, to the regulators, the banks, the operators and the technologists at home and abroad: if a real attack on our critical infrastructure began tomorrow, how would Ghanaians find out, how fast, and from whom?

I would genuinely like to hear the answer.

---

*Written on 28 November 2026. At the time of writing, no bank, GhIPSS or the Bank of Ghana had confirmed a cyberattack; the outages described are as reported by the banks themselves. The views here are my own.*

### Sources

- [Ghana bank app outages: what Stanbic and Fidelity have confirmed](https://3news.com/business/banking/bank-app-outages-ghana-which-banks-confirmed), 3News
- [Nationwide Ground Stop: Questions and Answers](https://www.faa.gov/newsroom/nationwide-ground-stop-questions-and-answers), FAA
- [No Signs of Hacking in FAA Ground Stop](https://www.securityweek.com/no-signs-of-hacking-in-faa-ground-stop-as-fbi-reportedly-probes-software-update/), SecurityWeek
- [US military says cyber systems secure after reports of Air Force hack](https://www.france24.com/en/live-news/20261128-us-military-says-cyber-systems-secure-after-reports-of-air-force-hack), France 24
- [CISA: China's Volt Typhoon hackers planning critical infrastructure disruption](https://www.securityweek.com/cisa-chinas-volt-typhoon-hackers-planning-critical-infrastructure-disruption/amp/), SecurityWeek
- [Meet the Chinese 'Typhoon' hackers preparing for war](https://techcrunch.com/2025/01/06/meet-the-chinese-typhoon-hackers-preparing-for-war/), TechCrunch
- [Directive for the Protection of Critical Information Infrastructure](https://www.csa.gov.gh/resources/Directive_CII.pdf), Cyber Security Authority
- [Ghana ranked Tier 1 in latest ITU Global Cybersecurity Index](https://moc.gov.gh/2024/09/16/ghana-ranked-tier-1-status-in-latest-itu-global-cybersecurity-index/), Ministry of Communications
- [BoG updates Cyber and Information Security Directive](https://www.graphic.com.gh/news/general-news/ghana-news-bog-updates-cyber-information-security-directive-to-safeguard-financial-sector.html), Graphic Online
- [CSA fines ORC GH¢240,000 over cybersecurity non-compliance](https://gna.org.gh/2026/08/csa-fines-orc-gh%c2%a2240000-over-cybersecurity-non-compliance/), Ghana News Agency
- [ORC challenges CSA cybersecurity sanction](https://www.myjoyonline.com/orc-challenges-csa-cybersecurity-sanction-says-penalty-was-premature-and-procedurally-unfair/), MyJoyOnline
- [ECG suffers GH¢500m loss after ransomware attack](https://www.pulse.com.gh/news/local/ecg-suffers-ghcent500m-loss-after-ransomware-attack-dubik-mahama/t6ywn08), Pulse Ghana
- [Banks are catching AI agents in customer accounts](https://www.techtarget.com/news/banks-are-catching-ai-agents-in-customer-accounts-security-isnt-ready/874065/), TechTarget
- [CyberCartel reportedly used AI agents to attack 400+ Latin American financial firms](https://www.bankingnewsai.com/ai-incidents/latin-american-banks-2026-cybercartel-ai-agent-attacks), Banking News AI
