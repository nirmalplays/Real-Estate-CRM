# Run this in the Cursor terminal (PowerShell)
# It creates the correct folder structure and moves all files into place
# Run from: C:\Users\Administrator\Downloads\files\

# Create folder structure
New-Item -ItemType Directory -Force -Path "backend\src\routes"
New-Item -ItemType Directory -Force -Path "backend\src\prompts"
New-Item -ItemType Directory -Force -Path "backend\lib"
New-Item -ItemType Directory -Force -Path "database"
New-Item -ItemType Directory -Force -Path "frontend\lib"
New-Item -ItemType Directory -Force -Path "frontend\app\(auth)"
New-Item -ItemType Directory -Force -Path "frontend\app\(agent)"
New-Item -ItemType Directory -Force -Path "frontend\app\(admin)"

# ── Database ──────────────────────────────────────────────────
Move-Item -Force "realestate_crm_migration.sql" "database\realestate_crm_migration.sql"

# ── Backend ───────────────────────────────────────────────────
Move-Item -Force "server.js"           "backend\server.js"
Move-Item -Force "package.json"        "backend\package.json"
Move-Item -Force ".env.example"        "backend\.env.example"
Move-Item -Force ".gitignore"          "backend\.gitignore"
Move-Item -Force "property-routes.js"  "backend\src\routes\property-routes.js"
Move-Item -Force "gemini-prompt.js"    "backend\src\prompts\gemini-prompt.js"
Move-Item -Force "supabase-lib.js"     "backend\lib\supabase.js"
Move-Item -Force "README.md"           "backend\README.md"

# ── Frontend ──────────────────────────────────────────────────
Move-Item -Force "frontend-package.json"   "frontend\package.json"
Move-Item -Force "app.config.ts"           "frontend\app.config.ts"
Move-Item -Force "frontend-.env.example"   "frontend\.env.example"
Move-Item -Force "frontend-supabase.ts"    "frontend\lib\supabase.ts"
Move-Item -Force "api.ts"                  "frontend\lib\api.ts"
Move-Item -Force "_layout.tsx"             "frontend\app\_layout.tsx"
Move-Item -Force "login.tsx"               "frontend\app\(auth)\login.tsx"
Move-Item -Force "agent-layout.tsx"        "frontend\app\(agent)\_layout.tsx"
Move-Item -Force "agent-home.tsx"          "frontend\app\(agent)\index.tsx"
Move-Item -Force "upload.tsx"              "frontend\app\(agent)\upload.tsx"
Move-Item -Force "match.tsx"               "frontend\app\(agent)\match.tsx"
Move-Item -Force "leads.tsx"               "frontend\app\(agent)\leads.tsx"
Move-Item -Force "admin-dashboard.tsx"     "frontend\app\(admin)\index.tsx"

Write-Host ""
Write-Host "Done. Folder structure created." -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:"
Write-Host "  1. cd backend && npm install"
Write-Host "  2. Copy backend\.env.example to backend\.env and fill in values"
Write-Host "  3. cd ..\frontend && npm install"
Write-Host "  4. Copy frontend\.env.example to frontend\.env and fill in values"
Write-Host "  5. npx expo start"
