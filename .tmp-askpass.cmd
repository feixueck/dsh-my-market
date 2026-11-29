@echo off
echo %~1 | findstr /C:"Username" >nul && ( echo feixueck & exit /b 0 )
node -e "process.stdout.write(process.env._GH_TOK)"
