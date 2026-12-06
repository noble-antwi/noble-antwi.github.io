---
title: "Three-tier virtual network"
n: 7
folder: "07-three-tier-vnet"
motion: "three-tier-flow"
motionAlt: "Eight test requests through three subnet NSGs, with the deciding rule lit up each time"
motionCaption: "Eight test requests, each captioned at the top as it happens. The NSG rule that decides each one lights up in its subnet's rule list."
figure: "7.1"
hasVertical: true
---
> **Intent:** Build a three-tier VNet with subnets and NSGs, and answer: does a subnet NSG filter traffic between two VMs inside that same subnet?

> **Status:** done (26 to 28 Nov 2026). Network and NSGs built in the portal, test VMs deployed from Bicep, network rebuilt in Bicep, everything torn down 28 Nov 2026.

> **Method:** the network is the new part, so it was built by hand. The four VMs are groundwork from labs 03 and 06, so they came from Bicep.

## What this lab is

A **three-tier** design splits an application into a web tier (what users
see), an app tier (the logic) and a data tier (the database). Each tier lives
in its own **subnet**, and each subnet gets a **network security group (NSG)**
that only lets in traffic from the tier in front of it. If the website is
hacked, the attacker still cannot talk to the database directly.

This lab builds that network for Biira Bank, drops one small Linux VM into
each tier (two in app), and tests eight requests to see which the NSGs allow
and which rule decides each one.

## Questions

1. **Can the internet reach the web VM on port 80?**
2. **Can home reach an app VM's private address?**
3. **From web-01: does app answer on 8080? Does the database answer on 5432?**
4. **From app-01: does the database answer on 5432?**
5. **The lab's question: app-01 to app-02, same subnet, same NSG. Is it filtered?**
6. **What does Network Watcher's IP flow verify say about question 5?**
7. **Delete nsg-db's deny rule. Can web reach the database now?**

### Predictions (written before testing)

| # | My prediction | What actually happened |
|---|---|---|
| 1 | Yes. | **Right.** `hello from vm-web-01`, by nsg-web rule 110 (Figure 7.23). |
| 2 | No. | **Right, for a different reason.** `10.70.2.4` is private, so the internet cannot route to it at all. The request never reached Azure, so no NSG was involved (Figure 7.24). |
| 3 | App yes, database no: db only accepts 5432 from app. | **Right.** 8080 answered by nsg-app 100; 5432 timed out at nsg-db 4000 (Figure 7.25). |
| 4 | Yes, rule 100 matches. | **Right.** nsg-db 100 matched first, so 4000 was never reached (Figure 7.26). |
| 5 | **No: a subnet NSG will not filter same-subnet traffic.** | **Wrong.** Timed out. nsg-app rule 4000 blocked it (Figure 7.27). A control test from web-01 proved app-02 was healthy (Figure 7.28). |
| 6 | Denied by deny-vnet-inbound. | **Right.** *Access denied*, rule `deny-vnet-inbound`, NSG `nsg-app` (Figure 7.29). |
| 7 | Yes. | **Right.** The default AllowVnetInBound (65000) let it in (Figures 7.30, 7.31). |

I first predicted "no" for question 5, then reasoned my way to "blocked"
just before running the test. The first answer is the one recorded: it is
the most common wrong answer on this topic.

## Key ideas, from zero

