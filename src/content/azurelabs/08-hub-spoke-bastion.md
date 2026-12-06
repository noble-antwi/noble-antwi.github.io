---
title: "Hub and spoke with Bastion"
n: 8
folder: "08-hub-spoke-bastion"
motion: "hub-spoke-flow"
motionAlt: "Bastion in the hub reaches both spokes, branch cannot reach treasury, then a direct peering fixes it"
motionCaption: "The tests in six steps, 8 seconds each, captioned at the top as they happen; the tracker along the bottom shows which step is playing. To go at your own pace, open the stills below or watch the video."
figure: "8.1"
hasVertical: true
---
<details>
<summary><b>Read it step by step (stills of Figure 8.1)</b></summary>

![Step 1](../../assets/work/azure-labs/08-hub-spoke-bastion/steps/step-1.png)

*Figure 8.1, step 1: browser to Bastion over HTTPS, then SSH to vm-branch-01 over the hub peering.*

![Step 2](../../assets/work/azure-labs/08-hub-spoke-bastion/steps/step-2.png)

*Figure 8.1, step 2: the same Bastion reaches vm-treasury-01.*

![Step 3](../../assets/work/azure-labs/08-hub-spoke-bastion/steps/step-3.png)

*Figure 8.1, step 3: branch to treasury is dropped. The deciding route is 10.0.0.0/8, next hop None.*

![Step 4](../../assets/work/azure-labs/08-hub-spoke-bastion/steps/step-4.png)

*Figure 8.1, step 4: control test. Treasury answers itself, so step 3 was routing.*

![Step 5](../../assets/work/azure-labs/08-hub-spoke-bastion/steps/step-5.png)

*Figure 8.1, step 5: a direct peering between the spokes adds a 10.82.0.0/16 route.*

![Step 6](../../assets/work/azure-labs/08-hub-spoke-bastion/steps/step-6.png)

*Figure 8.1, step 6: branch reaches treasury across the direct peering, exit code 0.*

</details>

> **Intent:** Wire a hub-and-spoke with peering and Bastion, and learn what peering does and does not transit.

> **Status:** done (28 Nov to 5 Dec 2026). VNets and VMs deployed from Bicep, peering and Bastion built in the portal, peering and Bastion rebuilt in Bicep and checked with what-if, everything torn down 5 Dec 2026.

> **Method:** VNets and VMs are groundwork from labs 03 to 07, so they came from Bicep. Peering and Bastion are the new part, so they were built by hand first.

## What this lab is

A **hub and spoke** network puts shared services (a firewall, DNS, remote
access) in one central VNet, the **hub**, and each team or workload in its
own VNet, a **spoke**. Each spoke is **peered** to the hub. Biira Bank's two
spokes here are a branch office and the treasury team.

**Azure Bastion** sits in the hub and gives SSH in the browser to VMs that
have no public IP at all. The question is how far a hub's connections reach:
if both spokes are peered to the hub, can they reach each other through it?

## Questions

1. **Can Bastion in the hub SSH into a VM in the branch spoke?**
2. **Can it also reach the treasury spoke?**
3. **The lab's question: can branch reach treasury through the hub?**
4. **Is treasury healthy, so that a failure in question 3 is about routing?**
5. **After peering branch and treasury directly, does branch reach treasury?**

### Predictions (written before testing)

| # | My prediction | What actually happened |
|---|---|---|
| 1 | Yes, over the hub to branch peering. | **Right.** SSH through Bastion to `10.81.1.4`, listener answered (Figures 8.12, 8.13). |
| 2 | Yes, treasury is peered to the hub too. | **Right.** SSH to `10.82.1.4` (Figure 8.15). |
| 3 | **No: peering is not transitive, so spoke A cannot reach spoke B.** | **Right.** `curl` timed out, exit code 28 (Figure 8.14). Branch's route table has no route to 10.82.0.0/16. |
| 4 | Yes. | **Right.** Treasury answered its own listener, so the timeout was routing, not a broken VM (Figure 8.15). |
| 5 | Yes, exit code 0. | **Right.** Same VM, same command: 28 before, 0 after (Figures 8.16, 8.17). |

## Key ideas, from zero

