---
title: "What 'Protected' Actually Means: Restoring a File, Then a Whole VM"
date: 2026-12-25
category: lab-notes
tags: [azure, az-104, azure-backup, recovery-services-vault, disaster-recovery, bicep]
description: "Azure called the server protected before it had copied a single byte. I backed up a small ledger server, deleted a file, got it back, then rebuilt the whole server from the same backup, checking each restore with a checksum. Then I tore it all down and found that torn down and actually gone are different dates."
read_time: 6
---

A backup is only real once you have restored from it. The eleventh of my [Azure labs](/work/azure-labs/) put that to the test on a small Linux server holding a ledger of five fictional payments. I lost one file and got it back, then lost the whole server and got that back too.

The ledger came with a **SHA-256 checksum**, a fingerprint taken when the server was first built. So every restore was checked against that fingerprint, not against how the file looked.

<video controls muted loop playsinline preload="none" poster="/assets/posts/what-protected-means/step-1.png" width="1200" height="760" aria-label="Animation in six steps: the VM is enrolled in a Recovery Services vault, a snapshot is taken, the snapshot is copied to the vault, a deleted file is restored, the whole VM is restored as a new one, and the backups go into soft delete">
  <source src="/assets/work/azure-labs/11-backup-restore/backup-restore.mp4" type="video/mp4" />
</video>

## Protected, but nothing copied

I created a **Recovery Services vault**, the store that holds the backups, and gave the server a backup policy: one backup a night. Azure then marked the server as protected, with the backup pre-check passed.

There was not a single recovery point. Turning on backup enrols a server and schedules its first run; it copies nothing. Until that first run, "protected" only means a plan exists.

## Restorable in 8 minutes, finished in 27

So I ran **Backup now** and watched the job. An Azure VM backup has two phases. First it takes a **snapshot** of the disk, kept beside the VM. Then it copies that snapshot into the vault. The snapshot took 8 minutes; the copy to the vault took about 18 more (Figure 1).

![The backup job's sub-tasks: Take Snapshot completed after 8 minutes 10 seconds, Transfer data to vault in progress, Validate Backup not started.](/assets/posts/what-protected-means/11-14-snapshot-completed.png)

*Figure 1: Phase one done after 8 minutes. Phase two, the copy into the vault, has only just started.*

The snapshot was a recovery point by itself, the moment it finished. Azure calls this **Instant Restore**. The full job took 27 minutes, but only the first 8 stood between losing data and being able to get it back.

## One file back, beside the original

I deleted `payments.csv` on the server. Then I used **File Recovery**: Azure gives you a script which, run on the server, attaches the backup as a second disk, like plugging in a USB drive. You copy back only what you lost.

The attached backup could only be read as root, so the first copy failed. As root, the file came back, and the checksum matched (Figure 2).

![A terminal on vm-ledger-01: the backed-up ledger folder is listed from the mounted recovery point, payments.csv is copied back as root, and sha256sum prints payments.csv: OK.](/assets/posts/what-protected-means/11-20-file-restored-checksum-ok.png)

*Figure 2: The deleted file restored from the backup, byte for byte.*

File recovery puts the backup next to the server, never over it, so nothing you still have is touched. Cleaning up afterwards needed a hand: the script's `clean` step left three folders behind.

## The whole server, still using its old name

Next, **Restore VM**, which builds a brand new server from the same recovery point. It took 2 minutes 14 seconds, because it came from the snapshot rather than the vault. The new server had a new network card, a new address and no public IP.

Inside, the checksum matched again. And the server still called itself `vm-ledger-01` (Figure 3).

![A terminal on the restored VM: hostname vm-ledger-01, address 10.110.1.5, and payments.csv: OK.](/assets/posts/what-protected-means/11-27-restored-vm-checksum-ok.png)

*Figure 3: The restored server, at a new address, still using the original's name.*

The name inside Linux lives on the disk, and the restore copies the disk. Here that was harmless. On a domain network it would not be: the copy and the original would both claim one computer account. So a restored copy should not run beside the server it came from.

## Torn down is not the same as gone

Teardown is where the lab surprised me. I had planned to switch off **soft delete**, which keeps deleted backups recoverable for 14 days, to make cleanup quick. The vault had arrived with it set to **always on**, and always on cannot be turned off by anyone (Figure 4).

![The vault's Properties page: Soft Delete shows Enabled - Always On.](/assets/posts/what-protected-means/11-05-vault-properties-always-on.png)

*Figure 4: Soft delete, always on, on a vault that never asked for it.*

That is the point of it. The first thing ransomware does is delete the backups, and always-on soft delete means that a deletion, even by an administrator, can still be undone for two weeks.

So deleting the backup data put it into soft delete. Deleting the vault's resource group worked, and the vault went into soft delete too, with a purge date of 4 January 2027. The lab was torn down on 21 December, and it is actually gone on 4 January. Those are two different dates, and both are worth writing down.

Two other things outlived the teardown:

- **The restored server's disk and network card.** The server I built with Bicep took its disk with it when deleted. The one Azure Backup built did not (Figure 5). After a real restore, deleting the VM can leave a disk on the bill every month.
- **The snapshot.** The snapshots live in their own resource group, which still held the restore point an hour after the backup data was deleted.

![PowerShell after both VMs were deleted: the resource list still shows the restored VM's OS disk and network card.](/assets/posts/what-protected-means/11-31-vms-deleted-leftovers.png)

*Figure 5: What the restored server left behind when it was deleted.*

## What I took from it

**Protected is a plan, not a copy.** Until the first backup runs, there is nothing to restore.

**The snapshot is the first recovery point.** The vault copy is slower, and you do not have to wait for it to get data back.

**A file restore and a server restore buy different things.** One brings back what you lost beside what you have; the other builds a second server with the first one's name.

**Check a restore with a fingerprint.** "It looks right" is an opinion; a matching checksum is proof.

**Track two dates at teardown.** Torn down is the day you delete it. Actually gone is the day Azure purges it.

Every step, the timings and the Bicep rebuild are in the [Lab 11 write-up](/work/azure-labs/11-backup-restore/).