| Term | Plain meaning |
|---|---|
| **VNet** | A private network in one Azure region. Everything inside it can route to everything else by default. |
| **Subnet** | A slice of the VNet's address range. Regional, so it spans every availability zone (unlike AWS, where a subnet sits in one AZ). |
| **5 reserved IPs** | Azure keeps `.0` (network), `.1` (gateway), `.2` and `.3` (DNS) and `.255` (broadcast) in every subnet. A /24 gives 251 usable, so the first VM gets `.4`. |
| **Private subnet** | The *Enable private subnet* box (`defaultOutboundAccess: false`), on by default since March 2026: VMs with no public IP or NAT gateway get no internet access. |
| **NSG** | A list of allow and deny rules on addresses and ports. Attached to a subnet or a NIC; does nothing until attached. Stateful: replies to an allowed connection go back out without a rule. |
| **Priority** | Rules are read from the lowest number up (100 to 4096 for yours). The first match wins and the rest are skipped. |
| **Default rules** | Every NSG starts with **AllowVnetInBound (65000)**, AllowAzureLoadBalancerInBound (65001) and DenyAllInBound (65500). They cannot be deleted, only overridden by a lower number. |
| **Service tag** | A name Azure keeps up to date for a set of addresses: `VirtualNetwork`, `Internet`, `AzureLoadBalancer`. |
| **Source port vs destination port** | The destination port is the service (80, 8080, 5432). The source port is a random number the client picks, so it is always `*`. |
| **SSH jump** | Logging in to a private VM through a public one. The private key stays on the laptop; the jump host only forwards the connection. |
| **IP flow verify** | Network Watcher tool: runs a pretend packet through a NIC's rules and names the rule that allows or denies it. |

## Architecture

![Lab 07 architecture as built: three subnets, an NSG on each, four VMs, and the test results](../../assets/work/azure-labs/07-three-tier-vnet/architecture.png)