| Term | Plain meaning |
|---|---|
| **Peering** | A private link between two VNets over Microsoft's backbone. Traffic uses private IPs and never touches the internet. Ranges must not overlap. |
| **Two links per peering** | A peering is one link created on each VNet (`peer-hub-to-branch` on the hub, `peer-branch-to-hub` on the spoke). The portal creates both from one form. |
| **Non-transitive** | A VNet only reaches VNets it is **directly** peered with. Being peered to the same hub does not connect two spokes. |
| **Effective routes** | The full route list a NIC actually uses. A peering adds one route for the peer's range, with next hop `VNetPeering`. |
| **Next hop None** | Azure drops the packet. Unrouted private ranges like `10.0.0.0/8` default to None. |
| **Allow forwarded traffic** | Accept traffic that started outside the peered VNet and was passed on by something in it (a firewall). Off here; it is what a real hub uses. |
| **Gateway transit** | Let a spoke use the hub's VPN gateway. No gateway here, so off. |
| **Azure Bastion** | Managed SSH and RDP in the browser. The browser talks HTTPS to Bastion's public IP; Bastion talks SSH to the VM's private IP. |
| **AzureBastionSubnet** | The subnet Bastion lives in. The name is fixed and it must be /26 or larger. |
| **Bastion tiers** | Developer (free, one VNet only, no peering), **Basic** (peered VNets, 2 fixed instances), Standard and Premium (scaling, native client, recording). |
| **Zone-redundant** | Spread across all of a region's availability zones (East US has 1, 2 and 3), so one datacenter failing does not take it down. |

## Architecture

![Lab 08 architecture as built: hub with Bastion, two spokes, peering, and the test results](../../assets/work/azure-labs/08-hub-spoke-bastion/architecture.png)

