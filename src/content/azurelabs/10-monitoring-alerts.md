---
title: "Monitoring and alerting"
n: 10
folder: "10-monitoring-alerts"
motion: "alert-timeline"
motionAlt: "Two web VMs behind a load balancer, a metric alert on the probe and a log alert on syslog: lab-web stops, both alerts fire after about 3 minutes, a stateless rule repeats, the log alert resolves while the site is still down, then a restart"
motionCaption: "The tests in six steps, 8 seconds each, captioned at the top as they happen; the tracker along the bottom shows which step is playing. The times are the lab's real alert and log timestamps. To go at your own pace, open the stills below or watch the video."
figure: "10.1"
hasVertical: true
---
<details>
<summary><b>Read it step by step (stills of Figure 10.1)</b></summary>

![Step 1](../../assets/work/azure-labs/10-monitoring-alerts/steps/step-1.png)

*Figure 10.1, step 1: normal. The probe checks each VM every 5 seconds; the agent ships syslog, mostly heartbeats and probe requests.*

![Step 2](../../assets/work/azure-labs/10-monitoring-alerts/steps/step-2.png)

*Figure 10.1, step 2: lab-web stopped on vm-web-01. The VM still says Running, the load balancer pulls it, and nobody has been told.*

![Step 3](../../assets/work/azure-labs/10-monitoring-alerts/steps/step-3.png)

*Figure 10.1, step 3: the log alert fires at +2:45, the metric alert at +3:16, each email the same minute.*

![Step 4](../../assets/work/azure-labs/10-monitoring-alerts/steps/step-4.png)

*Figure 10.1, step 4: with auto-resolve off, one stop produced four log alerts and duplicate emails, none of which ever resolved.*

![Step 5](../../assets/work/azure-labs/10-monitoring-alerts/steps/step-5.png)

*Figure 10.1, step 5: with the site left down, the log alert resolves at +15:42 because its one line has aged out; the metric alert stays fired.*

![Step 6](../../assets/work/azure-labs/10-monitoring-alerts/steps/step-6.png)

*Figure 10.1, step 6: after the restart the probe passes within seconds and the metric alert resolves 6 min 31 s later.*

</details>

> **Intent:** Raise metric and log alerts with action groups: how fast does an alert really fire, and what noise does it bring?

> **Status:** tested (20-21 Dec 2026). Groundwork deployed from Bicep; action group, metric alert, Log Analytics workspace, data collection rule and log alert built in the portal and tested; the monitoring rebuilt in Bicep and checked with what-if. Everything torn down 21 Dec 2026.

> **Method:** the website (VNet, NSG, two VMs, load balancer) is the finished lab 09, so it came from Bicep. The monitoring is the new part, so it is built by hand first.

## What this lab is

Lab 09 ended with the load balancer quietly working around a broken VM: the
website stayed up, and nobody was told. A VM whose web service has stopped
still shows **Running** in Azure, so its own status gives nothing away.

This lab adds the part that tells a person. An **alert rule** watches a signal
and, when it crosses a line, calls an **action group** that sends the email.
The question is how long that takes, measured against the 4 seconds the load
balancer needed in lab 09.

## Questions

1. From the moment a web service stops, how long until the alert email arrives?
2. When the service comes back, does the "resolved" email come faster, slower or the same?
3. A log alert on the "Stopped lab-web" line in syslog: faster or slower than the metric alert?
4. While lab-web stays down, does the log alert stay fired until the restart?

### Predictions (written before testing)

1. About 1 minute, since the rule checks every minute.
2. Slower than the fired email.
3. (No prediction written.)
4. It stays fired until lab-web is restarted.

## Key ideas, from zero

- **Azure Monitor** is Azure's one service for collecting metrics, logs and the
  activity log, and acting on them. The AWS counterpart is CloudWatch, with
  CloudTrail for the activity log.
