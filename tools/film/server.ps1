# The real app with the real Sarvam key from your own Windows settings, only for the recording.
param([string]$Jar, [string]$Log)
$env:SARVAM_API_KEY = [Environment]::GetEnvironmentVariable('SARVAM_API_KEY', 'User')
$env:PORT = '8097'; $env:SCORE_SECRET = 'film'; $env:VOICE_DAILY_LIMIT = '3'
& 'C:/Program Files/Java/jdk-27/bin/java.exe' -Xmx400m -jar $Jar *> $Log
