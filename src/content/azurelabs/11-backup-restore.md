---
title: "Backup and restore"
n: 11
folder: "11-backup-restore"
motion: "backup-restore"
motionAlt: "One VM with a ledger file is enrolled in a Recovery Services vault, snapshotted, copied to the vault, a deleted file is restored, the whole VM is restored as a new one, and the backups go into soft delete"
motionCaption: "The lab in six steps, 8 seconds each, captioned at the top as they happen; the tracker along the bottom shows which step is playing. The times are the lab's real job timings. To go at your own pace, open the stills below or watch the video."
figure: "11.1"
hasVertical: true
---
<details>
<summary><b>Read it step by step (stills of Figure 11.1)</b></summary>

![Step 1](../../assets/work/azure-labs/11-backup-restore/steps/step-1.png)

*Figure 11.1, step 1: the VM is enrolled in the vault with an Enhanced policy, but no data has been copied yet.*

![Step 2](../../assets/work/azure-labs/11-backup-restore/steps/step-2.png)

*Figure 11.1, step 2: Backup now. The disk is snapshotted beside the VM in 8 minutes, and that snapshot is already a recovery point.*

![Step 3](../../assets/work/azure-labs/11-backup-restore/steps/step-3.png)

*Figure 11.1, step 3: the snapshot is copied into the vault and validated. The whole job took 27 minutes.*

![Step 4](../../assets/work/azure-labs/11-backup-restore/steps/step-4.png)

*Figure 11.1, step 4: payments.csv is deleted, the recovery point is mounted on the VM as a second disk, the file is copied back, and its checksum matches.*

![Step 5](../../assets/work/azure-labs/11-backup-restore/steps/step-5.png)

*Figure 11.1, step 5: Restore VM builds a new VM from the snapshot in 2 minutes 14 seconds, with no public IP and the old hostname. Staging stays empty.*

![Step 6](../../assets/work/azure-labs/11-backup-restore/steps/step-6.png)

*Figure 11.1, step 6: teardown. The backup data, then the vault itself, go into soft delete for 14 days; the restored VM's disk and NIC were left behind.*

</details>

> **Intent:** Back a VM up to a Recovery Services vault, then restore a single file and the whole VM. A backup is only real once restored.

> **Status:** tested (21 Dec 2026). Groundwork deployed from Bicep; vault, policy, backup, file recovery and VM restore done in the portal; the protection rebuilt in Bicep and checked with what-if. Everything torn down 21 Dec 2026; the vault sits in soft delete until 4 Jan 2027, when Azure purges it.

> **Method:** the VM, network and staging storage are familiar groundwork, so they come from Bicep. The protection (vault, policy, backup, restores) is the new part, so it is built by hand first.

## What this lab is

Biira Bank keeps a small ledger of payments on a Linux server. This lab
protects that server with Azure Backup and then proves the protection works
the only way that counts: by losing data and getting it back. First one
deleted file, then the whole server.

Every restore is checked with a **SHA-256 checksum** written when the server
was built, so "it looks right" is replaced by "it is byte for byte the same".

## Questions

1. Which backup phase must finish before a file can be restored: the snapshot, or the copy to the vault?
2. When backup is enabled, does a first backup run straight away, or only at the scheduled time?
3. How many minutes from "Backup now" until a file could be restored?
4. Does a restored VM come back with the original's public IP?
5. Does a restore from the snapshot use the staging storage account?
6. Once the soft-delete days are up, does Azure delete the vault by itself, or does it stay until someone deletes it?
7. After "Stop backup, delete data", does the backup item disappear from the vault or stay with a new status?
8. When a VM is deleted, do its disk and NIC go with it?

### Predictions (written before testing)

1. The snapshot, because the vault copy is made from the snapshot.
2. Nothing until 11 PM, the scheduled time.
3. About 10 minutes.
4. Not the same public IP, because the original VM still holds it.
5. No, nothing goes in the staging account.
6. It stays until I delete it.
7. It stays, with a different status.
8. They are deleted with it.

## Key ideas, from zero

- **Recovery Services vault:** the store that holds backups and the settings
  for keeping them. The AWS counterpart is an AWS Backup vault.