*Figure 8.2: Lab 08 as built, with the results. Source: [`diagrams/architecture.drawio`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/diagrams/architecture.drawio), generated by [`scripts/diagrams/lab08_drawio.py`](https://github.com/noble-antwi/az-104-labs/blob/master/scripts/diagrams/lab08_drawio.py). The plan drawn before building is kept as [`architecture-plan.png`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/diagrams/architecture-plan.png).*

## What gets built

| Item | Setting | Built with |
|---|---|---|
| `rg-lab-hubspoke` | East US | Bicep ([`main.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/bicep/main.bicep)) |
| `vnet-hub` | 10.80.0.0/16, `snet-shared` 10.80.0.0/24 (empty, for shared services) | Bicep ([`network.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/bicep/network.bicep)) |
| `vnet-spoke-branch`, `vnet-spoke-treasury` | 10.81.0.0/16 and 10.82.0.0/16, `snet-workload` .1.0/24 each, private subnet on | Bicep |
| `vm-branch-01`, `vm-treasury-01` | `10.81.1.4`, `10.82.1.4`, B2ats_v2, Ubuntu 24.04, **no public IP**, a Python listener on 8080, shutdown at 01:00 | Bicep |
| Peering hub ↔ branch, hub ↔ treasury | 4 links: access on, forwarded traffic off, no gateway | portal |
| `AzureBastionSubnet` | 10.80.1.0/26 in the hub | portal |
| `bas-hub` + `bas-hub-ip` | Basic, zones 1, 2, 3, Standard static public IP | portal |
| Peering branch ↔ treasury | the fix, 2 links | portal |
| Rebuild | peering, Bastion subnet and Bastion | Bicep ([`connectivity.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/bicep/connectivity.bicep)) |

## Build it

### 1. VNets and VMs (Bicep)

```powershell
cd 08-hub-spoke-bastion\bicep
az deployment sub create -l eastus -n lab08-base -f main.bicep `
  -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)"
```

![Three VNets](../../assets/work/azure-labs/08-hub-spoke-bastion/08-01-three-vnets.png)

*Figure 8.3: Three VNets with ranges that do not overlap. Peering refuses overlapping ranges.*

![VMs deallocated](../../assets/work/azure-labs/08-hub-spoke-bastion/08-02-vms-auto-shutdown.png)

*Figure 8.4: Both VMs Stopped (deallocated) the next morning. The 01:00 auto-shutdown fired because the deploy ran late at night: the safety net working.*

### 2. Peer the hub with each spoke (portal)

**vnet-hub → Peerings → + Add.** The form has two halves, one per link. Top
half (the remote VNet's link): name `peer-branch-to-hub`, VNet
`vnet-spoke-branch`, allow access on. Bottom half (the hub's link):
`peer-hub-to-branch`, allow access on. Forwarded traffic and gateway transit
off on both. Then the same for treasury.

![First peering](../../assets/work/azure-labs/08-hub-spoke-bastion/08-03-peering-hub-branch.png)

*Figure 8.5: `peer-hub-to-branch` Connected and Fully Synchronized. The hub lists only its own link; `peer-branch-to-hub` lives on the branch VNet.*

![Both peerings](../../assets/work/azure-labs/08-hub-spoke-bastion/08-04-peering-hub-both-spokes.png)

*Figure 8.6: The hub peered to both spokes. Virtual network gateway Disabled, cross-tenant No.*

### 3. AzureBastionSubnet (portal)

**vnet-hub → Subnets → + Subnet**, subnet purpose **Azure Bastion** (fills in
the fixed name), starting address `10.80.1.0`, size /26.

![Bastion subnet](../../assets/work/azure-labs/08-hub-spoke-bastion/08-05-bastion-subnet.png)

*Figure 8.7: `AzureBastionSubnet` 10.80.1.0/26 next to `snet-shared`. 59 available: 64 minus Azure's 5 reserved addresses.*

### 4. Bastion (portal)

**Bastions → + Create**, not the *Deploy Bastion* button on the VNet, which
picks the Developer tier, and Developer does not work across peering.

![Bastion basics](../../assets/work/azure-labs/08-hub-spoke-bastion/08-06-bastion-basics.png)

*Figure 8.8: Basic tier, `vnet-hub`, `AzureBastionSubnet` picked automatically. Basic is fixed at 2 instances: hidden, Microsoft-managed servers in the subnet, covered by the Bastion price.*

![Bastion features](../../assets/work/azure-labs/08-hub-spoke-bastion/08-07-bastion-features.png)

*Figure 8.9: Bastion features. Greyed out means not on Basic; only SSH in the browser is needed.*

![Zone error](../../assets/work/azure-labs/08-hub-spoke-bastion/08-08-bastion-zone-error.png)

*Figure 8.10: The first attempt failed. With availability zone None, the new public IP had no zone, and East US refuses that for a Standard public IP: "supported zones are 1, 2, 3". Nothing was created.*

The second attempt set the availability zone to **1, 2, 3** and the public
IP (`bas-hub-ip`) to **zone-redundant**, routing preference Microsoft network.

![Bastion deployed](../../assets/work/azure-labs/08-hub-spoke-bastion/08-09-bastion-deployed.png)

*Figure 8.11: Bastion deployed, about 10 minutes. From this point it bills by the hour.*

## Test it

### Bastion to both spokes

**vm-branch-01 → Connect → Connect via Bastion**: SSH private key from local
file, user `azureuser`, the private key file (it is read by the browser for
the session, never stored in Azure).

![SSH to branch](../../assets/work/azure-labs/08-hub-spoke-bastion/08-10-bastion-ssh-branch.png)

*Figure 8.12: Logged in to `vm-branch-01`, IPv4 10.81.1.4, a VM with no public IP, from the browser through the hub.*

![Branch listener](../../assets/work/azure-labs/08-hub-spoke-bastion/08-11-branch-listener.png)

*Figure 8.13: `hostname -I` and the VM's own listener on 8080.*

### The lab's question: branch to treasury

```bash
curl -s -m 5 10.82.1.4:8080; echo "exit code: $?"
```

`-m 5` gives up after 5 seconds. Exit code 0 means a reply, 28 a timeout, 7
a refusal.

![Branch to treasury times out](../../assets/work/azure-labs/08-hub-spoke-bastion/08-12-branch-to-treasury-timeout.png)

*Figure 8.14: exit code 28. Branch cannot reach treasury, even though both are peered to the same hub.*

The reason is in branch's **effective routes** (NIC → Effective routes, or
`az network nic show-effective-route-table`), first lines:

| Prefix | Next hop | Meaning |
|---|---|---|
| 10.81.0.0/16 | VnetLocal | its own VNet |
| 10.80.0.0/16 | VNetPeering | the hub |
| 0.0.0.0/0 | Internet | default |
| 10.0.0.0/8 | **None** | everything else in 10.x is dropped |

There is no line for 10.82.0.0/16, so `10.82.1.4` falls into `10.0.0.0/8` and
is dropped. A peering only adds a route to **its own** peer, never to the
peer's peers.

![SSH to treasury](../../assets/work/azure-labs/08-hub-spoke-bastion/08-13-bastion-ssh-treasury.png)

*Figure 8.15: Bastion reaches treasury too, and treasury answers its own listener: the VM is healthy, so the timeout was routing.*

### The fix: peer the spokes directly

**vnet-spoke-branch → Peerings → + Add**: `peer-branch-to-treasury` and
`peer-treasury-to-branch`, access on. Then the same curl from branch.

![Branch to treasury peering](../../assets/work/azure-labs/08-hub-spoke-bastion/08-14-peering-branch-treasury.png)

*Figure 8.16: Branch now has two peerings: the hub and treasury.*

![Branch reaches treasury](../../assets/work/azure-labs/08-hub-spoke-bastion/08-15-branch-to-treasury-after-fix.png)

*Figure 8.17: Same VM, same command: 28 before the peering, 0 after.*

Branch's routes now include `10.82.0.0/16 → VNetPeering`.

## Break it

What broke along the way:

- **Availability zone None.** The Bastion form passes the zone to the new
  public IP, and East US rejects a Standard public IP with no zone (Figure
  8.10). Fixed by choosing zones 1, 2, 3.
- **Testing from the wrong VM.** The first "after" curl ran in the treasury
  terminal, so treasury called its own address and got exit code 0 with no
  peering in place. Always check the prompt (`azureuser@vm-branch-01`)
  before reading a result.
- **The quick button.** *Deploy Bastion* on the VNet page creates the
  Developer tier, which cannot reach peered VNets.

## Why real hubs do not peer every spoke

Peering spokes directly works, but every pair needs its own peering: 2 spokes
need 1, 5 need 10, 20 need 190, and none of that traffic is inspected. Real
designs keep spokes apart and route spoke-to-spoke traffic **through a
firewall in the hub** (Azure Firewall or a network virtual appliance, with a
route table in each spoke and *allow forwarded traffic* on), or let **Azure
Virtual Network Manager** build the mesh or hub connections from one policy.

## Rebuild it as code

[`connectivity.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/bicep/connectivity.bicep) builds what was done by hand,
turned on by switches in [`main.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/bicep/main.bicep):

| Portal step | Bicep | Note |
|---|---|---|
| Hub ↔ spoke peering, 4 links | `virtualNetworkPeerings` on both sides, in a loop | `@batchSize(1)`: a VNet takes one change at a time |
| Branch ↔ treasury (the fix) | `peerSpokesDirectly=true` | `spokes[1 - i]` is "the other spoke" |
| AzureBastionSubnet | in [`network.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/08-hub-spoke-bastion/bicep/network.bicep), `withBastionSubnet` | kept with the VNet so a redeploy of the VNet never removes it |
| Bastion Basic | `deployBastion=true` | off by default because it bills by the hour |
| Zone-redundant public IP | `zones: ['1', '2', '3']` | the fix for Figure 8.10, built in |

```powershell
az deployment sub create -l eastus -n lab08-full -f main.bicep `
  -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)" `
     buildConnectivity=true deployBastion=true
```

**Result (5 Dec 2026):** checked with `az deployment sub what-if` against the
live, hand-built lab before teardown, with every switch on. All six peering
links and the hub's subnets matched by name and setting (only Azure's
read-only defaults showed as changes), the VMs showed NoChange, and the only
creates were `bas-hub` and `bas-hub-ip`, which had already been deleted. Not
deployed for real, to avoid paying for Bastion twice.

## What I found

- **Peering is not transitive.** Two spokes peered to one hub cannot reach
  each other; the route table shows it before any packet is sent.
- **A peering is two links.** Each VNet holds its own half, and each page
  lists only its own.
- **Bastion reaches peered VNets** from the hub, so one Bastion can serve every
  spoke, and no VM needs a public IP.
- **East US wants zones** on a new Standard public IP.
- **Direct peering fixes reach, not design.** It scales badly and bypasses
  inspection; a hub firewall is the real answer.

The sentence to keep: *a peering adds one route to one neighbour, so the hub
connects the spokes to itself, not to each other.*

## Not covered

Azure Firewall or an NVA in the hub with route tables (user-defined routes),
gateway transit with a VPN gateway, Azure Virtual Network Manager, global
peering across regions, and Bastion Standard features (native client,
shareable links). Each fits a later lab.

## Cost

About a dollar or two: Bastion Basic for about 40 minutes (under 20 cents),
two small VMs for about an hour, and two idle disks during a week's pause
between sessions. VNets and peering in one region are free apart from a tiny
per-GB charge on peered traffic.

## Teardown

Bastion and its public IP deleted 5 Dec 2026 straight after testing, then
the whole group:

```powershell
az resource delete -g rg-lab-hubspoke -n bas-hub --resource-type Microsoft.Network/bastionHosts
az network public-ip delete -g rg-lab-hubspoke -n bas-hub-ip
az group delete -n rg-lab-hubspoke --yes --no-wait
```
