---
title: "Healthy According to Whom"
date: 2026-12-25
category: lab-notes
tags: [azure, az-104, load-balancer, health-probes, nsg, networking]
description: "I put two web servers behind an Azure load balancer and broke one. Failover took about four seconds and lost two requests. Then I blocked every customer with one firewall rule, and the load balancer kept reporting both servers healthy, because its health check takes a different road in."
read_time: 5
---

A **load balancer** gives many servers one public address. Behind it, a **health probe** keeps asking each server "are you alive?", and a server that stops answering is taken out of rotation. The ninth of my [Azure labs](/work/azure-labs/) put two web servers behind one, in two different datacenters, with no public address of their own, and asked two questions. When one server's website dies, what do customers see? And when the portal says healthy, who is it healthy for?

<video controls muted loop playsinline preload="none" poster="/assets/posts/healthy-according-to-whom/step-6.png" width="1200" height="760" aria-label="Animation in six steps: two VMs pass the probe, the web service stops on one, the probe pulls it out, it comes back after a passing probe, then an NSG rule blocks customers while the probe still reports both VMs healthy">
  <source src="/assets/work/azure-labs/09-load-balancer-failover/lb-failover-flow.mp4" type="video/mp4" />
</video>

## Spread, not turns

Six requests to the load balancer's address came back from both servers, but not in turns: 02, 01, 01, 01, 02, 01 (Figure 1).

![Six curl requests through the load balancer: replies from vm-web-02, vm-web-01, vm-web-01, vm-web-01, vm-web-02, vm-web-01.](/assets/posts/healthy-according-to-whom/09-08-six-curls.png)

*Figure 1: Six requests, both servers answering, three from the same one in a row.*

Each new connection is placed by a hash of its addresses and ports. Every request uses a new port, so the pick looks random and evens out over many requests. Three in a row from one server is normal.

## About four seconds, two lost requests

Then I stopped the website on one server, leaving the server itself running, with a request going out every half second (Figure 2).

![A terminal loop of timestamped requests: replies from both VMs, two lines of no reply, then only vm-web-02 from then on.](/assets/posts/healthy-according-to-whom/09-10-failover-loop.png)

*Figure 2: Mixed replies, two requests with no reply, then only the healthy server.*

The server stopped answering at once, but the load balancer did not know yet. It kept sending it new requests until the next probe failed. For about four seconds, two requests went to a dead website. After that, every request went to the other server, and the website never went down.

The worst case is roughly the probe interval times the number of failed probes it waits for: here, every 5 seconds, and one failure was enough.

Coming back was the clean part. I restarted the website, and the server got no traffic until a probe passed. Not one request failed. The load balancer only adds a server back after it has proved itself, so no customer reaches a half-started service. Azure's own chart shows the same outage (Figure 3).

![The load balancer's Health Probe Status chart split by backend: 10.90.1.4 drops to 0 and recovers, while 10.90.1.5 stays at 100.](/assets/posts/healthy-according-to-whom/09-13-health-probe-metric.png)

*Figure 3: The health probe's view. One server drops to 0 and comes back; the other stays at 100.*

## Every customer blocked, both servers healthy

Then the trap. The servers sit behind a **network security group**, a firewall on their subnet, with one rule letting the internet in on port 80. I switched that rule to Deny (Figure 4).

![The NSG's inbound rules: rule 100 allow-http-internet set to Deny, and default rule 65001 AllowAzureLoadBalancerInBound still set to Allow.](/assets/posts/healthy-according-to-whom/09-14-nsg-rule-deny.png)

*Figure 4: The customer rule set to Deny. Rule 65001, for the load balancer, untouched.*

Every request timed out for 75 seconds, until I set the rule back to Allow (Figure 5).

![A terminal loop of timestamped requests: every line says no reply for about 75 seconds, then both VMs answer again.](/assets/posts/healthy-according-to-whom/09-15-nsg-deny-loop.png)

*Figure 5: Customers locked out completely, then back within seconds of the rule returning to Allow.*

For those same minutes, the health probe reported **100 for both servers**, the whole time.

The reason is the path. The probe does not come from the internet. It comes from Azure's own **AzureLoadBalancer** address, and a default rule, 65001, lets that in separately. A rule about the internet never touches it. So the probe could reach both servers perfectly, and no customer could reach either.

"Healthy" in the portal means the probe can reach the server. It does not mean a customer can.

## What I took from it

**Failover is automatic, not instant.** A dead server keeps getting requests until the next probe fails. Size the probe interval for the loss you can accept.

**Recovery costs nothing.** A server gets traffic back only after it passes a probe.

**A second zone kept the site up.** One server in another datacenter carried everything.

**Healthy according to whom?** The probe has its own road in. Watch the probe, and also test from outside, the way a customer would arrive.

That last point is why the [next lab](/lab-notes/2026/12/25/the-alert-that-resolved-too-early.html) added alerts. Every step, the timings and the Bicep rebuild are in the [Lab 09 write-up](/work/azure-labs/09-load-balancer-failover/).