- **Metrics** are numbers sampled about once a minute and stored for 93 days,
  free for platform metrics. **Logs** are detailed records queried with KQL in a
  Log Analytics workspace.
- **An alert rule** says *what* to watch and *when* it is a problem. **An action
  group** says *who* is told and *how* (email, SMS, push, voice, webhook, Logic
  App, runbook). Many rules can share one group, the way many CloudWatch alarms
  share one SNS topic.
- **Resource providers:** every resource type comes from a provider namespace,
  and a subscription must be registered for it first. Action groups and alert
  rules come from `microsoft.insights`, fired alerts from
  `Microsoft.AlertsManagement`.
- **Static vs dynamic thresholds:** static is a fixed line you choose; dynamic
  learns the normal pattern from history (it needs about 3 days). Health probe
  status has a fixed meaning, 100 = healthy, so it gets a static line.
- **Split by dimension** turns one rule into one series per value, here per
  backend VM, so the alert names the VM that failed.
- **Getting logs out of a VM** takes three pieces: a **Log Analytics
  workspace** (the store), a **data collection rule** (what to collect and
  where to send it) and the **Azure Monitor Agent** (a VM extension that reads
  the logs and ships them). The agent signs in with the VM's
  **system-assigned managed identity**, its own account in Entra ID, so no key
  sits on the VM. The AWS counterpart is an instance profile plus the
  CloudWatch agent.
- **Syslog facility and level:** every syslog line says who wrote it
  (`daemon` = services) and how serious it is (`debug` up to `emerg`). The DCR
  keeps a facility's lines at a chosen level *and above*. systemd's "Stopped"
  line is `daemon` at `info`.
- **A log alert** runs a KQL query on a schedule and fires when the result
  crosses a line, here "more than 0 rows". **Stateful** (auto-resolve on) means
  one alert per problem, resolved when the condition clears; **stateless**
  raises a new alert on every run that matches.

## Architecture

![Lab 10 architecture as built: load balancer and two VMs, a platform metric feeding a metric alert, an agent and DCR feeding a workspace and a log alert, both alerts calling one action group](../../assets/work/azure-labs/10-monitoring-alerts/architecture.png)

