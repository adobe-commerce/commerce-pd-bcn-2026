# PD BCN Commerce Workshop Setup

This repository contains a setup script for the Partner Day Barcelona workshop that automates the installation and configuration of required tools.

## Prerequisites

- **Node.js** version 22 (any minor/patch version)
- **npm** version 9 or higher
- **git** installed and configured

## What This Script Does

The setup script performs the following tasks in order:

1. **Prerequisite Checks** - Verifies that git, Node.js 22, and npm 9+ are installed
2. **Adobe I/O CLI Installation** - Installs the Adobe I/O CLI globally
3. **Plugin Installation** - Installs Commerce, Runtime, and App Dev plugins for Adobe I/O CLI
4. **Config Reset** - Clears existing Adobe I/O CLI configuration

## Usage

### macOS/Linux

#### Standard Setup (with prerequisite checks)

```bash
./pd-bcn-setup.sh
```

#### Skip Prerequisite Checks

If you're certain your environment meets the requirements, you can skip the prerequisite checks:

```bash
./pd-bcn-setup.sh --skip-prereqs
```

### Windows (PowerShell)

#### Standard Setup (with prerequisite checks)

```powershell
.\pd-bcn-setup.ps1
```

#### Skip Prerequisite Checks

```powershell
.\pd-bcn-setup.ps1 -SkipPrereqs
```

**Note for Windows users:** You may need to enable script execution in PowerShell. Run PowerShell as Administrator and execute:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

## Script Options

### macOS/Linux
- `--skip-prereqs` - Skip the prerequisite version checks for Node.js, npm, and git

### Windows (PowerShell)
- `-SkipPrereqs` - Skip the prerequisite version checks for Node.js, npm, and git

## What Gets Installed

- **Adobe I/O CLI** (`@adobe/aio-cli`)
- **Commerce Plugin** for Adobe I/O CLI
- **Runtime Plugin** for Adobe I/O CLI (`@adobe/aio-cli-plugin-runtime`)
- **App Dev Plugin** for Adobe I/O CLI (`@adobe/aio-cli-plugin-app-dev`)

## Troubleshooting

If you encounter issues:

1. Ensure you have the correct Node.js and npm versions installed
2. Check that you have proper git credentials configured
3. Try running with `--skip-prereqs` (macOS/Linux) or `-SkipPrereqs` (Windows) if you've already verified your prerequisites manually
