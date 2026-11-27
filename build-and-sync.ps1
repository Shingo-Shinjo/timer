Copy-Item -Path index.html, index.css, render.js, icon.png -Destination www -Force
cmd.exe /c "npx cap sync"