*Figure 10.2: Lab 10 as built, drawn as a reference architecture: the metric path (a state) and the log path (an event) meeting at one action group, with the configuration and validation results. Source: [`diagrams/architecture.drawio`](https://github.com/noble-antwi/az-104-labs/blob/master/10-monitoring-alerts/diagrams/architecture.drawio), generated by [`scripts/diagrams/lab10_drawio.py`](https://github.com/noble-antwi/az-104-labs/blob/master/scripts/diagrams/lab10_drawio.py).*

## What gets built

| Resource | Settings | Built with |
|---|---|---|
| `rg-lab-monitor` | East US | Bicep |
| `vnet-lab-monitor`, `snet-web`, `nsg-web` | `10.100.0.0/16`, `10.100.1.0/24`, allow 80 from Internet | Bicep |
| `vm-web-01`, `vm-web-02` | `10.100.1.4` zone 1, `10.100.1.5` zone 2, B2ats_v2, Ubuntu 24.04, no public IP, system-assigned identity, `lab-web.service` on 80 | Bicep (cloud-init) |
| `lb-web`, `pip-lb-web` | lab 09's load balancer, plus outbound rule `out-web` so the VMs can reach Azure Monitor | Bicep |
| `ag-lab-oncall` | Global, display name `lab-oncall`, one email, common alert schema | Portal |
| `alert-lb-probe-down` | Health Probe Status, Average, less than 100, split by Backend IP Address, every 1 min over 1 min, Sev 1, auto-resolve | Portal |
| `law-lab-monitor` | Log Analytics, pay as you go, 30 days | Portal |
| `dcr-lab-syslog` + Azure Monitor Agent | Linux syslog, `daemon` at Info and above, both VMs, to `law-lab-monitor` | Portal |
| `alert-lab-web-stopped` | Query for systemd's "Stopped lab-web" line, more than 0 rows, split by Computer, every 1 min over 5 min, Sev 2, scope `rg-lab-monitor` | Portal |
| All of the monitoring | Rebuilt as code: [`bicep/monitoring.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/10-monitoring-alerts/bicep/monitoring.bicep) | Bicep (what-if) |

## Build it

### 1. The website (Bicep)

From `10-monitoring-alerts\bicep`:

```powershell
az deployment sub create -l eastus -n lab10-base -f main.bicep -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)"
```

`Succeeded`, and the site answered through the load balancer (Figure 10.3).

![curl through the load balancer answered by vm-web-02](../../assets/work/azure-labs/10-monitoring-alerts/10-01-groundwork-curl.png)

*Figure 10.3: The groundwork works: a request through the load balancer is answered by vm-web-02.*

Neither VM has a public IP of its own (Figure 10.4). The VM list still shows
one, the load balancer's (Figure 10.5): it is the address the VMs use on the way
*out*, through the outbound rule. The VM page shows only an address attached to
the VM's own network card.

![vm-web-01 overview with no public IP](../../assets/work/azure-labs/10-monitoring-alerts/10-02-vm-no-public-ip.png)

*Figure 10.4: vm-web-01 has a private address only.*

![The VM list showing the load balancer's address for both VMs](../../assets/work/azure-labs/10-monitoring-alerts/10-03-vm-list-lb-ip.png)

*Figure 10.5: The VM list shows the same public address for both VMs: the load balancer's outbound address (blurred).*

### 2. Register the monitoring providers

The first try at the action group failed: the subscription was not registered
for `microsoft.insights` (Figure 10.6). Registering it, and
`Microsoft.AlertsManagement` for the next step, fixed it (Figure 10.7).
Registering is free and creates nothing.

```powershell
az provider register --namespace microsoft.insights --wait
az provider register --namespace Microsoft.AlertsManagement --wait
```

![Failed to create action group: subscription not registered for microsoft.insights](../../assets/work/azure-labs/10-monitoring-alerts/10-04-provider-not-registered.png)

*Figure 10.6: "The subscription is not registered to use namespace 'microsoft.insights'."*

![Both providers Registered](../../assets/work/azure-labs/10-monitoring-alerts/10-05-provider-registered.png)

*Figure 10.7: Both providers registered.*

### 3. The action group (portal)

Monitor > Alerts > Action groups > Create. Region **Global** means any Azure
region can send the notification, so a regional outage does not silence it
(Figure 10.8). One email receiver, with the **common alert schema** on, so
every alert type sends the same layout (Figure 10.9).

![Action group basics](../../assets/work/azure-labs/10-monitoring-alerts/10-06-action-group-basics.png)

*Figure 10.8: Basics: `rg-lab-monitor`, Global, `ag-lab-oncall`, display name `lab-oncall` (12 characters at most).*

![Email receiver with the common alert schema on](../../assets/work/azure-labs/10-monitoring-alerts/10-07-action-group-email.png)

*Figure 10.9: One email receiver (blurred), common alert schema on.*

Azure emailed straight away: "you have been added to lab-oncall". The receiver
shows **Verified** (Figure 10.10). The email lets a person know they are on an
alert list, and unsubscribe.

![Action group overview with the email verified](../../assets/work/azure-labs/10-monitoring-alerts/10-08-action-group-verified.png)

*Figure 10.10: `ag-lab-oncall` created, email receiver verified.*

### 4. The metric alert (portal)

Monitor > Alerts > Create > Alert rule. Scope: the load balancer, not the
subscription (Figure 10.11).

![Scope set to lb-web](../../assets/work/azure-labs/10-monitoring-alerts/10-09-alert-scope.png)

*Figure 10.11: Scope: `lb-web`.*

Condition: Health Probe Status, static, Average, less than **100** (the portal
suggested 90), split by **Backend IP Address** with all future values (Figure
10.12). Splitting makes two series, one per VM, so the price shown went from
$0.10 to $0.20 a month. Check every 1 minute; the lookback defaulted to 5
minutes and was set to **1 minute** (Figure 10.13).

![Condition: Health Probe Status less than 100, split by Backend IP Address](../../assets/work/azure-labs/10-monitoring-alerts/10-10-alert-condition.png)

*Figure 10.12: The condition, split by backend VM.*

![Split by dimension and evaluation settings](../../assets/work/azure-labs/10-monitoring-alerts/10-11-alert-evaluation.png)

*Figure 10.13: Evaluation, shown before the lookback was changed from 5 minutes to 1.*

![Action group attached to the rule](../../assets/work/azure-labs/10-monitoring-alerts/10-12-alert-actions.png)

*Figure 10.14: Actions: `ag-lab-oncall`. Details: Sev 1, `alert-lb-probe-down`, auto-resolve on.*

### 5. The log pipeline (portal)

Search > Log Analytics workspaces > Create: `law-lab-monitor` in
`rg-lab-monitor`, East US (Figure 10.15). It starts with only the built-in
tables; a `Syslog` table appears when the first logs arrive.

![law-lab-monitor overview](../../assets/work/azure-labs/10-monitoring-alerts/10-21-workspace-overview.png)

*Figure 10.15: The workspace, pay as you go.*

Monitor > Data Collection Rules > Create: `dcr-lab-syslog`, Linux, with both
VMs as resources (Figure 10.16). Adding a VM to a DCR also installs the Azure
Monitor Agent on it. Data source: Linux Syslog, every facility set to None
except `LOG_DAEMON` at `LOG_INFO` (Figure 10.17); destination:
`law-lab-monitor` (Figure 10.18).

![DCR resources: vm-web-01 and vm-web-02](../../assets/work/azure-labs/10-monitoring-alerts/10-22-dcr-resources.png)

*Figure 10.16: Both VMs added to the rule.*

![Syslog facilities: only LOG_DAEMON at LOG_INFO](../../assets/work/azure-labs/10-monitoring-alerts/10-23-dcr-syslog-facilities.png)

*Figure 10.17: Only service messages (`daemon`), at Info and above.*

![Destination law-lab-monitor](../../assets/work/azure-labs/10-monitoring-alerts/10-24-dcr-destination.png)

*Figure 10.18: The destination workspace.*

The DCR was created at 02:48:38 UTC on 21 Dec and the first syslog row arrived
at 02:49:26, about 50 seconds later. In the first 9 minutes about 620 rows came
in, and few were the ones wanted (Figure 10.19): per VM, about 240 were the
agent logging its own heartbeat (`MetricsExtension`) and about 200 were
lab-web logging every health probe request (`python3`, one every 5 seconds).
Only 38 per VM came from `systemd`. The query the alert will use found nothing
yet (Figure 10.20), since lab-web had not stopped since the agent arrived.

![Syslog rows by computer and program](../../assets/work/azure-labs/10-monitoring-alerts/10-25-syslog-by-process.png)

*Figure 10.19: `Syslog | summarize rows = count() by Computer, ProcessName`: most rows are monitoring traffic, not events.*

![The Stopped lab-web query, no results yet](../../assets/work/azure-labs/10-monitoring-alerts/10-26-stopped-query-empty.png)

*Figure 10.20: The alert's query before any stop: no rows.*

### 6. The log alert (portal)

Monitor > Alerts > Create > Alert rule, signal **Custom log search**, query
type **Aggregated logs** (Figure 10.21):

```kql
Syslog
| where ProcessName == "systemd" and SyslogMessage has "Stopped lab-web"
```

Table rows, Count, granularity 5 minutes; split by `Computer` with all future
values (there were no values yet, Figure 10.22); greater than 0, every 1 minute
(Figure 10.23). Actions `ag-lab-oncall`; Sev 2, `alert-lab-web-stopped`;
identity Default. The scope ended up as the resource group rather than the
workspace. That still works: a **resource-context** query reads the logs about
the resources in that group, and the syslog rows belong to the VMs.

![Custom log search with the query](../../assets/work/azure-labs/10-monitoring-alerts/10-27-log-alert-query.png)

*Figure 10.21: The query, Aggregated logs.*

![Split by Computer, include all future values](../../assets/work/azure-labs/10-monitoring-alerts/10-28-log-alert-split.png)

*Figure 10.22: Split by `Computer`; no values exist until the first match.*

![Greater than 0, every 1 minute](../../assets/work/azure-labs/10-monitoring-alerts/10-29-log-alert-logic.png)

*Figure 10.23: More than 0 rows, checked every minute.*

**Automatically resolve alerts** sits under Details > Advanced options, which
stayed collapsed: the rule was created **stateless**. That turned into a test of
its own.

## Test it

### Fire: stop the website on vm-web-01

The VMs have no public IP, so the break goes in through Run Command, which
reaches the VM through the Azure VM agent:

```powershell
az vm run-command invoke -g rg-lab-monitor -n vm-web-01 --command-id RunShellScript --scripts "date -u +%H:%M:%S; systemctl stop lab-web; systemctl is-active lab-web" --query "value[0].message" -o tsv
```

![lab-web stopped at 22:15:52 UTC](../../assets/work/azure-labs/10-monitoring-alerts/10-13-stop-lab-web.png)

*Figure 10.24: lab-web stopped at 22:15:52 UTC.*

The VM still reports **Running** (Figure 10.25): only one program inside it
stopped. That is the failure this lab is about, invisible in the VM's own
status.

![vm-web-01 still Running](../../assets/work/azure-labs/10-monitoring-alerts/10-14-vm-still-running.png)

*Figure 10.25: After the break, both VMs still show Running.*

The alert fired at 22:18:21 UTC, naming `10.100.1.4` (Figures 10.26 and 10.27),
and the email arrived the same minute (Figure 10.28).

![Alert list with alert-lb-probe-down fired](../../assets/work/azure-labs/10-monitoring-alerts/10-15-alert-fired-list.png)

*Figure 10.26: `alert-lb-probe-down` fired, Sev 1 on `lb-web`.*

![Why did this alert fire: 10.100.1.4 at 66.67](../../assets/work/azure-labs/10-monitoring-alerts/10-16-alert-fired-detail.png)

*Figure 10.27: The alert names the failed VM, `10.100.1.4`, and the first value below the line (66.67).*

![The Fired email](../../assets/work/azure-labs/10-monitoring-alerts/10-17-fired-email.png)

*Figure 10.28: The Fired email, in the common alert schema.*

### Resolve: start it again

The same Run Command with `systemctl start`, accepted at 22:27:44 and finished
22:27:55 UTC. The Resolved email came at 22:33:14 (Figure 10.29). The alert
chart shows the full outage (Figure 10.30), and the load balancer's own metric
chart shows vm-web-01 dropping to 0 and coming back (Figure 10.31).

![The Resolved email](../../assets/work/azure-labs/10-monitoring-alerts/10-18-resolved-email.png)

*Figure 10.29: The Resolved email, 22:33:14 UTC.*

![The alert chart with the outage and recovery](../../assets/work/azure-labs/10-monitoring-alerts/10-19-resolved-detail.png)

*Figure 10.30: The alert's chart: 100, down to 0, back to 100.*

![lb-web Metrics: Health Probe Status split by Backend IP Address](../../assets/work/azure-labs/10-monitoring-alerts/10-20-probe-metric-chart.png)

*Figure 10.31: lb-web > Metrics, Health Probe Status split by Backend IP Address: `10.100.1.4` drops to 0 and recovers; `10.100.1.5` stays at 100.*

### The timeline

| Event (20 Dec 2026, UTC) | Time | From the change |
|---|---|---|
| lab-web stopped | 22:15:52 | 0 |
| Probe metric for 10.100.1.4 | 66.67 in the 22:16 minute, 0 from 22:17 | |
| Alert fired | 22:18:21 | **2 min 29 s** |
| Fired email | 22:18 | about 2½ min |
| lab-web started | about 22:27:55 | 0 |
| Probe metric back | 70.83 in the 22:28 minute, 100 from 22:29 | |
| Resolved email | 22:33:14 | **about 5 min 20 s** |

### Stateless: one failure, four alerts

lab-web stopped on vm-web-01 again (03:21:11 UTC, 21 Dec), with the log alert
still stateless. The "Stopped" line reached the workspace at 03:22:56, 1 min 45
s after it was written. The metric alert fired at 03:24:31 and the log alert at
03:24:32, then again at 03:24:58, 03:26:23 and 03:26:53 (Figures 10.32 and
10.33). The rule looks back 5 minutes and runs every minute, so the same single
line was found on several runs, and a stateless rule raises a new alert each
time. It never resolves them either: they had to be closed by hand.

![Two Fired:Sev2 emails for the same stop](../../assets/work/azure-labs/10-monitoring-alerts/10-30-stateless-duplicate-emails.png)

*Figure 10.32: Duplicate Fired emails for one stop.*

![Four alert-lab-web-stopped alerts and one probe alert](../../assets/work/azure-labs/10-monitoring-alerts/10-31-stateless-four-alerts.png)

*Figure 10.33: One failure: four log alerts (Sev 2) and one metric alert (Sev 1).*

### Stateful: does it stay fired?

Auto-resolve switched on (03:31 UTC), lab-web started (03:31:55), then stopped
once more at 03:46:10 and **left down**. One log alert this time, fired at
03:48:59; the metric alert at 03:49:30. The "Stopped" line is in the workspace
(Figure 10.34).

![The Stopped lab-web.service line in Syslog](../../assets/work/azure-labs/10-monitoring-alerts/10-32-stopped-line-found.png)

*Figure 10.34: systemd's line, `Stopped lab-web.service - Lab 10 web page.`, from vm-web-01.*

At 04:01:56 the log alert **resolved, with lab-web still stopped** (Figure
10.35). The probe chart shows `10.100.1.4` still at 0 (Figure 10.36), and the
metric alert stayed fired.

![Resolved:Sev2 email while the site was down](../../assets/work/azure-labs/10-monitoring-alerts/10-33-log-alert-resolved-while-down.png)

*Figure 10.35: The log alert's Resolved email, 04:01:56 UTC, sent during the outage.*

![Probe chart with vm-web-01 still at 0](../../assets/work/azure-labs/10-monitoring-alerts/10-34-probe-chart-still-down.png)

*Figure 10.36: The same moment on the probe chart: vm-web-01 still down.*

| Run (21 Dec, UTC) | Stop | Metric alert fired | Log alert fired | Log alert resolved |
|---|---|---|---|---|
| Stateless | 03:21:11 | 03:24:31 (3 min 20 s) | 03:24:32, then 3 more | never (closed by hand) |
| Stateful, left down | 03:46:14 | 03:49:30 (3 min 16 s) | 03:48:59 (2 min 45 s) | **04:01:56, site still down** |

## What I found

1. **Prediction 1 was half right.** The 1-minute check is part of the delay but
   not all of it. A metric alert waits for the minute to finish, then for the
   metric to land in the store (about a minute), then for the next evaluation.
   With the fastest settings, that is 2 to 3 minutes. The load balancer had
   already routed around the failure within seconds: **the system heals long
   before a person is told**.
2. **Prediction 2 was right.** Resolving took about twice as long as firing. A
   metric alert resolves only after the condition has been false for **three
   evaluations in a row**: here the 22:29, 22:30 and 22:31 points, then the
   same ingestion delay. Firing needs one bad point; resolving needs three good
   ones, so a flapping service does not send a stream of fire and resolve
   emails.
3. **The action group is not the slow part.** The email arrived in the same
   minute the alert fired. The delay is all on the detection side.
4. **A VM's status cannot see this failure.** It stayed Running throughout. Only
   a check against the service itself (the probe) noticed.
5. **Metric or log, neither was reliably faster.** Across three runs both kinds
   fired 2½ to 3½ minutes after the stop. The log alert carries its own delay,
   about 1¾ minutes for the line to reach the workspace, but evaluates on a
   1-minute cycle that can catch up.
6. **Stateless log alerts multiply.** One stop gave four alerts and duplicate
   emails, because a 5-minute window re-reads the same line on each 1-minute
   run. None of them ever resolved: noise that needs a person to clean up.
   Auto-resolve (stateful) cut it to one alert per problem.
7. **Prediction 4 was wrong, and this is the main lesson.** The log alert
   watched an **event**, a single "Stopped" line. Once that line aged out of the
   5-minute window the query found nothing, and about 10 minutes later the alert
   resolved while the site was still down. The metric alert watched a
   **state** (is the probe answering now?) and stayed fired. An alert on an
   event says something *happened*; it cannot say it is *still happening*. For
   outages, alert on a state, or query for the *absence* of a healthy signal.
8. **Collecting logs is mostly collecting noise.** "Service messages at Info"
   sounds narrow, yet about 90% of the rows were monitoring traffic: the agent's
   heartbeat and the health probe's own requests. The probe requests are noise
   for this alert but exactly the healthy signal a state-based log query would
   count.

## Rebuild it as code

[`bicep/monitoring.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/10-monitoring-alerts/bicep/monitoring.bicep) describes all the monitoring
built in the portal: the action group, both alert rules, the workspace, the
DCR, the agent on each VM and the DCR links. It deploys into the existing group
on top of the groundwork. The email address is a parameter, never stored in the
file. Two things the portal did silently are explicit in code: the **agent
extension** (the portal installs it when a VM joins a DCR) and the **DCR
association** (the link that lets the agent send data).

