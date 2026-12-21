---
title: "Load balancer failover"
n: 9
folder: "09-load-balancer-failover"
motion: "lb-failover-flow"
motionAlt: "A customer's requests through a load balancer to two VMs: one VM's web service stops, the probe pulls it out, it comes back, then an NSG blocks customers while the probe still says healthy"
motionCaption: "The tests in six steps, 8 seconds each, captioned at the top as they happen; the tracker along the bottom shows which step is playing. The times in the terminal are the lab's real curl output. To go at your own pace, open the stills below or watch the video."
figure: "9.1"
hasVertical: true
---
<details>
<summary><b>Read it step by step (stills of Figure 9.1)</b></summary>

![Step 1](../../assets/work/azure-labs/09-load-balancer-failover/steps/step-1.png)

*Figure 9.1, step 1: both VMs pass the probe; two requests are hashed to different VMs.*

![Step 2](../../assets/work/azure-labs/09-load-balancer-failover/steps/step-2.png)

*Figure 9.1, step 2: lab-web stopped on vm-web-01. The pool still lists it, so a request hashed to it gets no reply.*

![Step 3](../../assets/work/azure-labs/09-load-balancer-failover/steps/step-3.png)

*Figure 9.1, step 3: the next probe gets no answer, vm-web-01 leaves the pool, and every request goes to vm-web-02.*

![Step 4](../../assets/work/azure-labs/09-load-balancer-failover/steps/step-4.png)

*Figure 9.1, step 4: lab-web is running again, but vm-web-01 gets no traffic until a probe passes.*

![Step 5](../../assets/work/azure-labs/09-load-balancer-failover/steps/step-5.png)

*Figure 9.1, step 5: the probe gets 200 OK and vm-web-01 is back in rotation, with no request lost.*

![Step 6](../../assets/work/azure-labs/09-load-balancer-failover/steps/step-6.png)

*Figure 9.1, step 6: an NSG deny stops customers at the subnet, while the probe, from the AzureLoadBalancer tag, still reports both VMs healthy.*

</details>

> **Intent:** Put two VMs behind a load balancer, stop the website on one, and measure how the health probe takes it out of rotation and puts it back.

> **Status:** done (12 Dec 2026). Network and VMs deployed from Bicep, load balancer built in the portal, load balancer rebuilt in Bicep and checked with what-if, everything torn down 12 Dec 2026.

> **Method:** the VNet, NSG and VMs are groundwork from labs 03 to 08, so they came from Bicep. The load balancer is the new part, so it was built by hand first.

## What this lab is

A **load balancer** gives many servers one public address. Customers only
ever see that address; behind it, the load balancer spreads new connections
across the healthy servers. A **health probe** keeps asking each server "are
you alive?", and a server that stops answering is taken out of rotation.

Biira Bank's two web VMs sit in **different availability zones** (separate
datacenters in East US), with **no public IP**: the load balancer is the only
way in. The question is what customers see when one VM's website dies, and
how fast the load balancer reacts.

## Questions

1. **If I curl the load balancer 6 times, which VM answers?**
2. **Stop the website on vm-web-01 (the VM stays on): what happens, and how fast?**
3. **Start it again: how fast does vm-web-01 get traffic back, and does anyone see a failure?**
4. **Break it: an NSG rule denies port 80 from the Internet. What do customers get, and what does the health probe show?**

### Predictions (written before testing)

| # | My prediction | What actually happened |
|---|---|---|
| 1 | You cannot tell which VM answers: traffic is spread across the back end. | **Half right.** It is spread across both, but each page names its VM: `02, 01, 01, 01, 02, 01` (Figure 9.10). Not round robin: three 01s in a row. |
| 2 | vm-web-01 stops serving instantly. | **Half right.** It stopped serving at once, but the load balancer did not know yet: 2 requests got no reply for about 4 seconds, until the next probe failed. After that every request went to vm-web-02 (Figures 9.11, 9.12). The website never went down. |
| 3 | Back within 5 seconds, no failures. | **Right.** Started 21:10:19 UTC, first reply from vm-web-01 at 21:10:25, no failed requests (Figures 9.13, 9.14). |
| 4 | Customers time out; the probe still shows healthy. | **Right.** Every request timed out for 75 seconds while the Health Probe Status metric stayed at 100 for both VMs (Figures 9.16, 9.17). |

## Key ideas, from zero

