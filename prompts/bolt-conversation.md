New-Item -ItemType Directory -Force prompts
Get-Clipboard | Set-Content prompts\bolt-conversation.md -Encoding utf8
Get-ChildItem prompts | ForEach-Object { "$($_.Name)  $($_.Length) bytes" }
Get-Content prompts\bolt-conversation.md -TotalCount 5
