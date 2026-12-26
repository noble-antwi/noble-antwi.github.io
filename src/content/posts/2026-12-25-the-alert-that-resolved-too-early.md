---
title: "The Alert That Resolved Too Early"
date: 2026-12-25
category: lab-notes
tags: [azure, az-104, azure-monitor, alerting, log-analytics, kql]
description: "I stopped a website behind a load balancer and timed how long it took for a person to be told. About three minutes. Then I left the site down, and one of my two alerts told me the problem was over. It was watching the wrong kind of thing."
read_time: 5
---

In the last lab, a load balancer quietly worked around a broken web server. The site stayed up and nobody was told. The tenth of my [Azure labs](/work/azure-labs/) adds the part that tells a person, and measures how long that takes.

The setup was the same two web servers behind a load balancer. On top of it I built two alerts, both emailing me through one **action group**, the list of who gets told and how:

- A **metric alert** on the load balancer's health probe: is each server answering right now?
- A **log alert** on the servers' system log, the service manager's "Stopped lab-web" line.

<video controls muted loop playsinline preload="none" poster="/assets/posts/alert-resolved-too-early/step-5.png" width="1200" height="760" aria-label="Animation in six steps: lab-web stops on one VM, the load balancer pulls it, both alerts fire after about three minutes, a stateless log alert repeats four times, the log alert resolves while the site is still down, then a restart resolves the metric alert">
  <source src="/assets/work/azure-labs/10-monitoring-alerts/alert-timeline.mp4" type="video/mp4" />
</video>

## The failure the VM cannot see

I stopped the web service on one server. The server itself kept running, so Azure showed it as **Running** throughout (Figure 1).

![The Virtual machines list: vm-web-01 and vm-web-02 both show Running, after the web service on vm-web-01 was stopped.](/assets/posts/alert-resolved-too-early/10-14-vm-still-running.png)

*Figure 1: After the break. One server has no working website, and both say Running.*

Only a check against the service itself could notice. The load balancer's probe did, within seconds, and stopped sending visitors there.

## Healed in seconds, told in three minutes

The metric alert fired 2 minutes 29 seconds after the stop, and named the server that failed (Figure 2). The email arrived the same minute.

![The alert details for alert-lb-probe-down: Health Probe Status fell below the threshold of 100 to 66.67 for backend 10.100.1.4.](/assets/posts/alert-resolved-too-early/10-16-alert-fired-detail.png)

*Figure 2: The metric alert names the failed server, 10.100.1.4, and the first value below the line.*

The email was not the slow part. The wait was all detection: the alert waits for each minute of data to finish, then for it to be stored, then for the next check. With the fastest settings that adds up to 2 to 3 minutes. Across three runs, both alerts fired between 2½ and 3½ minutes after the stop. The system healed itself long before a person was told.

Resolving was slower still, about 5 minutes after the restart. A metric alert needs three good checks in a row before it clears, so a service that flaps on and off does not send a stream of emails.

## One failure, four alerts

The log alert taught its first lesson by accident. Its "resolve automatically" switch sat under a collapsed section of the form, so I created it **stateless**: it raises a new alert every time its query matches.

The query looked back 5 minutes and ran every minute. So the same single "Stopped" line was found on four runs in a row, and one stop became four alerts and duplicate emails (Figure 3). None of them ever resolved; I closed them by hand.

![The Alerts list: four alert-lab-web-stopped alerts at Warning severity and one alert-lb-probe-down at Error, all from one stop.](/assets/posts/alert-resolved-too-early/10-31-stateless-four-alerts.png)

*Figure 3: One failure. Four log alerts, one metric alert.*

Switching on auto-resolve (a **stateful** alert) fixed that: one alert per problem.

## The alert that said it was over

Then the real test. I stopped the web service again and this time left it down. Both alerts fired, once each. About ten minutes later the log alert **resolved**, and emailed me to say so (Figure 4).

![A Gmail inbox row: Resolved, Sev2 Azure Monitor Alert alert-lab-web-stopped on rg-lab-monitor.](/assets/posts/alert-resolved-too-early/10-33-log-alert-resolved-while-down.png)

*Figure 4: The log alert's "Resolved" email, sent while the site was still down.*

At that same moment the probe chart still showed the server at 0, and the metric alert was still firing (Figure 5).

![The load balancer's Health Probe Status chart split by backend: 10.100.1.4 has dropped to 0 and stays there while 10.100.1.5 stays at 100.](/assets/posts/alert-resolved-too-early/10-34-probe-chart-still-down.png)

*Figure 5: The same moment on the probe chart. One server still down.*

The reason is what each alert was watching. The log alert watched an **event**: a single line saying the service had stopped. That line happened once. When it aged out of the 5-minute window, the query found nothing, so the alert decided the problem had cleared. The metric alert watched a **state**: is the server answering now? The answer stayed no, so it stayed fired.

An alert on an event can tell you something happened. It cannot tell you it is still happening.

## What I took from it

**Alert on a state for outages.** Ask "is it healthy now?", or look for the absence of a healthy signal, not for the moment it broke.

**A VM's status is not the service's status.** Running only means the machine is on.

**The delay is detection, not delivery.** The email came the same minute the alert fired; the minutes before that were the alert waiting for data.

**Stateless alerts multiply.** A lookback window longer than the check interval finds the same event again and again.

**Most of what you collect is noise.** About 90% of the log rows were monitoring traffic: the agent's heartbeat and the probe's own requests.

Every step, the full timeline and the Bicep rebuild are in the [Lab 10 write-up](/work/azure-labs/10-monitoring-alerts/).