- **Backup policy:** *when* a backup runs and *how long* each copy is kept.
  Many VMs can share one policy.
- **One VM backup is two phases.** First a **snapshot** of the disks, kept
  beside the VM (the *snapshot tier*); then that snapshot is **copied into the
  vault** (the *vault tier*). Each finished backup is a **recovery point**.
  Because the snapshot is a recovery point on its own, you can restore from it
  before the vault copy finishes. Azure calls this **Instant Restore**.
- **Standard vs Enhanced policy:** Enhanced allows several backups a day and
  keeps snapshots up to 30 days instead of 5. It is also the **only** kind that
  protects a **Trusted Launch** VM, which every VM in these labs is. Once a VM
  uses Enhanced, it can never go back to Standard.
- **Trusted Launch** protects the VM while it starts: **Secure Boot** runs only
  signed boot software, a **vTPM** (virtual security chip) records what loaded,
  and integrity monitoring compares that record against a known good start.
- **Consistency:** *crash consistent* is like pulling the plug then copying the
  disk; *file-system consistent* (what Linux gets here) briefly freezes the disk
  so every file is whole; *application consistent* also tells apps such as
  databases to save cleanly first.
- **Three ways back:** **file recovery** mounts a recovery point on a running
  machine like a USB drive, so you copy back only what you lost; **restore VM**
  builds a whole new VM; **restore disks** returns only the disks.
- **Staging location:** a storage account in the same region that a full-VM
  restore can use as a workspace while it rebuilds.
- **Storage redundancy:** the vault defaults to GRS (a copy in a second
  region). LRS is cheaper. It can only be changed before the first backup.
- **Soft delete:** deleted backups are kept, recoverable, for 14 days before
  they are purged. **Always-on** soft delete can never be turned off, by
  anyone. It exists because the first move of a ransomware gang is to delete
  the backups.

## Architecture

![Lab 11 architecture as built: one VM in zone 1 protected by a vault and an Enhanced policy, a snapshot in its own resource group, a file restored by mounting it and a new VM built from it, and an unused staging account](../../assets/work/azure-labs/11-backup-restore/architecture.png)