| Term | Plain meaning |
|---|---|
| **Load balancer (Standard, public)** | A layer 4 (TCP/UDP) traffic splitter with a public IP. Standard is the current SKU: zone-redundant, secure by default (nothing gets in unless an NSG allows it). |
| **Frontend IP** | The address customers use (`pip-lb-web`). One address in front of many VMs. |
| **Backend pool** | The VMs that can receive traffic. **NIC-based** (used here) points at each VM's network card; **IP-based** points at bare addresses, which suits adding them before the VMs exist. |
| **Health probe** | A check the load balancer sends to every pool member on a timer. **HTTP** wants a `200 OK` for a path; **TCP** only wants the port to accept a connection. |
| **Interval and threshold** | Probe every 5 seconds; threshold 1 means one failed probe takes a VM out and one good probe brings it back. |
| **Load-balancing rule** | Ties it together: frontend port 80 → pool port 80, using the probe to decide who is eligible. |
| **5-tuple hash** | How a new connection picks a VM: a hash of source IP, source port, destination IP, destination port and protocol. Every curl uses a new source port, so the pick looks random and evens out over many requests. |
| **Session persistence** | Pin a client to one VM (by client IP, or IP and protocol). None here. |
| **Outbound SNAT** | Whether the rule also gives the VMs internet access on the way out. The recommended setting is no: use outbound rules or a NAT gateway for that. |
| **AzureLoadBalancer tag** | The address the probe comes from. NSG default rule 65001 allows it, separate from customer traffic. |

## Architecture

![Lab 09 architecture as built: load balancer with frontend, rule, probe and pool, in front of two VMs in zones 1 and 2](../../assets/work/azure-labs/09-load-balancer-failover/architecture.png)