*Figure 7.2: Lab 07 as built, with the results. Source: [`diagrams/architecture.drawio`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/diagrams/architecture.drawio), generated by [`scripts/diagrams/lab07_drawio.py`](https://github.com/noble-antwi/az-104-labs/blob/master/scripts/diagrams/lab07_drawio.py). The plan drawn before building is kept as [`architecture-plan.png`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/diagrams/architecture-plan.png).*

## What gets built

| Item | Setting | Built with |
|---|---|---|
| `rg-lab-3tier`, `vnet-lab-3tier` | East US, 10.70.0.0/16 | portal |
| `snet-web`, `snet-app`, `snet-db` | 10.70.1.0/24, 10.70.2.0/24, 10.70.3.0/24, private subnet on | portal |
| `nsg-web` | allow 22 from my IP (100), allow 80 from Internet (110) | portal |
| `nsg-app` | allow 8080 from snet-web (100), allow 22 from snet-web (110), deny VirtualNetwork (4000) | portal |
| `nsg-db` | allow 5432 from snet-app (100), allow 22 from snet-web (110), deny VirtualNetwork (4000) | portal |
| 4 VMs | web-01 `.1.4` (only public IP), app-01 `.2.4`, app-02 `.2.5`, db-01 `.3.4`; a Python listener on 80, 8080, 5432 | Bicep ([`vms.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/bicep/vms.bicep)) |
| Network rebuild | everything above except the VMs, in `rg-lab-3tier-iac` | Bicep ([`network-iac.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/bicep/network-iac.bicep), [`network.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/bicep/network.bicep)) |

## Build it

### 1. VNet and subnets (portal)

**Virtual networks → + Create**: new resource group `rg-lab-3tier`, name
`vnet-lab-3tier`, East US. Security tab: Bastion, Firewall and DDoS all off
(they cost money). Address space `10.70.0.0/16`, the `default` subnet deleted,
and three /24 subnets added (Figures 7.3 to 7.9).

![VNet basics](../../assets/work/azure-labs/07-three-tier-vnet/07-01-vnet-basics.png)

*Figure 7.3: Basics: new resource group, VNet name, East US.*

![snet-web](../../assets/work/azure-labs/07-three-tier-vnet/07-02-subnet-web.png)

*Figure 7.4: snet-web, 10.70.1.0/24. "Enable private subnet" is ticked by default.*

![snet-app](../../assets/work/azure-labs/07-three-tier-vnet/07-03-subnet-app.png)

*Figure 7.5: snet-app, 10.70.2.0/24.*

![snet-db](../../assets/work/azure-labs/07-three-tier-vnet/07-04-subnet-db.png)

*Figure 7.6: snet-db, 10.70.3.0/24.*

![Three subnets](../../assets/work/azure-labs/07-three-tier-vnet/07-05-subnets-list.png)

*Figure 7.7: The finished address space: 10.70.0.0/16 holding three /24 subnets.*

![Tags](../../assets/work/azure-labs/07-three-tier-vnet/07-06-tags.png)

*Figure 7.8: Tags: lab, owner, autoDelete.*

![Review](../../assets/work/azure-labs/07-three-tier-vnet/07-07-review.png)

*Figure 7.9: Validation passed. Each subnet shows Private subnet: Enabled.*

At this point **every VM in any subnet could reach every other one**. Azure
adds a route for the whole VNet automatically, and nothing filters yet. A
subnet on its own blocks nothing.

### 2. Three NSGs and their rules (portal)

**Network security groups → + Create**, three times: `nsg-web`, `nsg-app`,
`nsg-db` (Figures 7.10, 7.11). A new NSG already holds six default rules
(Figure 7.12). **AllowVnetInBound (65000)** is the one that matters: it lets
any address in the VNet in, on any port.

![Create NSG](../../assets/work/azure-labs/07-three-tier-vnet/07-08-nsg-create.png)

*Figure 7.10: Creating nsg-web.*

![Three NSGs](../../assets/work/azure-labs/07-three-tier-vnet/07-09-nsg-list.png)

*Figure 7.11: The three empty NSGs.*

![Default rules](../../assets/work/azure-labs/07-three-tier-vnet/07-10-nsg-app-default-rules.png)

*Figure 7.12: Default rules on nsg-app. Without a deny above 65000, web could reach db (subscription ID redacted).*

The inner tiers each get two allow rules and one **deny VirtualNetwork at
4000**, which sits above AllowVnetInBound and catches everything the allows
did not. Every rule has a description. Source port is `*` on all of them; the
service port goes in **Destination port ranges** (Figures 7.13 to 7.16).

![nsg-app rules](../../assets/work/azure-labs/07-three-tier-vnet/07-11-nsg-app-rules.png)

*Figure 7.13: nsg-app: 8080 and SSH from snet-web, then deny VirtualNetwork at 4000. The portal shows a warning icon beside the deny rule.*

![nsg-db rule form](../../assets/work/azure-labs/07-three-tier-vnet/07-12-nsg-db-rule-form.png)

*Figure 7.14: One rule filled in correctly: source the app subnet, source port `*`, destination port 5432, TCP.*

![nsg-db rules](../../assets/work/azure-labs/07-three-tier-vnet/07-13-nsg-db-rules.png)

*Figure 7.15: nsg-db: 5432 from snet-app, SSH from snet-web, deny VirtualNetwork at 4000.*

![nsg-web rules](../../assets/work/azure-labs/07-three-tier-vnet/07-14-nsg-web-rules.png)

*Figure 7.16: nsg-web: SSH from my IP only (blurred) and HTTP from the Internet service tag. No deny rule: the front door takes no VNet traffic it needs to refuse.*

### 3. Attach each NSG to its subnet (portal)

An NSG does nothing until it is attached. **NSG → Subnets → + Associate**,
once per tier (Figures 7.17 to 7.21). The VNet's subnet list then shows each
NSG and **251 available IPs** per /24.

![nsg-web on snet-web](../../assets/work/azure-labs/07-three-tier-vnet/07-15-nsg-web-subnet.png)

*Figure 7.17: nsg-web associated with snet-web.*

![nsg-db on snet-db](../../assets/work/azure-labs/07-three-tier-vnet/07-16-nsg-db-subnet.png)

*Figure 7.18: nsg-db associated with snet-db.*

![nsg-app on snet-app](../../assets/work/azure-labs/07-three-tier-vnet/07-17-nsg-app-subnet.png)

*Figure 7.19: nsg-app associated with snet-app.*

![Subnets with NSGs](../../assets/work/azure-labs/07-three-tier-vnet/07-18-vnet-subnets-nsgs.png)

*Figure 7.20: Each subnet with its own security group, 251 IPs available in each.*

![Resource visualizer](../../assets/work/azure-labs/07-three-tier-vnet/07-19-resource-visualizer.png)

*Figure 7.21: Resource visualizer: one VNet, three NSGs.*

### 4. Four test VMs (Bicep)

[`vms.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/bicep/vms.bicep) looks up the existing VNet (`existing`: find
it, do not change it) and drops four Ubuntu VMs into it with fixed private
IPs. Only web-01 gets a public IP. The NICs have **no NSG of their own**, so
the subnet NSGs do all the filtering. cloud-init runs Python's built-in web
server on each tier's port as a service; Python ships with Ubuntu, so nothing
is downloaded (app and db have no internet in a private subnet).

```powershell
cd 07-three-tier-vnet\bicep
az deployment group create -g rg-lab-3tier -n lab07-vms -f vms.bicep -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)"
```

Quota decided the sizes: the cheapest B family (Basv2) allows 4 vCPU here, so
web-01 and app-01 are `Standard_B2ats_v2` and app-02 and db-01 are
`Standard_D2ls_v6` (Figure 7.22).

![Four VMs](../../assets/work/azure-labs/07-three-tier-vnet/07-20-vms-deployed.png)

*Figure 7.22: Four VMs running, each in its tier's subnet. Only web-01 has a public IP (blurred).*

## Test it

Rules are checked from the lowest number up and the first match wins.

### Internet to web, and home to a private IP

```powershell
curl.exe http://<web-01 public IP>
curl.exe --max-time 5 http://10.70.2.4:8080
```

![Internet to web](../../assets/work/azure-labs/07-three-tier-vnet/07-21-internet-to-web.png)

*Figure 7.23: Port 80 from home reaches web-01 (nsg-web 110). Public IP blurred.*

![Home to private IP](../../assets/work/azure-labs/07-three-tier-vnet/07-22-home-to-app-private-ip.png)

*Figure 7.24: A private address from home times out. No route, so no NSG involved.*

Two layers protect app and db: **no public IP** (the internet cannot even
address them) and **the NSG** (which matters for traffic from inside the
VNet). To test the second layer, the tests move inside, onto web-01.

### Inside the VNet

```powershell
ssh -i $HOME\.ssh\vm-lab-01 azureuser@<web-01 public IP>
```
```bash
curl --max-time 5 http://10.70.2.4:8080   # web to app
curl --max-time 5 http://10.70.3.4:5432   # web to db
```

![Web to app and db](../../assets/work/azure-labs/07-three-tier-vnet/07-23-web-to-app-and-db.png)

*Figure 7.25: web to app answers (nsg-app 100). web to db times out: rules 100 and 110 do not match, 4000 denies.*

App and db are reached through web-01 with an SSH jump. The key stays on the
laptop; web-01 only forwards the connection:

```powershell
ssh -i $HOME\.ssh\vm-lab-01 -o ProxyCommand="ssh -i $HOME\.ssh\vm-lab-01 -W %h:%p azureuser@<web-01 public IP>" azureuser@10.70.2.4
```
```bash
curl --max-time 5 http://10.70.3.4:5432   # app to db
curl --max-time 5 http://10.70.2.5:8080   # app-01 to app-02
```

![App to db](../../assets/work/azure-labs/07-three-tier-vnet/07-24-app-to-db.png)

*Figure 7.26: app to db answers. nsg-db 100 matched first, so 4000 was never reached.*

![Same subnet blocked](../../assets/work/azure-labs/07-three-tier-vnet/07-25-app01-to-app02-same-subnet.png)

*Figure 7.27: The lab's question. app-01 to app-02, same subnet, same NSG: timed out.*

A timeout could also mean app-02 was down, so a **control test** from web-01:

![Control test](../../assets/work/azure-labs/07-three-tier-vnet/07-26-web-to-app02-control.png)

*Figure 7.28: web-01 reaches app-02 on the same port. Same VM, different source: the block came from the NSG alone.*

### Ask Azure which rule (IP flow verify)

**Network Watcher → IP flow verify**: VM `vm-app-02`, TCP, Inbound, local
`10.70.2.5:8080`, remote `10.70.2.4:50000` (any remote port: it is the random
source port).

![IP flow verify](../../assets/work/azure-labs/07-three-tier-vnet/07-27-ip-flow-verify-denied.png)

*Figure 7.29: Access denied by deny-vnet-inbound on nsg-app. Azure's answer matches the test.*

**Why:** an NSG on a subnet is not a gate at the subnet's edge. Azure
enforces it on **every NIC in the subnet**, so two VMs side by side still pass
through the rules. Good for security (a hacked app server cannot freely
attack its neighbours), and a classic outage when cluster nodes need to talk
and nobody added an allow rule for subnet to itself.

## Break it

Delete `deny-vnet-inbound` from nsg-db and repeat web to db:

![Rule deleted](../../assets/work/azure-labs/07-three-tier-vnet/07-28-nsg-db-rule-deleted.png)

*Figure 7.30: nsg-db with rule 4000 deleted. Only the two allows and the defaults remain.*

![Web reaches db](../../assets/work/azure-labs/07-three-tier-vnet/07-29-web-to-db-open.png)

*Figure 7.31: web now reaches the database. 100 and 110 do not match; the default AllowVnetInBound (65000) does.*

One deleted rule and the three tiers are a flat network again, with no
warning from Azure. Other things that broke along the way:

- **Port in the wrong box.** Putting 22 or 5432 in **Source port ranges**
  makes a rule that matches nothing, since clients pick random source ports.
  The portal showed a warning icon on it until the source port was set to `*`.
- **Placeholder text is not a value.** The grey `10.0.0.0/24` in the source
  field is a hint; an empty field fails validation.

## Rebuild it as code

[`network-iac.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/bicep/network-iac.bicep) creates `rg-lab-3tier-iac`
and calls [`network.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/07-three-tier-vnet/bicep/network.bicep), which builds everything that
was done by hand:

| Portal step | Bicep | Note |
|---|---|---|
| VNet, three subnets | `virtualNetworks` with `subnets` | the NSG link lives on the subnet |
| Enable private subnet | `defaultOutboundAccess: false` | the portal's tick box |
| Allow rules with descriptions | `func allowTcp(...)` | one user-defined function, used six times, so rules cannot drift apart |
| deny VirtualNetwork at 4000 | shared `denyVnet` variable | on nsg-app and nsg-db |
| SSH from my IP | `sshSourceAddress` parameter | defaults to `203.0.113.10/32`, a documentation address, so no home IP is in the repo |

```powershell
az deployment sub create -l eastus -n lab07-network-iac -f network-iac.bicep
```

**Result (28 Nov 2026):** deployed first time in about 10 seconds (VNets and
NSGs are free and quick). Checked from the CLI: three subnets with private
subnet on, each linked to its `-iac` NSG, and all eight rules at the right
priorities, including `deny-vnet-inbound` at 4000 on app and db.

## What I found

- **A subnet blocks nothing on its own.** Without NSGs, every subnet in a VNet
  reaches every other one.
- **Every NSG starts open to the VNet.** AllowVnetInBound (65000) is why a
  custom deny is needed; tiers only exist once a deny sits above it.
- **Subnet NSGs filter neighbours too.** They are enforced on each NIC, not at
  the subnet edge. My first prediction was wrong.
- **First match wins.** Rule 100 let app reach db, so 4000 never ran; rule
  4000 caught web, so 65000 never ran.
- **Private addresses are their own wall.** The internet cannot address a VM
  without a public IP, before any NSG is checked.
- **Prove a block with a control test**, then ask IP flow verify for the rule
  name.

The sentence to keep: *subnets split addresses, NSGs split traffic, and the
deny rule above 65000 is what makes a tier.*

## Not covered

HTTPS (needs a certificate and domain; usually handled by Application
Gateway or Front Door in front of the web tier), application security groups
(rules by role instead of IP range), NSG flow logs, and NAT gateway for
outbound access from private subnets. Each fits a later lab.

## Cost

Well under a dollar: about two hours of four small VMs (roughly 25 cents an
hour together), their disks and one public IP. The VNet, subnets and NSGs are
free.

## Teardown

rg-lab-3tier deleted 28 Nov 2026 straight after testing, rg-lab-3tier-iac after the rebuild check:

```powershell
az group delete -n rg-lab-3tier --yes --no-wait
az group delete -n rg-lab-3tier-iac --yes --no-wait
```

`NetworkWatcherRG` is created automatically by Azure for Network Watcher in
each region. It holds no billable resources and stays.
