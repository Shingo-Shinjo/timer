New-Item -ItemType Directory -Force -Path www
Copy-Item -Path index.html, index.css, render.js, icon.png -Destination www
cmd.exe /c "npx cap init LuminaFocus com.shingo.luminafocus --web-dir www"
cmd.exe /c "npx cap add android"
