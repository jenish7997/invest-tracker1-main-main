Write-Host "Starting Investment Tracker Application..." -ForegroundColor Green
Write-Host ""

# Set the working directory
Set-Location $PSScriptRoot
Write-Host "Current directory: $(Get-Location)" -ForegroundColor Yellow
Write-Host ""

# Add Node.js to PATH if not already there
$env:Path += ";C:\Program Files\nodejs\"

Write-Host "Installing dependencies..." -ForegroundColor Yellow
npm install

Write-Host ""
Write-Host "Starting Angular development server on port 4200..." -ForegroundColor Green
Write-Host "Open your browser and go to: http://localhost:4200" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

# Start the Angular development server
npm start -- --port 4200 --host 0.0.0.0
