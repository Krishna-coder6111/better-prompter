# Deploys Socratic Prompter to GitHub Pages.
# Prerequisite: gh auth login --web   (one-time GitHub sign-in)
$ErrorActionPreference = "Continue"

gh auth status
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Not signed in to GitHub yet. Run:  gh auth login --web   then re-run this script."
  exit 1
}

# Create the public repo and push (or just push if the remote already exists)
$hasOrigin = git remote | Select-String -Quiet "^origin$"
if (-not $hasOrigin) {
  gh repo create socratic-prompter --public --source . --remote origin --push
  if ($LASTEXITCODE -ne 0) { Write-Host "Repo creation failed - see message above."; exit 1 }
} else {
  git push -u origin main
}

# Enable GitHub Pages, serving the main branch root (a failure here usually
# just means Pages is already enabled - the script continues either way).
# Note: the {owner}/{repo} path must be quoted or PowerShell mangles the braces.
gh api -X POST "repos/{owner}/{repo}/pages" -f "source[branch]=main" -f "source[path]=/"

$url = gh api "repos/{owner}/{repo}/pages" -q .html_url
Write-Host ""
Write-Host "Done. Your app will be live in about a minute at: $url"