```powershell
az deployment group what-if -g rg-lab-monitor -f monitoring.bicep -p alertEmail=<address>
```

What-if against the portal build: nothing to create and nothing to delete.
Seven resources show **Modify**, and every difference is a name or a tag, not a
setting:

| Resource | Difference |
|---|---|
| Action group | receiver name `notify-noble_-EmailAction-` (portal) vs `notify-noble` |
| DCR | portal's generated names `sysLogsDataSource--1469397783`, `la--718594179` vs `daemon-info`, `law` |
| Metric alert | criterion name `Metric1` vs `probe-below-100`; fields the portal fills in itself |
| Agent extensions | automatic upgrade set explicitly |
| All monitoring resources | the lab tags, which the portal forms did not set |

The DCR associations show **NoChange**.

## Not covered

- **A state-based log alert:** a query that lists each computer from
  `Heartbeat` and counts lab-web's own request lines, alerting when a computer
  has none. Planned for a later run of this lab.
- Dynamic thresholds (they need about 3 days of history), alert processing rules
  (suppressing alerts during maintenance), and SMS, webhook or Logic App
  actions.

## Cost

Under two dollars: two small VMs, a Standard load balancer and public IP for
about a day across the build and test sessions, plus disks. The monitoring
itself was close to free: platform metrics cost nothing, the metric alert is
$0.10 a month per series, the log alert about $3 a month at a 1-minute
frequency (pro-rated over a day), and a few MB of syslog at about $2.30 a GB.
The rebuild was checked with what-if, which is free.

## Teardown

Deleted 21 Dec 2026, straight after the what-if. One resource group held
everything, so one command removed it all:

```powershell
az group delete -n rg-lab-monitor --yes --no-wait
```