*Figure 9.2: Lab 09 as built, drawn as a reference architecture: scope boundaries from subscription down to availability zone, numbered flow explained in the legend, the load balancer configuration, and the validation results. Source: [`diagrams/architecture.drawio`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/diagrams/architecture.drawio), generated by [`scripts/diagrams/lab09_drawio.py`](https://github.com/noble-antwi/az-104-labs/blob/master/scripts/diagrams/lab09_drawio.py). The plan drawn before building is kept as [`architecture-plan.png`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/diagrams/architecture-plan.png).*

## What gets built

| Item | Setting | Built with |
|---|---|---|
| `rg-lab-lb` | East US | Bicep ([`main.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/bicep/main.bicep)) |
| `vnet-lab-lb` | 10.90.0.0/16, `snet-web` 10.90.1.0/24, private subnet on | Bicep ([`web.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/bicep/web.bicep)) |
| `nsg-web` | on the subnet: 100 allow TCP 80 from Internet | Bicep |
| `vm-web-01`, `vm-web-02` | `10.90.1.4` zone 1, `10.90.1.5` zone 2, B2ats_v2, Ubuntu 24.04, **no public IP**, `lab-web.service` serving "hello from &lt;name&gt;" on 80, shutdown at 01:00 | Bicep (cloud-init) |
| `lb-web` | Standard, public, regional | portal |
| `fe-web` + `pip-lb-web` | Standard static public IP, zone-redundant | portal |
| `pool-web` | NIC-based: both VMs | portal |
| `probe-http` | HTTP 80, path `/`, every 5 s, threshold 1 | portal |
| `rule-http` | TCP 80 → 80, no persistence, idle 4 min, TCP reset on, outbound SNAT off | portal |
| Rebuild | the whole load balancer | Bicep ([`lb.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/bicep/lb.bicep)) |

## Build it

### 1. Network and VMs (Bicep)

```powershell
cd 09-load-balancer-failover\bicep
az deployment sub create -l eastus -n lab09-base -f main.bicep `
  -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)"
```

Deployed in 43 seconds. Each VM's page was checked from inside the VM with
`az vm run-command invoke` (runs a script on the VM through Azure, no SSH):
`hello from vm-web-01 (10.90.1.4, zone 1)` and the same for vm-web-02.

### 2. The load balancer (portal)

**Load balancers → + Create**, tab by tab.

![Basics](../../assets/work/azure-labs/09-load-balancer-failover/09-01-lb-basics.png)

*Figure 9.3: Basics. SKU Standard, type Public, tier Regional. Gateway is a different product, for chaining network appliances.*

![Frontend](../../assets/work/azure-labs/09-load-balancer-failover/09-02-lb-frontend.png)

*Figure 9.4: Frontend `fe-web` with a new public IP `pip-lb-web`, zone-redundant, as lab 08 taught: East US refuses a Standard public IP with no zone.*

![Backend pool](../../assets/work/azure-labs/09-load-balancer-failover/09-03-lb-backend-pool.png)

*Figure 9.5: `pool-web` in `vnet-lab-lb`, NIC-based, with both VMs' `ipconfig1`. The portal fixed the choice to NIC here.*

![Rule, top](../../assets/work/azure-labs/09-load-balancer-failover/09-04-lb-rule-top.png)

*Figure 9.6: `rule-http`: `fe-web` → `pool-web`, TCP 80 → 80, a new HTTP probe `probe-http`, no session persistence. The form says it plainly: only instances the probe considers healthy receive **new** traffic.*

![Rule, bottom](../../assets/work/azure-labs/09-load-balancer-failover/09-05-lb-rule-bottom.png)

*Figure 9.7: Idle timeout 4 minutes, TCP reset on, floating IP off, and the recommended outbound SNAT setting.*

![Inbound rules](../../assets/work/azure-labs/09-load-balancer-failover/09-06-lb-inbound-rules.png)

*Figure 9.8: The finished inbound rules tab. No inbound NAT rules and no outbound rules.*

![Deployed](../../assets/work/azure-labs/09-load-balancer-failover/09-07-lb-deployed.png)

*Figure 9.9: Deployed. The two `NicUpdate` lines are Azure writing pool membership onto each VM's network card: that is what NIC-based means.*

## Test it

The frontend IP goes into a variable, so it never appears on screen:

```powershell
$ip = az network public-ip show -g rg-lab-lb -n pip-lb-web --query ipAddress -o tsv
1..6 | ForEach-Object { curl.exe -s "http://$ip" }
```

![Six curls](../../assets/work/azure-labs/09-load-balancer-failover/09-08-six-curls.png)

*Figure 9.10: Six requests, both VMs answering: 02, 01, 01, 01, 02, 01. The 5-tuple hash, not turns.*

### Failover: stop the website on vm-web-01

Terminal 1 runs a request every half second, with UTC timestamps and
`--- no reply ---` for a 2 second timeout:

```powershell
while ($true) { $t = (Get-Date).ToUniversalTime().ToString('HH:mm:ss'); $r = curl.exe -s -m 2 "http://$ip"; if (-not $r) { $r = '--- no reply ---' }; "$t  $r"; Start-Sleep -Milliseconds 500 }
```

Terminal 2 stops the service and prints the VM's clock at that moment:

```powershell
az vm run-command invoke -g rg-lab-lb -n vm-web-01 --command-id RunShellScript `
  --scripts "echo stopped at; date -u +%T; systemctl stop lab-web" --query "value[0].message" -o tsv
```

![Stop](../../assets/work/azure-labs/09-load-balancer-failover/09-09-stop-lab-web.png)

*Figure 9.11: lab-web stopped at 21:04:28 UTC. The VM itself stays running.*

![Failover loop](../../assets/work/azure-labs/09-load-balancer-failover/09-10-failover-loop.png)

*Figure 9.12: Mixed replies until 21:04:27, two `no reply` lines (21:04:27, 21:04:30), then only vm-web-02 from 21:04:32 on.*

| Time (UTC) | What happened |
|---|---|
| up to 21:04:27 | both VMs answering |
| 21:04:28 | lab-web stopped on vm-web-01 |
| 21:04:27 to 21:04:30 | 2 requests hashed to vm-web-01: no reply (laptop and VM clocks differ by about a second) |
| 21:04:32 on | only vm-web-02: vm-web-01 is out of the pool |

### Recovery: start it again

Same loop, `systemctl start lab-web` in terminal 2.

![Start](../../assets/work/azure-labs/09-load-balancer-failover/09-11-start-lab-web.png)

*Figure 9.13: lab-web started at 21:10:19 UTC.*

![Recovery loop](../../assets/work/azure-labs/09-load-balancer-failover/09-12-recovery-loop.png)

*Figure 9.14: Only vm-web-02 until 21:10:25, then vm-web-01 appears again. No failed request.*

Recovery is clean because the load balancer adds a VM back only **after** a
probe has passed, so no customer is sent to a half-started service. Failure
is not clean because traffic keeps flowing to a VM **until** a probe fails.

### The same outage, seen by Azure

**lb-web → Metrics → Health Probe Status**, average, split by backend IP.

![Health probe metric](../../assets/work/azure-labs/09-load-balancer-failover/09-13-health-probe-metric.png)

*Figure 9.15: 10.90.1.5 flat at 100; 10.90.1.4 drops to 0 at 3:04 PM and recovers at 3:10 PM (local time, UTC−6). The slopes are the one-minute averaging, not a gradual failure. 68.94 is its average over the 30 minutes.*

## Break it

The trap: both VMs healthy, customers blocked anyway.
**nsg-web → Inbound security rules → `allow-http-internet`**, Action
**Deny**, then the curl loop.

![NSG deny](../../assets/work/azure-labs/09-load-balancer-failover/09-14-nsg-rule-deny.png)

*Figure 9.16: Rule 100 set to Deny. Default rule 65001, AllowAzureLoadBalancerInBound, is untouched.*

![NSG loop](../../assets/work/azure-labs/09-load-balancer-failover/09-15-nsg-deny-loop.png)

*Figure 9.17: Every request timed out from 21:37:19 to 21:38:33; both VMs answered again within seconds of setting the rule back to Allow.*

![Allow again](../../assets/work/azure-labs/09-load-balancer-failover/09-16-nsg-rule-allow-again.png)

*Figure 9.18: The rule back on Allow.*

The Health Probe Status for those minutes, read with
`az monitor metrics list --metric DipAvailability`: **100 for both VMs**
the whole time. The probe comes from the **AzureLoadBalancer** service tag,
let in by rule 65001, so a rule about the **Internet** never touches it.
"Healthy" in the portal means the probe can reach the VM, not that a
customer can.

## Rebuild it as code

[`lb.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/bicep/lb.bicep) builds the load balancer, turned on by a switch in
[`main.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/bicep/main.bicep):

| Portal step | Bicep | Note |
|---|---|---|
| Public IP, zone-redundant | `zones: ['1', '2', '3']` | Standard SKU, static |
| Frontend, pool, probe, rule | one `loadBalancers` resource, children inline | the rule points at the others by id |
| HTTP probe, 5 s, threshold 1 | `probeThreshold: 1`, `intervalInSeconds: 5` | |
| Recommended outbound SNAT | `disableOutboundSnat: true` | the portal wording hides the real setting |
| Backend pool by NIC | `loadBalancerBackendAddressPools` **on each NIC** in [`web.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/09-load-balancer-failover/bicep/web.bicep) | see below |

**The trap avoided.** A NIC-based pool is stored on the NICs, not on the load
balancer (the `NicUpdate` lines in Figure 9.9). If `web.bicep` declared the
NICs without the pool, redeploying it would quietly take both VMs out of
rotation. So the NICs take the pool id as a parameter, and the load balancer
module runs first.

```powershell
az deployment sub create -l eastus -n lab09-full -f main.bicep `
  -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)" buildLoadBalancer=true
```

**Result (12 Dec 2026):** checked with `az deployment sub what-if` against the
live, hand-built lab before teardown. Nothing to create or delete. VMs, VNet
and NSG showed NoChange; the load balancer, public IP and NICs showed only
cosmetic changes (tags added, zones listed in a different order, settings
Azure fills in by default). The NICs kept their pool membership. Not
deployed for real, because it would have rebuilt exactly what was there.

## What I found

- **Spread, not turns.** A Standard load balancer hashes each new connection;
  a run of the same VM is normal.
- **Failover is automatic, not instant.** Requests kept going to the dead VM
  until the next probe failed: about 4 seconds, 2 lost requests. Worst case
  is roughly interval × threshold.
- **Recovery costs nothing.** A VM gets traffic only after a probe passes.
- **The website stayed up.** One VM in another zone carried everything.
- **Healthy is not reachable.** The probe has its own path through the NSG,
  so watch the probe and also test from outside, as a customer would.
- **NIC-based pools live on the NICs**, which matters for any redeploy.

The sentence to keep: *the probe decides who gets new connections, and it
only knows what it can see on its own path.*

## Not covered

Outbound rules and NAT gateway (outbound internet for the VMs), inbound NAT
rules (SSH to one VM through the load balancer), internal load balancers,
cross-region (global tier), Application Gateway (layer 7, path routing, WAF),
virtual machine scale sets with autoscale, and alert rules on the probe
metric (lab 10).

## Cost

About a dollar: two small VMs for a few hours across the build and test
sessions, a Standard load balancer and public IP for a few hours (a few
cents an hour), and disks. The rebuild was checked with what-if, which is
free.

## Teardown

Deleted 12 Dec 2026, straight after the what-if:

```powershell
az group delete -n rg-lab-lb --yes --no-wait
```
