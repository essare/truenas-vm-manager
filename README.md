# TrueNAS VM Manager

A small web UI for listing, creating, and controlling virtual machines on a TrueNAS host.

TypeScript · [Bun](https://bun.sh) · Docker · React

## Screenshots

| VM List Home page | VM Creation Wizard (Basic settings) | VM Creation Wizard (CPU & Memory configuration) |
| :---: | :---: | :---: |
| [![VM List Home page](docs/screenshots/vm-list-home.png)](docs/screenshots/vm-list-home.png) | [![VM Creation Wizard (Basic settings)](docs/screenshots/create-wizard-basics.png)](docs/screenshots/create-wizard-basics.png) | [![VM Creation Wizard (CPU & Memory configuration)](docs/screenshots/create-wizard-cpu-memory.png)](docs/screenshots/create-wizard-cpu-memory.png) |

## Features

- Dashboard with running / stopped totals, VM descriptions, and guest OS icons inferred from names and descriptions
- **Cards** or **List** layout, remembered per browser
- **Search** by VM name or description, and filter by OS (**All**, **Windows**, **Linux**, **FreeBSD**)
- **Create VM** wizard (`/vms/new`): seven steps with selection cards (basics, CPU & memory, disk, network, media, GPU, confirm); jump back to any step you've already visited
- ISO pick-list shows the detected OS icon and file size for each image
- Start / restart / power off with live status polling
- Optional **Start VM after creation** on create (default on)
- ISO media directory in onboarding and **Settings** (optional; enables installer pick-list)
- App password gate and encrypted TrueNAS API key storage
- Docker images on **Docker Hub** and **GHCR**

### Phase 1 scope

Create and power actions only. Not yet supported: edit or delete VMs, ISO upload through this app, attach existing zvols, or multiple disks/NICs at create time.

## Run in Docker

Save the following as **`docker-compose.yml`** (same as [`docker-compose.yml`](./docker-compose.yml) in this repository), then set a strong **`SESSION_SECRET`**.

```yaml
# TrueNAS VM Manager — edit SESSION_SECRET, then `docker compose up -d`.

services:
  truenas-vm-manager:
    image: docker.io/essayoub/truenas-vm-manager:latest
    container_name: truenas-vm-manager
    restart: unless-stopped
    ports:
      - "8787:8787"
    environment:
      HOST: "0.0.0.0"
      PORT: "8787"
      DATA_DIR: "/data"
      # Rotate in production (min 16 chars; prefer a long random string)
      SESSION_SECRET: "change-me-to-a-long-random-string"
    volumes:
      - truenas-vm-manager-data:/data

volumes:
  truenas-vm-manager-data:
```

Then:

```bash
docker compose up -d
```

Open **`http://<host>:8787/`**. On first use, set the application password, then connect your TrueNAS host with an API key.

**TrueNAS SCALE / Apps:** create a custom app from this compose file (or the image above). Map host port `8787` (or another free port) and keep a persistent volume on `/data` so setup and the encrypted TrueNAS config survive upgrades.

**Images:** `docker.io/essayoub/truenas-vm-manager` and `ghcr.io/<github-owner>/truenas-vm-manager` — tags like **`latest`**, **`main`**, **`2.0.0`** / **`v2.0.0`**.

**Important:** when connecting TrueNAS, use the HTTPS UI URL (for example `https://192.168.1.10:443`). Plain `http://` causes TrueNAS to **disable** the API key.

**API key roles (TrueNAS SCALE 25.10):** grant at least **`VM_READ`** and **`VM_WRITE`** for listing VMs, wizard lookups, `vm.create`, and start/restart/poweroff. For the installation media step, the key must be allowed to call `filesystem.listdir` on your ISO folder — typically **`READONLY_ADMIN`**, or another role that includes filesystem read (match what your TrueNAS version requires for directory listing). If you use the optional GPU passthrough step, isolated GPU discovery may also need **advanced / system read** access (`system.advanced.config`, `system.advanced.get_gpu_pci_choices`). Pool and network lookups use standard VM and interface APIs; if a lookup is empty, check roles before assuming missing hardware.

## Dashboard

The header shows the app name, total / running / stopped counts, and the **Create VM** and **Settings** actions.

Above the VM list, the toolbar has:

- **Search** — case-insensitive match on VM name and description
- **OS filter** — All, Windows, Linux (Ubuntu, Debian, Fedora, CentOS, RHEL, Arch, SUSE, Alpine, Kali, Raspberry Pi and generic Linux), or FreeBSD; macOS, Android and unknown guests appear under **All**
- **Cards / List** toggle on the right

Search and OS filter combine. When a filter is active the toolbar shows how many VMs match (for example `2 of 7`) with **Clear filters**. Filters reset on reload; the layout choice is saved in the browser.

## Create VM wizard

From the dashboard, open **Create VM** to run the full-page wizard. Each step uses card-style choices (similar to cloud “create droplet” flows). Use **Back** / **Next**, or click a step you've already reached to jump to it:

1. **Basics** — name, guest OS, optional display
2. **CPU & Memory** — curated plans or custom topology
3. **Disk** — new zvol on a dataset, size, and controller mode
4. **Network** — NIC and adapter type
5. **Media** — pick a `.iso` from the configured folder, or **Skip**
6. **GPU** — optional isolated GPU, or skip
7. **Confirm** — review and create; **Start VM after creation** is on by default

If create succeeds but start fails, the app still reports the new VM and shows a warning (the VM remains stopped).

### ISO media directory

Set an absolute path on the TrueNAS host that contains installer images, for example `/mnt/tank/isos`.

- **Onboarding:** optional **ISO media directory** field when you connect (host + API key).
- **Settings:** change the path later without rotating the API key (`PATCH /api/truenas/settings`).

The path is optional: you can run the wizard without it and choose **Skip** on the media step. To select an ISO, configure a valid folder with at least one `*.iso` file. The server validates the path when you save by listing that directory via TrueNAS.

## Manual smoke (create wizard)

After deployment or local `bun run dev`:

1. Fresh or existing unlock → set **ISO media directory** in **Settings** to a real `/mnt/.../isos` with at least one `.iso`.
2. Dashboard → **Create VM** → complete a Linux flow with an ISO → **Start VM after creation** ON → VM appears **RUNNING**.
3. Create again with **Skip** media and start OFF → VM **STOPPED**.
4. Confirm start / restart / power off still work on both VMs.
5. On the dashboard, search by name and by description, switch OS filters, and toggle Cards / List.

## Development

1. Copy the example environment file and set a strong session secret:

   ```sh
   cp .env.example .env
   ```

2. Install dependencies:

   ```sh
   bun install
   ```

3. Run the API and web servers:

   ```sh
   bun run dev:server
   ```

   ```sh
   bun run dev:web
   ```

Open the Vite URL shown by the web development server.

## Testing

```sh
bun run test
```

Avoid bare `bun test` from the repository root; it does not apply the web package's Vitest/jsdom configuration.

## Production (without Docker)

```sh
bun run build
bun run start
```

The server serves the API and the built web application from `web/dist`.
