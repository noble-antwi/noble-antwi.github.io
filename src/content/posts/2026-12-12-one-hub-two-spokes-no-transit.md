---
title: "One Hub, Two Spokes, No Transit"
date: 2026-12-12
category: lab-notes
tags: [azure, az-104, vnet-peering, hub-and-spoke, azure-bastion, networking]
description: "Two Azure networks peered to the same hub look as if they should reach each other through it. They cannot. I built a hub with Bastion and two spokes, proved the spokes could not talk, found the reason in one line of a route table, and fixed it, then wrote down why the fix is not how real hubs are built."
read_time: 5
---

A hub-and-spoke network puts shared services, such as remote access and a firewall, in one central network, the **hub**. Each team gets its own network, a **spoke**, joined to the hub by a **peering**. In my lab the spokes are a bank branch and the treasury team.

Draw it on a whiteboard and it looks like a wheel: every spoke touches the hub, so every spoke can reach every other one through the middle. The eighth of my [Azure labs](/work/azure-labs/) tested that picture, and the picture is wrong.

<video controls muted loop playsinline preload="none" poster="/assets/posts/one-hub-two-spokes/step-1.png" width="1200" height="760" aria-label="Animation in six steps: Bastion in the hub reaches the branch VM and the treasury VM, branch cannot reach treasury because its route is next hop None, treasury answers itself, then a direct peering adds a route and branch reaches treasury">
  <source src="/assets/work/azure-labs/08-hub-spoke-bastion/hub-spoke-flow.mp4" type="video/mp4" />
</video>

## The hub does its job

The hub held **Azure Bastion**, which gives you a terminal in the browser for machines that have no public IP address at all. Neither test machine had one. One Bastion, in the hub, reached both spokes over their peerings (Figure 1).

![A browser terminal logged in to vm-branch-01 at 10.81.1.4, a machine with no public IP, reached through Bastion in the hub.](/assets/posts/one-hub-two-spokes/08-10-bastion-ssh-branch.png)

*Figure 1: Logged in to the branch machine from the browser, through the hub. The machine has no public address.*

That is the main reason to build a hub: one shared door instead of a door on every machine.

## The spokes cannot see each other

Then the lab's real question. From the branch machine, ask the treasury machine for a reply:

```bash
curl -s -m 5 10.82.1.4:8080; echo "exit code: $?"
```

Exit code 0 means an answer. 28 means it gave up after five seconds. I got 28 (Figure 2).

![A terminal on vm-branch-01: curl to 10.82.1.4 on port 8080 times out with exit code 28.](/assets/posts/one-hub-two-spokes/08-12-branch-to-treasury-timeout.png)

*Figure 2: Branch to treasury, both peered to the same hub: no answer.*

A timeout on its own proves little; the other machine could simply be broken. So I logged in to treasury through Bastion and asked it to answer itself. It did. The machine was healthy, which left only one explanation: the traffic had nowhere to go.

## One line in a route table

Every network card in Azure has **effective routes**, the list it actually uses to decide where each packet goes. The branch machine's list explained everything:

| Destination | Next hop | Meaning |
|---|---|---|
| 10.81.0.0/16 | VnetLocal | its own network |
| 10.80.0.0/16 | VNetPeering | the hub |
| 10.0.0.0/8 | **None** | everything else in 10.x is dropped |

There is no line for treasury's range, 10.82.0.0/16. So the packet falls into the catch-all `10.0.0.0/8`, whose next hop is **None**: Azure drops it (Figure 3).

![Step 3 of the lab animation: the branch to treasury request stops, with the deciding route 10.0.0.0/8 and next hop None highlighted.](/assets/posts/one-hub-two-spokes/step-3.png)

*Figure 3: The deciding route. A peering adds a route to its own peer, and to nothing beyond it.*

That is what **non-transitive** means. A peering adds exactly one route, to the network on the other end. It never adds routes to that network's other peers. The hub is connected to both spokes, so the hub can reach both, but the spokes are each connected only to the hub.

## The fix, and why real hubs do not use it

Peering branch directly to treasury added the missing line, `10.82.0.0/16 → VNetPeering`, and the same command from the same machine went from 28 to 0 (Figure 4).

![A terminal on vm-branch-01: the curl to 10.82.1.4 times out with exit code 28, then after the peering the same command prints hello from vm-treasury-01 and exit code 0.](/assets/posts/one-hub-two-spokes/08-15-branch-to-treasury-after-fix.png)

*Figure 4: Same machine, same command: 28 before the direct peering, then treasury's reply and 0 after it.*

It works, but it does not scale. Every pair of spokes needs its own peering: two spokes need one, five need ten, twenty need 190. And traffic on a direct peering is never inspected. Real designs keep spokes apart and send spoke-to-spoke traffic **through a firewall in the hub**, with a route table in each spoke pointing at it. That is a later lab.

One mistake worth confessing: my first "after" test ran in the treasury terminal by accident, so treasury asked itself and got exit code 0 before the fix existed. Check the prompt before you read the result.

## What I took from it

**Peering is not transitive.** Sharing a hub does not connect two spokes. The hub connects the spokes to itself.

**Read the route table before you blame the firewall.** The answer was visible before a single packet was sent: no route, next hop None.

**Prove a failure with a control test.** The timeout only meant something once treasury answered its own request.

**Direct peering fixes reach, not design.** It is the quick answer for two networks and the wrong one for twenty.

Every step, the route tables and the Bicep rebuild are in the [Lab 08 write-up](/work/azure-labs/08-hub-spoke-bastion/).