*Figure 11.2: Lab 11 as built, drawn as a reference architecture: the snapshot and vault tiers, the two restores, the configuration and the validation results. Source: [`diagrams/architecture.drawio`](https://github.com/noble-antwi/az-104-labs/blob/master/11-backup-restore/diagrams/architecture.drawio), generated by [`scripts/diagrams/lab11_drawio.py`](https://github.com/noble-antwi/az-104-labs/blob/master/scripts/diagrams/lab11_drawio.py).*

## What gets built

| Resource | Settings | Built with |
|---|---|---|
| `rg-lab-backup` | East US | Bicep |
| `vnet-lab-backup`, `snet-app`, `nsg-ledger` | `10.110.0.0/16`, `10.110.1.0/24`, SSH from the owner's IP only (passed at deploy time, never stored) | Bicep |
| `vm-ledger-01` | `10.110.1.4`, zone 1, B2ats_v2, Ubuntu 24.04, Trusted Launch, public IP, `/srv/ledger/payments.csv` and its SHA-256 written by cloud-init | Bicep |
| `stlabbkp…` | Standard LRS storage account, the staging location for a VM restore | Bicep |
| `rsv-lab-backup` | Recovery Services vault, LRS, immutability off, soft delete 14 days | Portal |
| `pol-ledger-enhanced` | Enhanced, daily 23:00, snapshots kept 2 days in `rg-lab-backup-snaps`, daily points kept 15 days | Portal |
| `vm-ledger-restored` | Built by the restore: `10.110.1.5`, zone 1, no public IP | Portal (restore) |
| The protection | Rebuilt as code: [`bicep/backup.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/11-backup-restore/bicep/backup.bicep) | Bicep (what-if) |

## Build it

### 1. The ledger server (Bicep)

[`bicep/main.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/11-backup-restore/bicep/main.bicep) creates the resource group and calls
[`bicep/vm.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/11-backup-restore/bicep/vm.bicep). The SSH key and the home IP are read at
deploy time, so neither is stored in the repo:

```powershell
az deployment sub create -l eastus -n lab11-base -f main.bicep -p adminPublicKey="$(Get-Content $HOME\.ssh\vm-lab-01.pub)" homeIp="$((Invoke-RestMethod https://api.ipify.org))/32"
```

On the VM, the ledger and its fingerprint check out (Figure 11.3):

```bash
cat /srv/ledger/payments.csv; cd /srv/ledger && sha256sum -c payments.sha256
```

![The five fictional payments and payments.csv: OK](../../assets/work/azure-labs/11-backup-restore/11-01-ledger-checksum-ok.png)

*Figure 11.3: The data to protect. `sha256sum -c` compares the file against the fingerprint taken at first boot.*

### 2. The vault (portal)

Recovery Services vaults → **Create**. Basics: `rg-lab-backup`,
`rsv-lab-backup`, East US.

| Tab | Setting | Why |
|---|---|---|
| Redundancy | **Locally-redundant** | Enough for a lab; locks at the first backup |
| Vault properties | Immutability **off** | Immutability would block deleting backups at teardown |
| Vault properties | Soft delete retention **14** days | The minimum; the screen has no off switch |
| Vault properties | Identity off, Microsoft-managed key | Only needed for customer-managed keys or private endpoints |
| Networking | Public access | |

![Backup storage redundancy set to Locally-redundant](../../assets/work/azure-labs/11-backup-restore/11-02-vault-redundancy-lrs.png)

*Figure 11.4: Redundancy, chosen at creation.*

![Vault properties: immutability, soft delete retention 14 days, identity and encryption](../../assets/work/azure-labs/11-backup-restore/11-03-vault-properties-create.png)

*Figure 11.5: Vault properties. Immutability was ticked by default here and was unticked before creating.*

![Review: LRS, immutability disabled, soft delete 14, public access](../../assets/work/azure-labs/11-backup-restore/11-04-vault-review.png)

*Figure 11.6: Review before creating.*

The plan was to turn soft delete off afterwards for an easy teardown. The
vault's Properties page said otherwise (Figure 11.7): **Soft Delete: Enabled -
Always On**. The vault was created that way; the CLI showed
`softDeleteState: AlwaysON`. New vaults now get always-on soft delete by
default, and always-on cannot be undone.

![Vault properties showing Soft Delete Enabled - Always On](../../assets/work/azure-labs/11-backup-restore/11-05-vault-properties-always-on.png)

*Figure 11.7: Always-on soft delete on a vault that was never asked for it.*

### 3. The policy and the VM (portal)

Vault → **+ Backup** → Azure → Virtual machine. The page warned that LRS
cannot be changed later (Figure 11.8). The built-in `EnhancedPolicy` takes 4
backups a day and keeps them 30 days (Figure 11.9), so a new policy was made
instead.

![Backup goal with the warning that storage replication cannot be changed later](../../assets/work/azure-labs/11-backup-restore/11-06-backup-goal.png)

*Figure 11.8: The last warning before redundancy locks.*

![The built-in EnhancedPolicy: every 4 hours for 12 hours, 30 days retention](../../assets/work/azure-labs/11-backup-restore/11-07-default-enhanced-policy.png)

*Figure 11.9: The default Enhanced policy, not used.*

| Field | Value |
|---|---|
| Policy name | `pol-ledger-enhanced` |
| Frequency, time, zone | Daily, 11:00 PM, Central America Standard Time (UTC-6) |
| Instant restore | 2 days |
| Daily retention | 15 days; weekly, monthly, yearly off |
| Consistency | "Only crash consistent" left unticked, so file-system consistent |
| Azure Backup resource group | `rg-lab-backup-snaps` (Azure adds a number) |

That last field matters at teardown: **the instant restore snapshots live in a
separate resource group**, not in the vault or the lab's group. Naming it means
it cannot be missed.

![Policy schedule: daily at 11 PM, 2 days instant restore, 15 days daily retention](../../assets/work/azure-labs/11-backup-restore/11-08-policy-schedule-retention.png)

*Figure 11.10: Schedule and retention.*

![Consistency type and the Azure Backup resource group named rg-lab-backup-snaps](../../assets/work/azure-labs/11-backup-restore/11-09-policy-consistency-backup-rg.png)

*Figure 11.11: Consistency and where the snapshots will live.*

![Configure backup with the new policy and vm-ledger-01 added](../../assets/work/azure-labs/11-backup-restore/11-10-configure-backup-vm-added.png)

*Figure 11.12: The VM added, before Enable backup.*

After **Enable backup** the item showed **Backup Pre-Check: Passed** and
**Warning (Initial backup pending)**, with no restore point (Figure 11.13).
Enabling backup enrols the VM; it copies nothing.

![Backup item with Pre-Check Passed and Initial backup pending](../../assets/work/azure-labs/11-backup-restore/11-11-initial-backup-pending.png)

*Figure 11.13: Protected, but not yet backed up.*

## Test it

### Back up now

Backup item → **Backup now**, kept until 25 Dec. The job has three
sub-tasks, and the two phases are plain to see (Figures 11.14 to 11.16):

| Sub-task | Took |
|---|---|
| Take Snapshot | 8 min 10 s |
| Transfer data to vault | about 18 min |
| Validate Backup | about 1 min |
| **Whole job** | **27 min 17 s** |

![Backup jobs: Configure backup completed, Backup in progress](../../assets/work/azure-labs/11-backup-restore/11-12-backup-jobs.png)

*Figure 11.14: The jobs list.*

![Job details: Take Snapshot in progress, Transfer data to vault not started](../../assets/work/azure-labs/11-backup-restore/11-13-backup-job-subtasks.png)

*Figure 11.15: Phase one running.*

![Take Snapshot completed after 8 minutes 10 seconds, transfer in progress](../../assets/work/azure-labs/11-backup-restore/11-14-snapshot-completed.png)

*Figure 11.16: The snapshot done, the vault copy started.*

As soon as the snapshot finished, the recovery point existed with type
**Snapshot** (`InstantRP` in the CLI), while the vault copy was still running.
Its time, 1:58:05 PM, is when the snapshot **started**. The backup item page
also showed "Last backup status: Success 12/31/2000", a placeholder date
until the first job completes (Figure 11.17).

![Backup item with one file-system consistent recovery point of type Snapshot](../../assets/work/azure-labs/11-backup-restore/11-15-backup-item-snapshot-point.png)

*Figure 11.17: One recovery point, in the snapshot tier only.*

### Restore one file

The file was deleted on the VM (Figure 11.19), then Backup item → **File
Recovery**: pick the point, **Download Script**, note the one-time password
(Figures 11.18 and 11.20).

![Select restore point pane with the 1:58:05 PM file-system consistent snapshot](../../assets/work/azure-labs/11-backup-restore/11-16-file-recovery-select-point.png)

*Figure 11.18: Choosing the recovery point.*

![payments.csv removed: only README and payments.sha256 remain](../../assets/work/azure-labs/11-backup-restore/11-17-ledger-deleted.png)

*Figure 11.19: The loss.*

![File Recovery page: select point, download script, unmount](../../assets/work/azure-labs/11-backup-restore/11-18-file-recovery-steps.png)

*Figure 11.20: The three steps: point, script, unmount.*

The script was copied to the VM with `scp` and run with `sudo python3`. It
connected over iSCSI and mounted the recovery point's disk as `/dev/sdb`
(Figure 11.21): Volume1 is the root file system, Volume3 the EFI partition
Secure Boot uses, Volume4 `/boot`.

![The recovery script mounting four volumes of the recovery point under a timestamped folder](../../assets/work/azure-labs/11-backup-restore/11-19-ilr-script-mounted.png)

*Figure 11.21: The backup attached as a second disk. The password line is covered.*

The mount folder is root-only (`drwxrwx--- root root`), so copying as the
normal user failed with "No such file or directory". As root:

```bash
sudo bash -c 'cp /home/azureuser/vm-ledger-01-*/Volume1/srv/ledger/payments.csv /srv/ledger/' && cd /srv/ledger && sha256sum -c payments.sha256
```

![The backed-up ledger listed, copied back, and payments.csv: OK](../../assets/work/azure-labs/11-backup-restore/11-20-file-restored-checksum-ok.png)

*Figure 11.22: The file back, byte for byte.*

Then **Unmount Disks** in the portal, and the script again with `clean`
(Figures 11.23 and 11.24). `/dev/sdb` was gone, but three timestamped folders
remained, one per script run, holding iSCSI configs, logs and a copy of the
tunnel script. They were removed by hand, with the script itself
(Figure 11.25).

![Unmount successful](../../assets/work/azure-labs/11-backup-restore/11-21-unmount-successful.png)

*Figure 11.23: The connection to the recovery point closed.*

![The clean run, lsblk showing only sda, and three leftover folders](../../assets/work/azure-labs/11-backup-restore/11-22-clean-lsblk.png)

*Figure 11.24: Detached, but not tidy.*

![The leftover folders' contents, then removed](../../assets/work/azure-labs/11-backup-restore/11-23-leftover-folders-removed.png)

*Figure 11.25: What `clean` left behind.*

### Restore the whole VM

Backup item → **Restore VM** → Create new: `vm-ledger-restored`, zone 1,
`vnet-lab-backup`, `snet-app`, staging `stlabbkp…` (Figures 11.26 to 11.28).
The portal noted that a restore in the **same zone** uses the snapshot tier;
a different zone or subscription would use the vault. With no managed identity,
a failed restore would leave its pieces for a person to clean up.

![Restore parameters: create new VM in zone 1 with the staging location](../../assets/work/azure-labs/11-backup-restore/11-24-restore-vm-parameters.png)

*Figure 11.26: Restore parameters.*

![Advanced parameters: managed identity disabled](../../assets/work/azure-labs/11-backup-restore/11-25-restore-vm-advanced.png)

*Figure 11.27: No identity for automatic cleanup.*

![Review: data store Snapshot and Vault-Standard, create new in rg-lab-backup](../../assets/work/azure-labs/11-backup-restore/11-26-restore-vm-review.png)

*Figure 11.28: The point now in both tiers.*

The restore took **2 min 14 s**. Its sub-task was still called "Transfer data
from vault" though it took 0 seconds and the staging account held nothing,
not even a container. The new VM had a new NIC at `10.110.1.5` and **no public
IP**, so it was reached through `vm-ledger-01` with an SSH ProxyCommand.
Inside, the checksum matched (Figure 11.29), and the **hostname was
`vm-ledger-01`**: the name inside Linux lives on the disk, and the disk is a
copy.

![On the restored VM: hostname vm-ledger-01, IP 10.110.1.5, payments.csv: OK](../../assets/work/azure-labs/11-backup-restore/11-27-restored-vm-checksum-ok.png)

*Figure 11.29: The whole server back, still calling itself vm-ledger-01.*

## What I found

1. **Predictions 1 and 2 were right.** The snapshot is enough to restore from,
   and enabling backup copies nothing until the first run.
2. **Prediction 3 was close:** restorable after 8 minutes, not 10. The whole
   first job took 27, but only the first 8 stood between losing data and
   getting it back.
3. **A recovery point's time is when the snapshot started**, not when the job
   finished. It captures the disk as it was at 1:58:05 PM.
4. **File recovery restores beside, not over.** The backup appears as a second
   disk, root-only, and you copy back what you choose. The script also needed a
   Python module removed in Python 3.12 and offered to install a replacement;
   a server with no internet access would fail there. `clean` left folders
   behind, and the script printed its password on screen.
5. **Predictions 4 and 5 were right, more than expected.** The restored VM got
   no public IP at all, and the staging account stayed empty because the
   restore came from the snapshot. Sub-task names are not evidence: "Transfer
   data from vault" ran for 0 seconds.
6. **A restore copies the disk, not the VM's Azure identity.** New NIC, new
   IP, and the old hostname. On a domain network the clone and the original
   would fight over one computer account, so a restored copy must not run next
   to its original there.
7. **Always-on soft delete arrives by default.** The vault was created with it,
   and it cannot be switched off by anyone. That is the protection: deleted
   backups stay recoverable for 14 days.
8. **Prediction 7 was right:** after "delete backup data" the item stayed, as
   ProtectionStopped with 13 days 23 hours left. "Retain backup data", the other
   choice, keeps the points and the bill forever, ignoring the policy.
9. **Prediction 8 was half right.** `vm-ledger-01`, built by Bicep with
   `deleteOption: Delete`, took its disk and NIC with it. `vm-ledger-restored`,
   built by Azure Backup, left both behind (disk set to Detach). After a real
   restore, deleting the VM leaves a disk billing every month.
10. **The snapshot outlived the backup data.** An hour after "delete backup
    data", `rg-lab-backup-snaps1` still held the restore point collection.
    Deleting the group by hand failed: the collection's delete returned
    `ResourceDeletionFailed`, with its one restore point in a Failed state.
11. **Prediction 6 was wrong, and so was my teardown plan.** I expected the
    vault, and so its resource group, to be undeletable until the soft-deleted
    data was purged. Deleting the group **succeeded**: the vault itself went
    into soft delete (listed under deleted vaults) with the same purge time as
    its data, 4 January 2027. Nothing has to be deleted later; Azure purges it.

## Rebuild it as code

[`bicep/backup.bicep`](https://github.com/noble-antwi/az-104-labs/blob/master/11-backup-restore/bicep/backup.bicep) describes the protection built in
the portal: the vault (LRS, always-on soft delete, immutability off), the
Enhanced policy, and the VM enrolled in it. The backups and restores are
actions, not resources, so they are not in the template.

```powershell
az deployment group what-if -g rg-lab-backup -f backup.bicep
```

What-if against the portal build, before teardown:

| Resource | Result |
|---|---|
| `pol-ledger-enhanced` | **NoChange**: an exact match |
| `rsv-lab-backup` | Modify: only the `owner` and `autoDelete` tags, which the portal form did not set |
| Protected VM | Modify: only read-only status (last backup, health), which a template cannot set |

The first what-if also showed two settings the portal had set silently:
cross-subscription restore enabled, and the always-on state. Both are now
declared in the file.

## Not covered

- **Restore disks** and **Replace existing** (swapping the original VM's disk).
- **Cross Region Restore**, which needs a GRS vault.
- Backup alerts, Backup center reports, and multi-user authorization with a
  resource guard.

## Cost

Well under a dollar: one small VM, a Standard public IP and a storage account
for a few hours, plus a restored VM for about 20 minutes. Azure Backup charges
a protected instance fee (about $5 a month for a VM under 50 GB, pro-rated)
plus storage for the snapshot and the vault copy, a few GB for a few hours.
Soft-deleted data is free for its 14 days. The rebuild was checked with
what-if, which is free.

## Teardown

21 Dec 2026, in this order:

1. Backup item → **Stop backup** → **Delete backup data** (Figures 11.30 to
   11.32). The data went into soft delete.
2. Both VMs deleted, then the restored VM's disk and NIC, which stayed behind
   (Figure 11.33), then the public IP, VNet, NSG and staging account
   (Figure 11.34).
3. The snapshot group: `az group delete -n rg-lab-backup-snaps1 --yes --no-wait`.
   The first attempt failed on the restore point collection (finding 10).
4. The lab group: `az group delete -n rg-lab-backup --yes --no-wait`. It
   succeeded; the vault waits in soft delete and is purged on 4 Jan 2027.

![Stop backup with Retain backup data and its pricing note](../../assets/work/azure-labs/11-backup-restore/11-28-stop-backup-retain.png)

*Figure 11.30: The option not taken: retain, and keep paying.*

![Stop backup with Delete backup data and the name confirmation](../../assets/work/azure-labs/11-backup-restore/11-29-stop-backup-delete.png)

*Figure 11.31: Delete backup data.*

![The backup item still listed, Backup disabled, with its recovery point](../../assets/work/azure-labs/11-backup-restore/11-30-backup-item-soft-deleted.png)

*Figure 11.32: Deleted, but still there: soft delete.*

![After deleting both VMs: the restored VM's disk and NIC remain](../../assets/work/azure-labs/11-backup-restore/11-31-vms-deleted-leftovers.png)

*Figure 11.33: What the restored VM left behind.*

![Only rsv-lab-backup left in the group](../../assets/work/azure-labs/11-backup-restore/11-32-only-vault-left.png)

*Figure 11.34: Everything else gone.*
