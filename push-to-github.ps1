# ============================================================
# T-Code GitHub 仓库创建与推送脚本
# 使用方法: 在 PowerShell 中运行此脚本
# ============================================================

param(
    [Parameter(Mandatory=$true)]
    [string]$GitHubToken,
    [string]$RepoName = "t-code",
    [string]$Description = "T-Code: Universal AI Agent Desktop App - Electron + React + Express, supporting multiple LLM providers (OpenAI, Anthropic, Google, DeepSeek, Qwen, etc.)"
)

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  T-Code GitHub 仓库创建与推送工具" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: 获取 GitHub 用户名
Write-Host "[1/6] 获取 GitHub 用户信息..." -ForegroundColor Yellow
try {
    $userResponse = Invoke-RestMethod -Uri "https://api.github.com/user" -Headers @{
        Authorization = "Bearer $GitHubToken"
        Accept = "application/vnd.github.v3+json"
    } -Method Get
    $username = $userResponse.login
    Write-Host "  -> 用户名: $username" -ForegroundColor Green
} catch {
    Write-Host "  -> 错误: 无法获取用户信息，请检查 Token 是否有效" -ForegroundColor Red
    Write-Host "  -> $_" -ForegroundColor Red
    exit 1
}

# Step 2: 创建公开仓库
Write-Host "[2/6] 创建公开仓库 '$RepoName'..." -ForegroundColor Yellow
try {
    $body = @{
        name = $RepoName
        description = $Description
        private = $false
        auto_init = $false
        has_issues = $true
        has_projects = $true
        has_wiki = $true
    } | ConvertTo-Json

    $repoResponse = Invoke-RestMethod -Uri "https://api.github.com/user/repos" -Headers @{
        Authorization = "Bearer $GitHubToken"
        Accept = "application/vnd.github.v3+json"
    } -Method Post -Body $body -ContentType "application/json"

    Write-Host "  -> 仓库已创建: $($repoResponse.html_url)" -ForegroundColor Green
} catch {
    $errorMsg = $_.ErrorDetails.Message
    if ($errorMsg -like "*name already exists*") {
        Write-Host "  -> 仓库 '$RepoName' 已存在，将直接推送代码" -ForegroundColor Yellow
    } else {
        Write-Host "  -> 创建仓库失败: $errorMsg" -ForegroundColor Red
        exit 1
    }
}

# Step 3: 配置 Git
Write-Host "[3/6] 配置 Git..." -ForegroundColor Yellow
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectDir

# 确保 .gitignore 存在且完整
$gitignoreContent = @"
# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
lerna-debug.log*
server.log
server.err.log
vite.log
vite.err.log

# Runtime data
.automations.json
.tmp-code-runner/
.workbuddy/
.codex/

node_modules
dist
dist-ssr
t-code-dist/
release/
release-packaged/
*.local

# Secrets and local credentials
.env
.env.*
!.env.example
*.pem
*.key
*.p12
*.pfx
*.crt
*.cer
id_rsa*
id_dsa*
*.sqlite
*.db

# Editor directories and files
.vscode/*
!.vscode/extensions.json
.idea
.DS_Store
*.suo
*.ntvs*
*.njsproj
*.sln
*.sw?

# Build artifacts
build/
wake_runner.cmd
"@

Set-Content -Path ".gitignore" -Value $gitignoreContent -Encoding UTF8
Write-Host "  -> .gitignore 已更新" -ForegroundColor Green

# Step 4: 初始化 Git 仓库（如果需要）
Write-Host "[4/6] 初始化 Git 仓库..." -ForegroundColor Yellow
if (-not (Test-Path ".git")) {
    git init
    Write-Host "  -> Git 仓库已初始化" -ForegroundColor Green
} else {
    Write-Host "  -> Git 仓库已存在" -ForegroundColor Green
}

# Step 5: 添加文件并提交
Write-Host "[5/6] 添加文件并提交..." -ForegroundColor Yellow

# 清理可能残留的敏感文件
if (Test-Path ".env") { Remove-Item ".env" -Force }
if (Test-Path ".env.local") { Remove-Item ".env.local" -Force }
if (Test-Path ".automations.json") { Remove-Item ".automations.json" -Force }

git add -A
$status = git status --short
Write-Host "  -> 已暂存文件:" -ForegroundColor Green
Write-Host $status

$commitMsg = @"
feat: initial commit of T-Code Universal AI Agent

T-Code is a local desktop AI assistant built with Electron, React, Vite,
and Express. It supports multiple LLM providers, local file operations,
shell execution, markdown rendering, workspace previews, automations,
and configurable model routing.

Features:
- Multi-provider model configuration (OpenAI, Anthropic, Google, DeepSeek, Qwen, etc.)
- Local backend proxy for API requests and tool execution
- Chat workspace with project organization, previews, token statistics
- Electron desktop shell with bundled Express backend
- Automation system with Windows Task Scheduler integration
- Skills and connector system for extensibility
- Document extraction (DOCX, XLSX, PPTX, PDF)
- Web search and fetch capabilities
- Code runner for Python snippets
- Customizable UI themes and backgrounds
"@

git commit -m $commitMsg
Write-Host "  -> 代码已提交" -ForegroundColor Green

# Step 6: 推送到 GitHub
Write-Host "[6/6] 推送到 GitHub..." -ForegroundColor Yellow
$remoteUrl = "https://$GitHubToken@github.com/$username/$RepoName.git"

# 移除旧的 origin（如果存在）
try { git remote remove origin 2>$null } catch {}

git remote add origin $remoteUrl
git branch -M main
git push -u origin main --force

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  推送完成！" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "仓库地址: https://github.com/$username/$RepoName" -ForegroundColor Cyan
Write-Host ""
Write-Host "安全提示: 请立即撤销此 Token 或创建新的仅用于此次操作。" -ForegroundColor Yellow
Write-Host "  撤销地址: https://github.com/settings/tokens" -ForegroundColor Yellow
