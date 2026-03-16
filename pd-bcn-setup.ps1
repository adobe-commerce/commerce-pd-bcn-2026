# PD BCN Workshop Setup Script for Windows
# Run this script in PowerShell

param(
    [switch]$SkipPrereqs
)

# Function to write colored output
function Write-Step {
    param($Message)
    Write-Host "`n*************************************************`n" -ForegroundColor Cyan
    Write-Host $Message -ForegroundColor White
}

# Function to check command existence
function Test-CommandExists {
    param($Command)
    $null -ne (Get-Command $Command -ErrorAction SilentlyContinue)
}

# Check prerequisites
if (-not $SkipPrereqs) {
    Write-Step "Checking prerequisites"

    # Check git installation
    Write-Host "`nChecking git installation..." -ForegroundColor Yellow
    if (-not (Test-CommandExists git)) {
        Write-Host "ERROR: git is not installed. Please install git and try again." -ForegroundColor Red
        exit 1
    }
    git --version

    # Check Node.js version (must be exactly 22)
    Write-Host "`nChecking Node.js version..." -ForegroundColor Yellow
    if (-not (Test-CommandExists node)) {
        Write-Host "ERROR: Node.js is not installed. Please install Node.js 22." -ForegroundColor Red
        exit 1
    }

    $nodeVersion = (node --version) -replace 'v', ''
    $nodeMajorVersion = [int]($nodeVersion -split '\.')[0]
    $requiredNodeMajor = 22
    Write-Host "Found Node.js version: v$nodeVersion"

    if ($nodeMajorVersion -ne $requiredNodeMajor) {
        Write-Host "ERROR: Node.js version must be any version of $requiredNodeMajor. Found: v$nodeVersion" -ForegroundColor Red
        exit 1
    }
    Write-Host "Node.js version is correct" -ForegroundColor Green

    # Check npm version (should be 9 or higher)
    Write-Host "`nChecking npm version..." -ForegroundColor Yellow
    if (-not (Test-CommandExists npm)) {
        Write-Host "ERROR: npm is not installed. Please install npm 9 or higher." -ForegroundColor Red
        exit 1
    }

    $npmVersion = npm --version
    $npmMajorVersion = [int]($npmVersion -split '\.')[0]
    $requiredNpmMajor = 9
    Write-Host "Found npm version: $npmVersion"

    if ($npmMajorVersion -lt $requiredNpmMajor) {
        Write-Host "ERROR: npm version must be $requiredNpmMajor or higher. Found: $npmVersion" -ForegroundColor Red
        exit 1
    }
    Write-Host "npm version is sufficient" -ForegroundColor Green

    Write-Host "`nAll prerequisites met!`n" -ForegroundColor Green
}
else {
    Write-Step "Skipping prerequisite checks"
}

# Install aio cli
Write-Step "Installing aio cli"
npm install -g @adobe/aio-cli

# Install aio commerce plugin
Write-Step "Installing aio commerce plugin"
aio plugins:install https://github.com/adobe-commerce/aio-cli-plugin-commerce

# Install aio runtime plugin
Write-Step "Installing aio runtime plugin"
aio plugins:install @adobe/aio-cli-plugin-runtime

# Install aio app dev plugin
Write-Step "Installing aio app dev plugin"
aio plugins:install @adobe/aio-cli-plugin-app-dev

# aio config clear
Write-Step "Clearing aio config"
aio config clear

Write-Host "`n*************************************************" -ForegroundColor Cyan
Write-Host "Setup complete!" -ForegroundColor Green
Write-Host "*************************************************`n" -ForegroundColor Cyan
